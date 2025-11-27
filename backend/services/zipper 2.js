const archiver = require('archiver');
const { PassThrough } = require('stream');

/**
 * Create a ZIP archive from images
 * @param {Array} images - Array of image objects with base64 content
 * @param {string} folderName - Name of the folder inside the ZIP
 * @returns {Promise<Buffer>} - ZIP file as buffer
 */
async function createImageZip(images, folderName = 'images') {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', {
      zlib: { level: 6 }, // Balanced compression
    });

    const chunks = [];

    archive.on('data', chunk => chunks.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);

    // Add each image to the archive
    for (const img of images) {
      const buffer = Buffer.from(img.content, 'base64');
      archive.append(buffer, { name: `${folderName}/${img.filename}` });
    }

    // Add a manifest file with image info
    const manifest = {
      generatedAt: new Date().toISOString(),
      totalImages: images.length,
      images: images.map(img => ({
        filename: img.filename,
        sourceUrl: img.sourceUrl,
        originalUrl: img.originalUrl,
        width: img.width,
        height: img.height,
        size: img.size,
        format: img.format,
      })),
    };

    archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

    archive.finalize();
  });
}

/**
 * Create a streaming ZIP archive
 * @param {Array} images - Array of image objects
 * @returns {archiver.Archiver} - Archiver stream
 */
function createImageZipStream(images, folderName = 'images') {
  const archive = archiver('zip', {
    zlib: { level: 6 },
  });

  // Add images
  for (const img of images) {
    const buffer = Buffer.from(img.content, 'base64');
    archive.append(buffer, { name: `${folderName}/${img.filename}` });
  }

  // Add manifest
  const manifest = {
    generatedAt: new Date().toISOString(),
    totalImages: images.length,
    images: images.map(img => ({
      filename: img.filename,
      sourceUrl: img.sourceUrl,
      width: img.width,
      height: img.height,
    })),
  };

  archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });

  archive.finalize();

  return archive;
}

module.exports = {
  createImageZip,
  createImageZipStream,
};
