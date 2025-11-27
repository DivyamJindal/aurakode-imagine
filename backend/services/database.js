const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

// Create data directory if it doesn't exist
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new Database(path.join(dataDir, 'aura-imagine.db'));

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS extractions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_url TEXT NOT NULL,
    extracted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_images INTEGER DEFAULT 0,
    unique_images INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    extraction_id INTEGER,
    url TEXT NOT NULL,
    filename TEXT,
    format TEXT,
    width INTEGER,
    height INTEGER,
    size INTEGER,
    downloaded INTEGER DEFAULT 0,
    downloaded_at DATETIME,
    FOREIGN KEY (extraction_id) REFERENCES extractions(id)
  );

  CREATE TABLE IF NOT EXISTS downloads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    extraction_id INTEGER,
    image_count INTEGER,
    downloaded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (extraction_id) REFERENCES extractions(id)
  );
`);

// Functions
function saveExtraction(sourceUrl, totalImages, uniqueImages) {
  const stmt = db.prepare(`
    INSERT INTO extractions (source_url, total_images, unique_images)
    VALUES (?, ?, ?)
  `);
  const result = stmt.run(sourceUrl, totalImages, uniqueImages);
  return result.lastInsertRowid;
}

function saveImages(extractionId, images) {
  const stmt = db.prepare(`
    INSERT INTO images (extraction_id, url, filename, format, width, height, size)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  
  const insertMany = db.transaction((imgs) => {
    for (const img of imgs) {
      stmt.run(
        extractionId,
        img.url,
        img.filename,
        img.format || 'unknown',
        img.width,
        img.height,
        img.size
      );
    }
  });
  
  insertMany(images);
}

function recordDownload(extractionId, imageCount) {
  const stmt = db.prepare(`
    INSERT INTO downloads (extraction_id, image_count)
    VALUES (?, ?)
  `);
  stmt.run(extractionId, imageCount);
}

function getHistory(limit = 50) {
  const stmt = db.prepare(`
    SELECT 
      e.id,
      e.source_url,
      e.extracted_at,
      e.total_images,
      e.unique_images,
      (SELECT COUNT(*) FROM downloads d WHERE d.extraction_id = e.id) as download_count
    FROM extractions e
    ORDER BY e.extracted_at DESC
    LIMIT ?
  `);
  return stmt.all(limit);
}

function getExtractionDetails(id) {
  const extraction = db.prepare(`
    SELECT * FROM extractions WHERE id = ?
  `).get(id);
  
  const images = db.prepare(`
    SELECT * FROM images WHERE extraction_id = ?
  `).all(id);
  
  return { extraction, images };
}

function getStats() {
  const stats = db.prepare(`
    SELECT 
      COUNT(*) as total_extractions,
      SUM(total_images) as total_images_found,
      SUM(unique_images) as total_unique_images,
      (SELECT COUNT(*) FROM downloads) as total_downloads
    FROM extractions
  `).get();
  
  return stats;
}

function clearHistory() {
  db.exec(`
    DELETE FROM downloads;
    DELETE FROM images;
    DELETE FROM extractions;
  `);
}

module.exports = {
  saveExtraction,
  saveImages,
  recordDownload,
  getHistory,
  getExtractionDetails,
  getStats,
  clearHistory,
  db
};
