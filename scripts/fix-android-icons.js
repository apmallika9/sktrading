/**
 * Re-encode Android launcher PNGs so AAPT can compile them.
 * Run: npm run fix-android-icons  (or: node scripts/fix-android-icons.js)
 * Requires: npm install --save-dev sharp
 */
const path = require('path');
const fs = require('fs');

const resDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const densities = [
  { name: 'mipmap-mdpi', size: 48 },
  { name: 'mipmap-hdpi', size: 72 },
  { name: 'mipmap-xhdpi', size: 96 },
  { name: 'mipmap-xxhdpi', size: 144 },
  { name: 'mipmap-xxxhdpi', size: 192 },
];

async function main() {
  let sharp;
  try {
    sharp = require('sharp');
  } catch (e) {
    console.error('Run: npm install --save-dev sharp');
    process.exit(1);
  }

  let sourceBuffer = null;
  const xxxhdpiLauncher = path.join(resDir, 'mipmap-xxxhdpi', 'ic_launcher.png');
  if (fs.existsSync(xxxhdpiLauncher)) {
    try {
      sourceBuffer = await sharp(fs.readFileSync(xxxhdpiLauncher)).toBuffer();
    } catch (_) {}
  }
  if (!sourceBuffer) {
    console.warn('No valid source icon; generating placeholder (solid color).');
    sourceBuffer = await sharp({
      create: { width: 192, height: 192, channels: 4, background: { r: 13, g: 128, b: 80, alpha: 1 } }
    }).png().toBuffer();
  }

  for (const d of densities) {
    const dir = path.join(resDir, d.name);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    for (const base of ['ic_launcher', 'ic_launcher_round']) {
      const outPath = path.join(dir, `${base}.png`);
      try {
        const buf = await sharp(sourceBuffer)
          .resize(d.size, d.size)
          .png({ compressionLevel: 6 })
          .toBuffer();
        fs.writeFileSync(outPath, buf);
        console.log('OK:', outPath);
      } catch (e) {
        console.error('Error:', outPath, e.message);
      }
    }
  }
}

main();
