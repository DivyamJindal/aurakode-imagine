const puppeteer = require('puppeteer');
const axios = require('axios');
const sharp = require('sharp');

// Concurrency limiter for parallel downloads
class ConcurrencyLimiter {
  constructor(maxConcurrent = 15) {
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

// Launch local Chromium browser (FREE - no API keys needed)
async function launchBrowser() {
  console.log('Launching browser...');
  
  const browser = await puppeteer.launch({
    headless: 'new',
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1920,1080',
    ],
  });
  
  console.log('Browser launched!');
  return browser;
}

async function extractImagesFromUrl(browser, url, options = {}) {
  const { maxImages = 200, minWidth = 50, minHeight = 50 } = options;
  const page = await browser.newPage();

  try {
    await page.setViewport({ width: 1920, height: 1080 });
    
    // Faster page load - don't wait for all resources
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    // Quick scroll to trigger lazy loading
    await page.evaluate(async () => {
      const delay = ms => new Promise(r => setTimeout(r, ms));
      const height = document.body.scrollHeight;
      for (let i = 0; i < height; i += 500) {
        window.scrollTo(0, i);
        await delay(100);
      }
      window.scrollTo(0, 0);
    });
    
    // Short wait for lazy images
    await new Promise(r => setTimeout(r, 1000));

    // Extract ALL image sources - comprehensive search
    const imageData = await page.evaluate(() => {
      const images = [];
      const seen = new Set();
      
      // Helper to add image if not seen
      const addImage = (url, width = 0, type = 'img') => {
        if (!url || seen.has(url)) return;
        if (!url.startsWith('http') && !url.startsWith('data:')) return;
        seen.add(url);
        images.push({ url, width, type });
      };

      // 1. Regular IMG elements
      document.querySelectorAll('img').forEach(img => {
        if (img.src) addImage(img.src, img.naturalWidth || 0, 'img');
        
        // Lazy loading attributes
        ['data-src', 'data-lazy-src', 'data-original', 'data-lazy', 'data-srcset'].forEach(attr => {
          const val = img.getAttribute(attr);
          if (val) addImage(val, 0, 'img');
        });
        
        // Srcset for highest resolution
        const srcset = img.srcset || img.getAttribute('data-srcset');
        if (srcset) {
          srcset.split(',').forEach(entry => {
            const parts = entry.trim().split(/\s+/);
            if (parts[0]) {
              const width = parts[1] ? parseInt(parts[1]) : 0;
              addImage(parts[0], width, 'img');
            }
          });
        }
      });
      
      // 2. Picture elements
      document.querySelectorAll('picture source').forEach(source => {
        const srcset = source.srcset;
        if (srcset) {
          srcset.split(',').forEach(entry => {
            const parts = entry.trim().split(/\s+/);
            const width = parts[1] ? parseInt(parts[1]) : 0;
            addImage(parts[0], width, 'picture');
          });
        }
      });

      // 3. Background images from CSS
      document.querySelectorAll('*').forEach(el => {
        const style = window.getComputedStyle(el);
        const bg = style.backgroundImage;
        if (bg && bg !== 'none') {
          const matches = bg.match(/url\(['"]?([^'"()]+)['"]?\)/g);
          if (matches) {
            matches.forEach(match => {
              const url = match.replace(/url\(['"]?/, '').replace(/['"]?\)/, '');
              addImage(url, 0, 'background');
            });
          }
        }
      });

      // 4. SVG elements (inline and referenced)
      document.querySelectorAll('svg').forEach((svg, i) => {
        // For inline SVGs, we'll serialize them
        const svgData = new XMLSerializer().serializeToString(svg);
        const base64 = btoa(unescape(encodeURIComponent(svgData)));
        addImage(`data:image/svg+xml;base64,${base64}`, svg.clientWidth || 100, 'svg');
      });

      // 5. SVG use/image elements
      document.querySelectorAll('use, image').forEach(el => {
        const href = el.getAttribute('href') || el.getAttribute('xlink:href');
        if (href) addImage(href, 0, 'svg');
      });

      // 6. Video posters
      document.querySelectorAll('video[poster]').forEach(video => {
        addImage(video.poster, 0, 'poster');
      });

      // 7. Input images
      document.querySelectorAll('input[type="image"]').forEach(input => {
        if (input.src) addImage(input.src, 0, 'input');
      });

      // 8. Object/embed elements
      document.querySelectorAll('object[data], embed[src]').forEach(el => {
        const src = el.getAttribute('data') || el.getAttribute('src');
        if (src && /\.(png|jpg|jpeg|gif|webp|svg|ico)(\?|$)/i.test(src)) {
          addImage(src, 0, 'embed');
        }
      });

      // 9. Link icons (favicons, apple-touch-icons)
      document.querySelectorAll('link[rel*="icon"]').forEach(link => {
        if (link.href) addImage(link.href, 0, 'icon');
      });

      // 10. Meta images (og:image, twitter:image)
      document.querySelectorAll('meta[property*="image"], meta[name*="image"]').forEach(meta => {
        const content = meta.getAttribute('content');
        if (content) addImage(content, 0, 'meta');
      });
      
      return images;
    });

    // Sort by expected width (highest first) and take top images
    imageData.sort((a, b) => b.width - a.width);
    const uniqueUrls = imageData.slice(0, maxImages);
    
    console.log(`Found ${uniqueUrls.length} image URLs from ${url}`);
    
    // Download images with concurrency limiter for speed
    const images = [];
    const limiter = new ConcurrencyLimiter(15);
    
    const downloadPromises = uniqueUrls.map((imgData) => 
      limiter.run(async () => {
        const imgUrl = imgData.url;
        try {
          const response = await axios.get(imgUrl, {
            responseType: 'arraybuffer',
            timeout: 8000,
            headers: { 
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
              'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
              'Accept-Encoding': 'gzip, deflate, br',
            },
            maxRedirects: 3,
          });

          const buffer = Buffer.from(response.data);
          const metadata = await sharp(buffer).metadata();

          if (metadata.width >= minWidth && metadata.height >= minHeight) {
            // Extract filename from URL
            const urlPath = imgUrl.split('?')[0];
            const urlFilename = urlPath.split('/').pop() || 'image';
            const ext = metadata.format || 'jpg';
            const cleanName = urlFilename.replace(/\.[^.]+$/, '').slice(0, 50) || 'image';
            
            return {
              url: imgUrl,
              content: buffer.toString('base64'),
              contentType: `image/${metadata.format || 'jpeg'}`,
              format: (metadata.format || 'jpeg').toUpperCase(),
              width: metadata.width,
              height: metadata.height,
              size: buffer.length,
              filename: `${cleanName}.${ext}`,
              sourceUrl: url,
              resolution: metadata.width * metadata.height,
              sourceType: imgData.type || 'img',
            };
          }
          return null;
        } catch (e) {
          return null; // Skip failed images silently
        }
      })
    );
    
    const results = await Promise.all(downloadPromises);
    results.forEach(r => {
      if (r) images.push(r);
    });

    console.log(`Downloaded ${images.length} valid images from ${url}`);
    return { url, images, totalFound: uniqueUrls.length, downloaded: images.length };
  } finally {
    await page.close();
  }
}

async function extractImagesFromUrls(urls, options = {}) {
  let browser;
  const allImages = [];
  const results = [];
  const startTime = Date.now();

  try {
    browser = await launchBrowser();

    for (const url of urls) {
      console.log(`\nExtracting from: ${url}`);
      const result = await extractImagesFromUrl(browser, url, options);
      results.push(result);
      allImages.push(...result.images);
    }
  } catch (error) {
    console.error('Extraction error:', error.message);
    throw error;
  } finally {
    if (browser) {
      try {
        await browser.close();
        console.log('Browser closed');
      } catch (e) {
        console.error('Error closing browser:', e.message);
      }
    }
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\nExtraction complete in ${duration}s`);
  console.log(`Total images: ${allImages.length}`);
  
  return {
    allImages,
    results,
    totalImages: allImages.length,
    totalDurationMs: Date.now() - startTime,
  };
}

module.exports = { extractImagesFromUrls };
