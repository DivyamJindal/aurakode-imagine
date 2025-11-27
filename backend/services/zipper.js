const archiver = require('archiver');
const { PassThrough } = require('stream');

async function createImageZip(images, projectName = 'images') {
  return new Promise((resolve, reject) => {
    const archive = archiver('zip', { zlib: { level: 5 } });
    const chunks = [];

    archive.on('data', chunk => chunks.push(chunk));
    archive.on('end', () => resolve(Buffer.concat(chunks)));
    archive.on('error', reject);

    images.forEach((img, i) => {
      const buffer = Buffer.from(img.content, 'base64');
      const ext = img.contentType?.split('/')[1] || 'jpg';
      const filename = img.filename || `${projectName}_${i + 1}.${ext}`;
      archive.append(buffer, { name: filename });
    });

    archive.finalize();
  });
}

module.exports = { createImageZip };
