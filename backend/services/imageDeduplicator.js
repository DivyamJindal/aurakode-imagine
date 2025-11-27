const sharp = require('sharp');

function hammingDistance(hash1, hash2) {
  let distance = 0;
  for (let i = 0; i < hash1.length; i++) {
    if (hash1[i] !== hash2[i]) distance++;
  }
  return distance;
}

// Difference hash (dHash) - better for detecting similar images
async function computeDHash(imageBuffer, size = 16) {
  try {
    const resized = await sharp(imageBuffer)
      .resize(size + 1, size, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();

    let hash = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const left = resized[y * (size + 1) + x];
        const right = resized[y * (size + 1) + x + 1];
        hash += left > right ? '1' : '0';
      }
    }
    return hash;
  } catch (e) {
    return null;
  }
}

// Average hash for additional comparison
async function computeAHash(imageBuffer, size = 16) {
  try {
    const resized = await sharp(imageBuffer)
      .resize(size, size, { fit: 'fill' })
      .grayscale()
      .raw()
      .toBuffer();

    const avg = resized.reduce((a, b) => a + b, 0) / resized.length;
    let hash = '';
    for (let i = 0; i < resized.length; i++) {
      hash += resized[i] > avg ? '1' : '0';
    }
    return hash;
  } catch (e) {
    return null;
  }
}

async function deduplicateImages(images, options = {}) {
  const { similarityThreshold = 12, minWidth = 100, minHeight = 100 } = options;

  console.log(`\nDeduplicating ${images.length} images...`);
  
  // Filter by minimum size
  const filtered = images.filter(img => img.width >= minWidth && img.height >= minHeight);
  console.log(`After size filter: ${filtered.length} images`);
  
  if (filtered.length === 0) {
    return {
      images: [],
      stats: { uniqueImages: 0, duplicatesRemoved: 0, reductionPercent: 0 },
    };
  }

  // Sort by resolution (highest first) - this ensures we process high-res first
  filtered.sort((a, b) => (b.width * b.height) - (a.width * a.height));

  // Compute hashes for all images
  const imageHashes = [];
  for (const img of filtered) {
    const buffer = Buffer.from(img.content, 'base64');
    const dHash = await computeDHash(buffer);
    const aHash = await computeAHash(buffer);
    
    if (dHash && aHash) {
      imageHashes.push({
        image: img,
        dHash,
        aHash,
        resolution: img.width * img.height,
      });
    }
  }

  console.log(`Computed hashes for ${imageHashes.length} images`);

  // Group similar images together
  const groups = [];
  const assigned = new Set();

  for (let i = 0; i < imageHashes.length; i++) {
    if (assigned.has(i)) continue;
    
    const group = [imageHashes[i]];
    assigned.add(i);
    
    for (let j = i + 1; j < imageHashes.length; j++) {
      if (assigned.has(j)) continue;
      
      // Check both hashes for similarity
      const dDist = hammingDistance(imageHashes[i].dHash, imageHashes[j].dHash);
      const aDist = hammingDistance(imageHashes[i].aHash, imageHashes[j].aHash);
      
      // Images are similar if either hash is close enough
      if (dDist <= similarityThreshold || aDist <= similarityThreshold) {
        group.push(imageHashes[j]);
        assigned.add(j);
      }
    }
    
    groups.push(group);
  }

  // From each group, keep only the highest resolution image
  const unique = groups.map(group => {
    // Already sorted by resolution, so first is highest
    const best = group.reduce((a, b) => a.resolution > b.resolution ? a : b);
    return best.image;
  });

  // Sort final results by resolution (highest first)
  unique.sort((a, b) => (b.width * b.height) - (a.width * a.height));

  const duplicatesRemoved = filtered.length - unique.length;
  console.log(`Deduplication complete: ${unique.length} unique, ${duplicatesRemoved} duplicates removed`);

  return {
    images: unique,
    stats: {
      uniqueImages: unique.length,
      duplicatesRemoved,
      reductionPercent: filtered.length > 0 
        ? Math.round((duplicatesRemoved / filtered.length) * 100) 
        : 0,
    },
  };
}

module.exports = { deduplicateImages };
