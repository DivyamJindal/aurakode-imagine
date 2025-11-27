const path = require('path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '.env') });

const express = require('express');
const cors = require('cors');
const { extractImagesFromUrls } = require('./services/imageExtractor');
const { deduplicateImages } = require('./services/imageDeduplicator');
const { createImageZip } = require('./services/zipper');
const database = require('./services/database');
const imageProcessor = require('./services/imageProcessor');

const app = express();
const PORT = process.env.PORT || 4000;

// URL validation
function validateUrl(url) {
  if (!url || typeof url !== 'string') {
    throw new Error('URL is required and must be a string');
  }
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Only HTTP and HTTPS protocols are allowed');
    }
    const hostname = parsed.hostname.toLowerCase();
    const blockedHosts = ['localhost', '127.0.0.1', '0.0.0.0', '::1', '169.254.169.254'];
    if (blockedHosts.includes(hostname) || hostname.startsWith('192.168.') || hostname.startsWith('10.')) {
      throw new Error('Access to internal networks is not allowed');
    }
    return true;
  } catch (error) {
    if (error.message.includes('Invalid URL')) {
      throw new Error('Invalid URL format');
    }
    throw error;
  }
}

// CORS - allow all origins in development
app.use(cors({
  origin: true,
  credentials: true
}));
app.use(express.json({ limit: '200mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'running',
    service: 'Aura-imagine Backend',
    version: '1.0.0'
  });
});

// Extract images
app.post('/api/extract', async (req, res) => {
  const { urls, options = {} } = req.body;

  if (!urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ error: 'URLs array is required' });
  }

  if (urls.length > 10) {
    return res.status(400).json({ error: 'Maximum 10 URLs allowed' });
  }

  try {
    for (const url of urls) {
      validateUrl(url);
    }
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  try {
    console.log(`Processing ${urls.length} URLs...`);

    const extractionResult = await extractImagesFromUrls(urls, {
      maxImages: options.maxImagesPerUrl || 100,
      minWidth: options.minWidth || 50,
      minHeight: options.minHeight || 50,
    });

    if (extractionResult.allImages.length === 0) {
      return res.json({
        success: true,
        data: {
          images: [],
          stats: {
            totalUrls: urls.length,
            totalExtracted: 0,
            uniqueImages: 0,
            duplicatesRemoved: 0,
          },
        },
      });
    }

    const deduplicationResult = await deduplicateImages(extractionResult.allImages, {
      similarityThreshold: options.similarityThreshold || 10,
      minWidth: options.minWidth || 100,
      minHeight: options.minHeight || 100,
    });

    // Save to database
    const extractionId = database.saveExtraction(
      urls[0], 
      extractionResult.totalImages, 
      deduplicationResult.stats.uniqueImages
    );
    database.saveImages(extractionId, deduplicationResult.images);

    res.json({
      success: true,
      data: {
        extractionId,
        images: deduplicationResult.images,
        stats: {
          totalUrls: urls.length,
          totalExtracted: extractionResult.totalImages,
          ...deduplicationResult.stats,
        },
      },
    });

  } catch (error) {
    console.error('Extraction error:', error);
    res.status(500).json({
      error: 'Failed to extract images',
      details: error.message,
    });
  }
});

// Download ZIP
app.post('/api/download', async (req, res) => {
  const { images, projectName } = req.body;

  if (!images || !Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ error: 'Images array is required' });
  }

  try {
    const safeName = (projectName || 'aura-images')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 50);

    const zipBuffer = await createImageZip(images, safeName);

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${safeName}.zip"`,
      'Content-Length': zipBuffer.length,
    });

    res.send(zipBuffer);

  } catch (error) {
    console.error('ZIP error:', error);
    res.status(500).json({ error: 'Failed to create ZIP', details: error.message });
  }
});

// Get extraction history
app.get('/api/history', (req, res) => {
  try {
    const history = database.getHistory(50);
    res.json({ success: true, data: history });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get history' });
  }
});

// Get stats
app.get('/api/stats', (req, res) => {
  try {
    const stats = database.getStats();
    res.json({ success: true, data: stats });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get stats' });
  }
});

// Clear history
app.delete('/api/history', (req, res) => {
  try {
    database.clearHistory();
    res.json({ success: true, message: 'History cleared' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to clear history' });
  }
});

// ==========================================
// IMAGE PROCESSING ENDPOINTS
// ==========================================

// Get available presets
app.get('/api/process/presets', (req, res) => {
  res.json({ 
    success: true, 
    presets: imageProcessor.PLATFORM_PRESETS 
  });
});

// Batch resize images
app.post('/api/process/resize', async (req, res) => {
  try {
    const { images, preset = 'shopify', width, height } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Resizing ${images.length} images to ${preset}...`);
    
    const results = await imageProcessor.batchProcess(images, 'resize', { 
      preset, 
      width, 
      height 
    });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Resized ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Resize error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Add white background
app.post('/api/process/white-background', async (req, res) => {
  try {
    const { images } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Adding white background to ${images.length} images...`);
    
    const results = await imageProcessor.batchProcess(images, 'whiteBackground');
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Processed ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] White background error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Enhance images
app.post('/api/process/enhance', async (req, res) => {
  try {
    const { images, sharpen = true, normalize = true, brightness = 1.0, saturation = 1.1 } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Enhancing ${images.length} images...`);
    
    const results = await imageProcessor.batchProcess(images, 'enhance', {
      sharpen,
      normalize,
      brightness,
      saturation
    });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Enhanced ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Enhance error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Upscale images
app.post('/api/process/upscale', async (req, res) => {
  try {
    const { images, scale = 2 } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    if (scale < 1 || scale > 4) {
      return res.status(400).json({ error: 'Scale must be between 1 and 4' });
    }

    console.log(`[Process] Upscaling ${images.length} images by ${scale}x...`);
    
    const results = await imageProcessor.batchProcess(images, 'upscale', { scale });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Upscaled ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Upscale error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Remove background (simple threshold-based)
app.post('/api/process/remove-background', async (req, res) => {
  try {
    const { images, threshold = 240, tolerance = 30 } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Removing background from ${images.length} images...`);
    
    const results = await imageProcessor.batchProcess(images, 'removeBackground', {
      threshold,
      tolerance
    });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Processed ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Remove background error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Compress images
app.post('/api/process/compress', async (req, res) => {
  try {
    const { images, quality = 80, format = 'jpeg' } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Compressing ${images.length} images...`);
    
    const results = await imageProcessor.batchProcess(images, 'compress', {
      quality,
      format
    });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Compressed ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Compress error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Auto-crop images
app.post('/api/process/auto-crop', async (req, res) => {
  try {
    const { images, threshold = 250, padding = 20 } = req.body;
    
    if (!images || !Array.isArray(images) || images.length === 0) {
      return res.status(400).json({ error: 'No images provided' });
    }

    console.log(`[Process] Auto-cropping ${images.length} images...`);
    
    const results = await imageProcessor.batchProcess(images, 'autoCrop', {
      threshold,
      padding
    });
    
    const successful = results.filter(r => r.success).length;
    console.log(`[Process] Cropped ${successful}/${images.length} images`);
    
    res.json({ success: true, images: results });
  } catch (error) {
    console.error('[Process] Auto-crop error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`\n========================================`);
  console.log(`  Aura-imagine Backend on port ${PORT}`);
  console.log(`========================================\n`);
});
