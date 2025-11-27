const path = require('path');
const dotenv = require('dotenv');

// Load .env from the same directory as this file
const envPath = path.resolve(__dirname, '.env');
console.log('Loading .env from:', envPath);
dotenv.config({ path: envPath });

console.log('Loaded Env Vars:', {
  PROJECT_ID: process.env.BROWSERBASE_PROJECT_ID ? 'Set' : 'Missing',
  API_KEY: process.env.BROWSERBASE_API_KEY ? 'Set' : 'Missing'
});

// Validate required environment variables
function validateEnvironment() {
  const required = [
    'BROWSERBASE_API_KEY',
    'BROWSERBASE_PROJECT_ID'
  ];

  const missing = required.filter(key => !process.env[key]);

  if (missing.length > 0) {
    console.error('ERROR: Missing required environment variables:', missing.join(', '));
    console.error('Please check your .env file and ensure all required variables are set.');
    process.exit(1);
  }

  console.log('✓ All required environment variables are present');
}

validateEnvironment();

const express = require('express');
const cors = require('cors');
const { extractImagesFromUrls } = require('./services/imageExtractor');
const { deduplicateImages } = require('./services/imageDeduplicator');
const { createImageZip, createImageZipStream } = require('./services/zipper');
const { estimate100ImagesCost, printExtractionCostSummary } = require('./services/costAnalyzer');

const app = express();
const PORT = process.env.PORT || 4000;

// URL validation (SSRF protection)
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
    const blockedHosts = [
      'localhost',
      '127.0.0.1',
      '0.0.0.0',
      '::1',
      '169.254.169.254',
    ];

    if (
      blockedHosts.includes(hostname) ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      hostname.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)
    ) {
      throw new Error('Access to internal/private networks is not allowed');
    }

    return true;
  } catch (error) {
    if (error.message.includes('Invalid URL')) {
      throw new Error('Invalid URL format');
    }
    throw error;
  }
}

// CORS configuration
const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
  optionsSuccessStatus: 200
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '200mb' }));

// Health check
app.get('/', (req, res) => {
  res.json({
    status: 'running',
    service: 'Aura Imager Backend',
    version: '1.0.0',
    endpoints: [
      'POST /api/extract - Extract images from multiple URLs',
      'POST /api/download - Download deduplicated images as ZIP',
    ],
  });
});

/**
 * Extract and deduplicate images from multiple URLs
 * Body: { urls: string[], options?: { similarityThreshold, minWidth, minHeight, maxImagesPerUrl } }
 */
app.post('/api/extract', async (req, res) => {
  const { urls, options = {} } = req.body;

  if (!urls || !Array.isArray(urls) || urls.length === 0) {
    return res.status(400).json({ error: 'URLs array is required' });
  }

  if (urls.length > 10) {
    return res.status(400).json({ error: 'Maximum 10 URLs allowed' });
  }

  // Validate all URLs
  try {
    for (const url of urls) {
      validateUrl(url);
    }
  } catch (error) {
    return res.status(400).json({ error: error.message });
  }

  try {
    console.log(`\n${'='.repeat(60)}`);
    console.log(`Processing ${urls.length} URLs...`);
    console.log(`URLs: ${urls.join(', ')}`);
    console.log(`${'='.repeat(60)}\n`);

    // Step 1: Extract images from all URLs
    const extractionResult = await extractImagesFromUrls(urls, {
      maxImages: options.maxImagesPerUrl || 100,
      minWidth: options.minWidth || 50,
      minHeight: options.minHeight || 50,
    });

    console.log(`\nExtracted ${extractionResult.totalImages} total images from ${urls.length} URLs`);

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
          urlResults: extractionResult.results,
        },
      });
    }

    // Step 2: Deduplicate images
    console.log('\nStarting deduplication...');
    const deduplicationResult = await deduplicateImages(extractionResult.allImages, {
      similarityThreshold: options.similarityThreshold || 10,
      minWidth: options.minWidth || 100,
      minHeight: options.minHeight || 100,
      keepHighestResolution: true,
    });

    console.log(`\nDeduplication complete!`);
    console.log(`Input: ${extractionResult.totalImages} images`);
    console.log(`Output: ${deduplicationResult.images.length} unique images`);
    console.log(`Reduction: ${deduplicationResult.stats.reductionPercent}%`);

    // Print cost analysis
    printExtractionCostSummary({
      urlsProcessed: urls.length,
      totalImages: extractionResult.totalImages,
      uniqueImages: deduplicationResult.images.length,
      totalDurationMs: extractionResult.totalDurationMs,
      totalBandwidthBytes: extractionResult.totalBandwidthBytes,
    });

    res.json({
      success: true,
      data: {
        images: deduplicationResult.images,
        stats: {
          totalUrls: urls.length,
          totalExtracted: extractionResult.totalImages,
          ...deduplicationResult.stats,
        },
        urlResults: extractionResult.results.map(r => ({
          url: r.url,
          imagesFound: r.totalFound,
          imagesDownloaded: r.downloaded,
          error: r.error,
        })),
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

/**
 * Download images as ZIP
 * Body: { images: ImageObject[] }
 */
app.post('/api/download', async (req, res) => {
  const { images, projectName } = req.body;

  if (!images || !Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ error: 'Images array is required' });
  }

  try {
    console.log(`Creating ZIP with ${images.length} images...`);

    const safeName = (projectName || 'extracted-images')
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
    console.error('ZIP creation error:', error);
    res.status(500).json({
      error: 'Failed to create ZIP archive',
      details: error.message,
    });
  }
});

/**
 * Stream ZIP download for large image sets
 */
app.post('/api/download/stream', async (req, res) => {
  const { images, projectName } = req.body;

  if (!images || !Array.isArray(images) || images.length === 0) {
    return res.status(400).json({ error: 'Images array is required' });
  }

  try {
    const safeName = (projectName || 'extracted-images')
      .replace(/[^a-zA-Z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .slice(0, 50);

    res.set({
      'Content-Type': 'application/zip',
      'Content-Disposition': `attachment; filename="${safeName}.zip"`,
    });

    const archive = createImageZipStream(images, safeName);
    archive.pipe(res);

  } catch (error) {
    console.error('ZIP stream error:', error);
    res.status(500).json({
      error: 'Failed to stream ZIP archive',
      details: error.message,
    });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    details: process.env.NODE_ENV === 'development' ? err.message : undefined,
  });
});

app.listen(PORT, () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🖼️  Aura Imager Backend running on port ${PORT}`);
  console.log(`${'='.repeat(60)}`);
  console.log('Available endpoints:');
  console.log('  GET  /              - Health check');
  console.log('  POST /api/extract   - Extract & deduplicate images from URLs');
  console.log('  POST /api/download  - Download images as ZIP');
  console.log(`${'='.repeat(60)}\n`);
  
  // Print cost analysis for 100 images on startup
  estimate100ImagesCost();
});
