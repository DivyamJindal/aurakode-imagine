/**
 * Image Processing Service
 * Local on-device image processing for dropshipping
 */

const sharp = require('sharp');

// Preset sizes for different platforms
const PLATFORM_PRESETS = {
  amazon: { width: 1000, height: 1000, name: 'Amazon (1000x1000)' },
  shopify: { width: 2048, height: 2048, name: 'Shopify (2048x2048)' },
  ebay: { width: 1600, height: 1600, name: 'eBay (1600x1600)' },
  etsy: { width: 2000, height: 2000, name: 'Etsy (2000x2000)' },
  instagram: { width: 1080, height: 1080, name: 'Instagram (1080x1080)' },
  facebook: { width: 1200, height: 1200, name: 'Facebook (1200x1200)' },
  thumbnail: { width: 500, height: 500, name: 'Thumbnail (500x500)' },
  custom: { width: 800, height: 800, name: 'Custom' }
};

/**
 * Resize image to platform preset or custom size
 */
async function resizeImage(imageBuffer, options = {}) {
  const { preset = 'shopify', width, height, fit = 'contain', background = '#ffffff' } = options;
  
  let targetWidth, targetHeight;
  
  if (preset === 'custom' && width && height) {
    targetWidth = parseInt(width);
    targetHeight = parseInt(height);
  } else {
    const presetConfig = PLATFORM_PRESETS[preset] || PLATFORM_PRESETS.shopify;
    targetWidth = presetConfig.width;
    targetHeight = presetConfig.height;
  }

  const result = await sharp(imageBuffer)
    .resize(targetWidth, targetHeight, {
      fit: fit, // 'contain', 'cover', 'fill', 'inside', 'outside'
      background: background,
      withoutEnlargement: false
    })
    .png({ quality: 100 })
    .toBuffer();

  return {
    buffer: result,
    width: targetWidth,
    height: targetHeight,
    format: 'png'
  };
}

/**
 * Add white background to image (replaces transparent areas)
 */
async function addWhiteBackground(imageBuffer) {
  // First, get image metadata
  const metadata = await sharp(imageBuffer).metadata();
  
  // Create white background and composite the image on top
  const result = await sharp({
    create: {
      width: metadata.width,
      height: metadata.height,
      channels: 3,
      background: { r: 255, g: 255, b: 255 }
    }
  })
    .composite([{
      input: imageBuffer,
      blend: 'over'
    }])
    .png({ quality: 100 })
    .toBuffer();

  return {
    buffer: result,
    width: metadata.width,
    height: metadata.height,
    format: 'png'
  };
}

/**
 * Enhance image - sharpen, increase contrast, denoise
 */
async function enhanceImage(imageBuffer, options = {}) {
  const { 
    sharpen = true, 
    normalize = true, 
    denoise = false,
    brightness = 1.0,
    saturation = 1.1
  } = options;

  let pipeline = sharp(imageBuffer);

  // Normalize (auto-levels) - improves contrast
  if (normalize) {
    pipeline = pipeline.normalize();
  }

  // Moderate sharpening for product photos
  if (sharpen) {
    pipeline = pipeline.sharpen({
      sigma: 1.0,
      m1: 1.0,
      m2: 0.5
    });
  }

  // Adjust brightness and saturation
  pipeline = pipeline.modulate({
    brightness: brightness,
    saturation: saturation
  });

  // Median filter for noise reduction (good for low quality images)
  if (denoise) {
    pipeline = pipeline.median(3);
  }

  const metadata = await sharp(imageBuffer).metadata();
  const result = await pipeline.png({ quality: 100 }).toBuffer();

  return {
    buffer: result,
    width: metadata.width,
    height: metadata.height,
    format: 'png'
  };
}

/**
 * Upscale image using sharp's resize with lanczos
 */
async function upscaleImage(imageBuffer, scale = 2) {
  const metadata = await sharp(imageBuffer).metadata();
  
  const newWidth = Math.round(metadata.width * scale);
  const newHeight = Math.round(metadata.height * scale);

  // Use lanczos3 for best quality upscaling
  const result = await sharp(imageBuffer)
    .resize(newWidth, newHeight, {
      kernel: 'lanczos3',
      withoutEnlargement: false
    })
    .sharpen({ sigma: 0.5 }) // Light sharpening after upscale
    .png({ quality: 100 })
    .toBuffer();

  return {
    buffer: result,
    width: newWidth,
    height: newHeight,
    format: 'png',
    scale: scale
  };
}

/**
 * Simple background removal using threshold
 * Works best with white/light backgrounds
 */
async function removeBackground(imageBuffer, options = {}) {
  const { threshold = 240, tolerance = 30 } = options;
  
  const metadata = await sharp(imageBuffer).metadata();
  
  // Convert to raw RGBA
  const { data, info } = await sharp(imageBuffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = new Uint8Array(data);
  
  // Process each pixel
  for (let i = 0; i < pixels.length; i += 4) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    
    // Check if pixel is close to white (background)
    const isBackground = (
      r >= threshold - tolerance &&
      g >= threshold - tolerance &&
      b >= threshold - tolerance &&
      Math.abs(r - g) < 20 &&
      Math.abs(g - b) < 20 &&
      Math.abs(r - b) < 20
    );
    
    if (isBackground) {
      pixels[i + 3] = 0; // Make transparent
    }
  }

  const result = await sharp(Buffer.from(pixels), {
    raw: {
      width: info.width,
      height: info.height,
      channels: 4
    }
  })
    .png()
    .toBuffer();

  return {
    buffer: result,
    width: info.width,
    height: info.height,
    format: 'png'
  };
}

/**
 * Add watermark/logo to image
 */
async function addWatermark(imageBuffer, watermarkBuffer, options = {}) {
  const { 
    position = 'bottom-right', 
    opacity = 0.5,
    margin = 20,
    scale = 0.15 // Watermark size relative to image
  } = options;

  const metadata = await sharp(imageBuffer).metadata();
  const watermarkSize = Math.round(Math.min(metadata.width, metadata.height) * scale);

  // Resize watermark
  const resizedWatermark = await sharp(watermarkBuffer)
    .resize(watermarkSize, watermarkSize, { fit: 'inside' })
    .png()
    .toBuffer();

  const wmMeta = await sharp(resizedWatermark).metadata();

  // Calculate position
  let left, top;
  switch (position) {
    case 'top-left':
      left = margin;
      top = margin;
      break;
    case 'top-right':
      left = metadata.width - wmMeta.width - margin;
      top = margin;
      break;
    case 'bottom-left':
      left = margin;
      top = metadata.height - wmMeta.height - margin;
      break;
    case 'bottom-right':
    default:
      left = metadata.width - wmMeta.width - margin;
      top = metadata.height - wmMeta.height - margin;
      break;
    case 'center':
      left = Math.round((metadata.width - wmMeta.width) / 2);
      top = Math.round((metadata.height - wmMeta.height) / 2);
      break;
  }

  const result = await sharp(imageBuffer)
    .composite([{
      input: resizedWatermark,
      left: Math.max(0, left),
      top: Math.max(0, top),
      blend: 'over'
    }])
    .png()
    .toBuffer();

  return {
    buffer: result,
    width: metadata.width,
    height: metadata.height,
    format: 'png'
  };
}

/**
 * Compress image to reduce file size
 */
async function compressImage(imageBuffer, options = {}) {
  const { quality = 80, format = 'jpeg' } = options;
  
  const metadata = await sharp(imageBuffer).metadata();
  let pipeline = sharp(imageBuffer);

  let result;
  if (format === 'jpeg' || format === 'jpg') {
    result = await pipeline.jpeg({ quality, mozjpeg: true }).toBuffer();
  } else if (format === 'webp') {
    result = await pipeline.webp({ quality }).toBuffer();
  } else {
    result = await pipeline.png({ compressionLevel: 9 }).toBuffer();
  }

  return {
    buffer: result,
    width: metadata.width,
    height: metadata.height,
    format: format,
    originalSize: imageBuffer.length,
    compressedSize: result.length,
    savings: Math.round((1 - result.length / imageBuffer.length) * 100)
  };
}

/**
 * Auto-crop to remove whitespace around product
 */
async function autoCrop(imageBuffer, options = {}) {
  const { threshold = 250, padding = 20 } = options;

  const result = await sharp(imageBuffer)
    .trim({ threshold })
    .extend({
      top: padding,
      bottom: padding,
      left: padding,
      right: padding,
      background: { r: 255, g: 255, b: 255, alpha: 1 }
    })
    .png()
    .toBuffer();

  const metadata = await sharp(result).metadata();

  return {
    buffer: result,
    width: metadata.width,
    height: metadata.height,
    format: 'png'
  };
}

/**
 * Process multiple images with same operation
 */
async function batchProcess(images, operation, options = {}) {
  const results = [];
  
  for (const img of images) {
    try {
      let result;
      const buffer = Buffer.from(img.content, 'base64');
      
      switch (operation) {
        case 'resize':
          result = await resizeImage(buffer, options);
          break;
        case 'whiteBackground':
          result = await addWhiteBackground(buffer);
          break;
        case 'enhance':
          result = await enhanceImage(buffer, options);
          break;
        case 'upscale':
          result = await upscaleImage(buffer, options.scale || 2);
          break;
        case 'removeBackground':
          result = await removeBackground(buffer, options);
          break;
        case 'compress':
          result = await compressImage(buffer, options);
          break;
        case 'autoCrop':
          result = await autoCrop(buffer, options);
          break;
        default:
          throw new Error(`Unknown operation: ${operation}`);
      }
      
      results.push({
        id: img.id,
        filename: img.filename.replace(/\.[^.]+$/, '.png'),
        content: result.buffer.toString('base64'),
        contentType: 'image/png',
        width: result.width,
        height: result.height,
        size: result.buffer.length,
        format: result.format,
        success: true
      });
    } catch (error) {
      results.push({
        id: img.id,
        filename: img.filename,
        success: false,
        error: error.message
      });
    }
  }
  
  return results;
}

module.exports = {
  PLATFORM_PRESETS,
  resizeImage,
  addWhiteBackground,
  enhanceImage,
  upscaleImage,
  removeBackground,
  addWatermark,
  compressImage,
  autoCrop,
  batchProcess
};
