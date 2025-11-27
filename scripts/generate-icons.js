const sharp = require('sharp');
const pngToIco = require('png-to-ico');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const inputPath = path.join(__dirname, '..', 'public', 'icon.png');
const publicDir = path.join(__dirname, '..', 'public');

async function generateIcons() {
  console.log('Generating icons...');

  // Ensure the input file exists
  if (!fs.existsSync(inputPath)) {
    console.error('Input icon.png not found!');
    process.exit(1);
  }

  // Generate different sizes for iconset (Mac)
  const sizes = [16, 32, 64, 128, 256, 512, 1024];
  const iconsetDir = path.join(publicDir, 'icon.iconset');
  
  // Create iconset directory
  if (!fs.existsSync(iconsetDir)) {
    fs.mkdirSync(iconsetDir, { recursive: true });
  }

  // Generate PNG files for Mac iconset
  for (const size of sizes) {
    await sharp(inputPath)
      .resize(size, size)
      .png()
      .toFile(path.join(iconsetDir, `icon_${size}x${size}.png`));
    
    // Also create @2x versions
    if (size <= 512) {
      await sharp(inputPath)
        .resize(size * 2, size * 2)
        .png()
        .toFile(path.join(iconsetDir, `icon_${size}x${size}@2x.png`));
    }
  }

  console.log('✓ Generated PNG sizes');

  // Generate .icns for Mac using iconutil (macOS only)
  try {
    execSync(`iconutil -c icns "${iconsetDir}" -o "${path.join(publicDir, 'icon.icns')}"`, {
      stdio: 'inherit'
    });
    console.log('✓ Generated icon.icns');
  } catch (e) {
    console.log('⚠ Could not generate .icns (iconutil not available)');
  }

  // Generate .ico for Windows
  try {
    // Create a 256x256 PNG for ico conversion
    const png256Path = path.join(publicDir, 'icon-256.png');
    await sharp(inputPath)
      .resize(256, 256)
      .png()
      .toFile(png256Path);

    const icoBuffer = await pngToIco(png256Path);
    fs.writeFileSync(path.join(publicDir, 'icon.ico'), icoBuffer);
    fs.unlinkSync(png256Path); // Clean up temp file
    console.log('✓ Generated icon.ico');
  } catch (e) {
    console.error('Error generating ico:', e.message);
  }

  // Clean up iconset directory
  try {
    fs.rmSync(iconsetDir, { recursive: true });
  } catch (e) {
    // Ignore cleanup errors
  }

  console.log('\nDone! Icons generated in public/');
}

generateIcons().catch(console.error);
