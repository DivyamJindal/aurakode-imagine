const sharp = require('sharp');
const crypto = require('crypto');

/**
 * Image deduplication service
 * Compares images using perceptual hashing and keeps only unique, highest resolution versions
 */

// Generate a perceptual hash (pHash) for an image
async function generatePerceptualHash(imageBuffer) {
  try {
    // Resize to 8x8 grayscale for perceptual hashing
    const resized = await sharp(imageBuffer)
      .resize(8, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();

    // Calculate average pixel value
    const pixels = Array.from(resized);
    const avg = pixels.reduce((a, b) => a + b, 0) / pixels.length;

    // Generate hash: 1 if pixel > average, 0 otherwise
    let hash = '';
    for (const pixel of pixels) {
      hash += pixel > avg ? '1' : '0';
    }

    return hash;
  } catch (error) {
    console.warn('Error generating perceptual hash:', error.message);
    return null;
  }
}

// Generate a difference hash (dHash) for better accuracy
async function generateDifferenceHash(imageBuffer) {
  try {
    // Resize to 9x8 grayscale (9 wide to get 8 differences per row)
    const resized = await sharp(imageBuffer)
      .resize(9, 8, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();

    const pixels = Array.from(resized);
    let hash = '';

    // Compare adjacent pixels
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const idx = row * 9 + col;
        hash += pixels[idx] > pixels[idx + 1] ? '1' : '0';
      }
    }

    return hash;
  } catch (error) {
    console.warn('Error generating difference hash:', error.message);
    return null;
  }
}

// Calculate Hamming distance between two hashes
function hammingDistance(hash1, hash2) {
  if (!hash1 || !hash2 || hash1.length !== hash2.length) {
    return Infinity;
  }

  let distance = 0;
  for (let i = 0; i < hash1.length; i++) {
    if (hash1[i] !== hash2[i]) {
      distance++;
    }
  }
  return distance;
}

// Get image metadata (dimensions, format, etc.)
async function getImageMetadata(imageBuffer) {
  try {
    const metadata = await sharp(imageBuffer).metadata();
    return {
      width: metadata.width || 0,
      height: metadata.height || 0,
      format: metadata.format || 'unknown',
      channels: metadata.channels || 0,
      hasAlpha: metadata.hasAlpha || false,
      size: imageBuffer.length,
      resolution: (metadata.width || 0) * (metadata.height || 0),
    };
  } catch (error) {
    console.warn('Error getting image metadata:', error.message);
    return {
      width: 0,
      height: 0,
      format: 'unknown',
      channels: 0,
      hasAlpha: false,
      size: imageBuffer.length,
      resolution: 0,
    };
  }
}

// Generate MD5 hash for exact duplicate detection
function generateContentHash(imageBuffer) {
  return crypto.createHash('md5').update(imageBuffer).digest('hex');
}

/**
 * Process and deduplicate images
 * @param {Array} images - Array of image objects with base64 content
 * @param {Object} options - Deduplication options
 * @returns {Object} - Deduplicated images and statistics
 */
async function deduplicateImages(images, options = {}) {
  const {
    similarityThreshold = 10, // Hamming distance threshold (0-64, lower = more strict)
    minWidth = 100,
    minHeight = 100,
    keepHighestResolution = true,
  } = options;

  console.log(`Starting deduplication of ${images.length} images...`);
  console.log(`Similarity threshold: ${similarityThreshold} (Hamming distance)`);

  const processedImages = [];
  const duplicateGroups = new Map(); // Map of pHash -> array of images
  const contentHashes = new Map(); // Map of MD5 -> image (for exact duplicates)
  const stats = {
    totalInput: images.length,
    exactDuplicates: 0,
    similarImages: 0,
    tooSmall: 0,
    processingErrors: 0,
    uniqueImages: 0,
  };

  // Process each image
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    
    try {
      // Decode base64 to buffer
      const buffer = Buffer.from(img.content, 'base64');
      
      // Get metadata
      const metadata = await getImageMetadata(buffer);
      
      // Skip images that are too small
      if (metadata.width < minWidth || metadata.height < minHeight) {
        stats.tooSmall++;
        continue;
      }

      // Check for exact duplicates using content hash
      const contentHash = generateContentHash(buffer);
      if (contentHashes.has(contentHash)) {
        stats.exactDuplicates++;
        continue;
      }
      contentHashes.set(contentHash, true);

      // Generate perceptual hashes
      const pHash = await generatePerceptualHash(buffer);
      const dHash = await generateDifferenceHash(buffer);

      if (!pHash || !dHash) {
        stats.processingErrors++;
        continue;
      }

      const processedImg = {
        ...img,
        metadata,
        pHash,
        dHash,
        contentHash,
      };

      processedImages.push(processedImg);

    } catch (error) {
      console.warn(`Error processing image ${i}:`, error.message);
      stats.processingErrors++;
    }

    // Progress logging
    if ((i + 1) % 20 === 0) {
      console.log(`Processed ${i + 1}/${images.length} images...`);
    }
  }

  console.log(`Processed ${processedImages.length} valid images`);

  // Group similar images
  const groups = [];
  const assigned = new Set();

  for (let i = 0; i < processedImages.length; i++) {
    if (assigned.has(i)) continue;

    const group = [processedImages[i]];
    assigned.add(i);

    for (let j = i + 1; j < processedImages.length; j++) {
      if (assigned.has(j)) continue;

      // Calculate similarity using both hashes
      const pDistance = hammingDistance(processedImages[i].pHash, processedImages[j].pHash);
      const dDistance = hammingDistance(processedImages[i].dHash, processedImages[j].dHash);
      
      // Use average of both distances for better accuracy
      const avgDistance = (pDistance + dDistance) / 2;

      if (avgDistance <= similarityThreshold) {
        group.push(processedImages[j]);
        assigned.add(j);
        stats.similarImages++;
      }
    }

    groups.push(group);
  }

  console.log(`Found ${groups.length} unique image groups`);

  // Select best image from each group (highest resolution)
  const uniqueImages = [];

  for (const group of groups) {
    if (keepHighestResolution) {
      // Sort by resolution (descending)
      group.sort((a, b) => b.metadata.resolution - a.metadata.resolution);
    }

    const best = group[0];
    
    uniqueImages.push({
      filename: best.filename,
      url: best.url,
      originalUrl: best.originalUrl,
      content: best.content,
      contentType: best.contentType,
      extension: best.extension,
      size: best.size,
      sourceUrl: best.sourceUrl,
      width: best.metadata.width,
      height: best.metadata.height,
      resolution: best.metadata.resolution,
      format: best.metadata.format,
      duplicatesRemoved: group.length - 1,
    });
  }

  stats.uniqueImages = uniqueImages.length;

  // Sort by resolution (highest first)
  uniqueImages.sort((a, b) => b.resolution - a.resolution);

  console.log(`Deduplication complete: ${stats.totalInput} -> ${stats.uniqueImages} unique images`);

  return {
    images: uniqueImages,
    stats: {
      ...stats,
      reductionPercent: Math.round((1 - stats.uniqueImages / stats.totalInput) * 100),
    },
  };
}

/**
 * Quick similarity check between two images
 */
async function areImagesSimilar(image1Buffer, image2Buffer, threshold = 10) {
  try {
    const hash1 = await generateDifferenceHash(image1Buffer);
    const hash2 = await generateDifferenceHash(image2Buffer);
    
    const distance = hammingDistance(hash1, hash2);
    return distance <= threshold;
  } catch (error) {
    return false;
  }
}

module.exports = {
  deduplicateImages,
  areImagesSimilar,
  generatePerceptualHash,
  generateDifferenceHash,
  getImageMetadata,
  hammingDistance,
};
