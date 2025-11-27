const puppeteer = require('puppeteer-core');
const { URL } = require('url');
const crypto = require('crypto');

// Browserbase configuration
const BROWSERBASE_API_KEY = process.env.BROWSERBASE_API_KEY;
const BROWSERBASE_PROJECT_ID = process.env.BROWSERBASE_PROJECT_ID;

// Concurrency limiter for parallel downloads
class ConcurrencyLimiter {
  constructor(maxConcurrent = 10) {
    this.maxConcurrent = maxConcurrent;
    this.current = 0;
    this.queue = [];
  }

  async acquire() {
    if (this.current < this.maxConcurrent) {
      this.current++;
      return;
    }
    await new Promise(resolve => this.queue.push(resolve));
    this.current++;
  }

  release() {
    this.current--;
    if (this.queue.length > 0) {
      const next = this.queue.shift();
      next();
    }
  }

  async run(fn) {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }
}

// Track visited URLs to prevent duplicates
class VisitedTracker {
  constructor() {
    this.visited = new Set();
    this.maxUrls = 200;
  }

  shouldVisit(url) {
    if (this.visited.size >= this.maxUrls) return false;
    if (this.visited.has(url)) return false;
    return true;
  }

  mark(url) {
    this.visited.add(url);
  }

  has(url) {
    return this.visited.has(url);
  }
}

// Get file extension from URL or content-type
function getFileExtension(url, contentType = '') {
  try {
    const urlPath = new URL(url).pathname;
    const extMatch = urlPath.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
    if (extMatch) {
      const ext = extMatch[1].toLowerCase();
      if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif'].includes(ext)) {
        return ext;
      }
    }
  } catch (e) {}

  // Fallback to content-type
  const typeMap = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/svg+xml': 'svg',
    'image/bmp': 'bmp',
    'image/x-icon': 'ico',
    'image/avif': 'avif',
  };

  for (const [type, ext] of Object.entries(typeMap)) {
    if (contentType.includes(type)) return ext;
  }

  return 'jpg'; // Default
}

// Generate safe filename from URL
function generateFilename(url, ext) {
  const hash = crypto.createHash('md5').update(url).digest('hex').slice(0, 12);
  return `image_${hash}.${ext}`;
}

// Extract images from a single URL using Browserbase
async function extractImagesFromUrl(url, options = {}) {
  if (!BROWSERBASE_API_KEY || !BROWSERBASE_PROJECT_ID) {
    throw new Error('Browserbase API Key or Project ID is missing');
  }

  const {
    maxImages = 100,
    timeout = 60000,
    minWidth = 50,
    minHeight = 50,
  } = options;

  console.log(`Extracting images from: ${url}`);

  const limiter = new ConcurrencyLimiter(10);
  const tracker = new VisitedTracker();
  const images = [];

  let browser;
  let sessionId;

  try {
    // Parse base URL
    const urlObj = new URL(url);
    const baseUrl = `${urlObj.protocol}//${urlObj.host}`;

    // Create Browserbase session
    console.log('Creating Browserbase session...');
    const sessionResponse = await fetch('https://www.browserbase.com/v1/sessions', {
      method: 'POST',
      headers: {
        'X-BB-API-Key': BROWSERBASE_API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        projectId: BROWSERBASE_PROJECT_ID,
      }),
    });

    if (!sessionResponse.ok) {
      const errorText = await sessionResponse.text();
      throw new Error(`Failed to create Browserbase session: ${sessionResponse.status} - ${errorText}`);
    }

    const session = await sessionResponse.json();
    sessionId = session.id;
    console.log(`Browserbase session created: ${sessionId}`);

    // Connect to browser
    browser = await puppeteer.connect({
      browserWSEndpoint: session.connectUrl,
    });
    console.log('Connected to Browserbase!');

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    // Collect image URLs during request interception
    const imageUrls = new Set();

    await page.setRequestInterception(true);
    page.on('request', request => {
      const resourceType = request.resourceType();
      const reqUrl = request.url();

      if (resourceType === 'image') {
        imageUrls.add(reqUrl);
      }

      request.continue();
    });

    // Navigate to page
    console.log(`Navigating to ${url}...`);
    try {
      await page.goto(url, {
        waitUntil: 'networkidle2',
        timeout: 30000,
      });
    } catch (navError) {
      console.log('networkidle2 timed out, falling back to domcontentloaded...');
      try {
        await page.goto(url, {
          waitUntil: 'domcontentloaded',
          timeout: timeout,
        });
      } catch (fallbackError) {
        await page.goto(url, {
          waitUntil: 'load',
          timeout: timeout,
        });
      }
    }

    // Wait for dynamic content
    await new Promise(resolve => setTimeout(resolve, 2000));

    // Scroll to load lazy images
    console.log('Scrolling page to load lazy content...');
    await page.evaluate(async () => {
      const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
      const scrollHeight = Math.max(
        document.body.scrollHeight,
        document.documentElement.scrollHeight,
        document.body.offsetHeight,
        document.documentElement.offsetHeight
      );
      const viewportHeight = window.innerHeight;
      const scrollSteps = Math.ceil(scrollHeight / viewportHeight);

      for (let i = 0; i <= scrollSteps; i++) {
        const scrollTo = Math.min(i * viewportHeight, scrollHeight);
        window.scrollTo({ top: scrollTo, behavior: 'instant' });
        await delay(200);
      }
      window.scrollTo({ top: 0, behavior: 'instant' });
      await delay(300);
    });

    await new Promise(resolve => setTimeout(resolve, 1500));

    // Collect all image URLs from DOM
    console.log('Collecting image URLs from DOM...');
    const domImages = await page.evaluate((minW, minH) => {
      const imgs = [];
      
      // Regular img tags
      document.querySelectorAll('img').forEach(img => {
        if (img.src && !img.src.startsWith('data:')) {
          imgs.push({
            src: img.src,
            naturalWidth: img.naturalWidth || 0,
            naturalHeight: img.naturalHeight || 0,
          });
        }
        // srcset
        if (img.srcset) {
          img.srcset.split(',').forEach(src => {
            const url = src.trim().split(' ')[0];
            if (url && !url.startsWith('data:')) {
              imgs.push({ src: url, naturalWidth: 0, naturalHeight: 0 });
            }
          });
        }
        // data-src (lazy loading)
        if (img.dataset.src && !img.dataset.src.startsWith('data:')) {
          imgs.push({ src: img.dataset.src, naturalWidth: 0, naturalHeight: 0 });
        }
      });

      // Background images
      document.querySelectorAll('*').forEach(el => {
        const bg = getComputedStyle(el).backgroundImage;
        if (bg && bg !== 'none') {
          const match = bg.match(/url\(['"]?([^'"()]+)['"]?\)/g);
          if (match) {
            match.forEach(m => {
              const url = m.replace(/url\(['"]?/, '').replace(/['"]?\)/, '');
              if (url && !url.startsWith('data:')) {
                imgs.push({ src: url, naturalWidth: 0, naturalHeight: 0 });
              }
            });
          }
        }
      });

      // Picture source elements
      document.querySelectorAll('picture source').forEach(source => {
        if (source.srcset) {
          source.srcset.split(',').forEach(src => {
            const url = src.trim().split(' ')[0];
            if (url && !url.startsWith('data:')) {
              imgs.push({ src: url, naturalWidth: 0, naturalHeight: 0 });
            }
          });
        }
      });

      return imgs;
    }, minWidth, minHeight);

    // Merge all image URLs
    domImages.forEach(img => imageUrls.add(img.src));

    console.log(`Found ${imageUrls.size} unique image URLs`);

    // Download images
    const downloadImage = async (imgUrl) => {
      let normalizedUrl = imgUrl;
      if (imgUrl.startsWith('//')) {
        normalizedUrl = `https:${imgUrl}`;
      }

      if (!tracker.shouldVisit(normalizedUrl)) return null;
      if (normalizedUrl.startsWith('data:')) return null;
      if (normalizedUrl.includes('chrome-extension://')) return null;
      if (normalizedUrl.includes('moz-extension://')) return null;

      // Skip tiny images (likely icons/tracking pixels)
      if (normalizedUrl.includes('1x1') || normalizedUrl.includes('pixel')) return null;

      tracker.mark(normalizedUrl);

      return limiter.run(async () => {
        try {
          const response = await fetch(normalizedUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
              'Accept': 'image/*,*/*;q=0.8',
            },
            timeout: 15000,
          });

          if (!response.ok) {
            console.warn(`Failed to download ${imgUrl}: ${response.status}`);
            return null;
          }

          const contentType = response.headers.get('content-type') || '';
          
          // Skip non-image content
          if (!contentType.includes('image')) {
            return null;
          }

          const ext = getFileExtension(imgUrl, contentType);
          const filename = generateFilename(imgUrl, ext);

          const buffer = await response.arrayBuffer();
          const base64 = Buffer.from(buffer).toString('base64');

          return {
            filename,
            url: normalizedUrl,
            originalUrl: imgUrl,
            content: base64,
            contentType,
            extension: ext,
            size: buffer.byteLength,
            sourceUrl: url,
          };
        } catch (error) {
          console.warn(`Error downloading ${normalizedUrl}:`, error.message);
          return null;
        }
      });
    };

    // Download all images in parallel
    const downloads = [];
    let count = 0;
    for (const imgUrl of imageUrls) {
      if (count >= maxImages) break;
      downloads.push(downloadImage(imgUrl));
      count++;
    }

    const results = await Promise.all(downloads);
    
    // Filter out nulls and small images
    for (const img of results) {
      if (img && img.size > 1000) { // Skip images smaller than 1KB
        images.push(img);
      }
    }

    console.log(`Downloaded ${images.length} valid images from ${url}`);

    return {
      url,
      images,
      totalFound: imageUrls.size,
      downloaded: images.length,
    };

  } catch (error) {
    console.error('Image extraction error:', error);
    throw error;
  } finally {
    if (browser) {
      try {
        await browser.close();
        console.log('Browser connection closed');
      } catch (e) {
        console.error('Error closing browser:', e);
      }
    }

    if (sessionId) {
      try {
        await fetch(`https://www.browserbase.com/v1/sessions/${sessionId}/stop`, {
          method: 'POST',
          headers: {
            'X-BB-API-Key': BROWSERBASE_API_KEY,
          },
        });
        console.log(`Session ${sessionId} cleaned up`);
      } catch (e) {
        console.error('Error cleaning up session:', e);
      }
    }
  }
}

// Extract images from multiple URLs
async function extractImagesFromUrls(urls, options = {}) {
  const results = [];
  const allImages = [];
  const startTime = Date.now();
  let totalBandwidth = 0;

  // Process URLs sequentially to avoid overwhelming Browserbase
  for (const url of urls) {
    try {
      const result = await extractImagesFromUrl(url, options);
      results.push(result);
      allImages.push(...result.images);
      
      // Track bandwidth
      const urlBandwidth = result.images.reduce((sum, img) => sum + (img.size || 0), 0);
      totalBandwidth += urlBandwidth;
    } catch (error) {
      console.error(`Failed to extract images from ${url}:`, error.message);
      results.push({
        url,
        images: [],
        totalFound: 0,
        downloaded: 0,
        error: error.message,
      });
    }
  }

  const totalDurationMs = Date.now() - startTime;

  return {
    results,
    allImages,
    totalUrls: urls.length,
    totalImages: allImages.length,
    // Cost tracking data
    totalDurationMs,
    totalBandwidthBytes: totalBandwidth,
  };
}

module.exports = {
  extractImagesFromUrl,
  extractImagesFromUrls,
};
