// Renders the iOS app icon (assets/images/icon.png) from the Brand Master mark.
//
// Icon A, approved by Peter 2026-12-01 (Phase D gate G1b):
//   - source: design/brand/quizvibe-mark.svg (mark v2, metallic gold), paths unchanged
//   - 1024 x 1024 PNG, sRGB, no alpha
//   - mark height 600 px, centred
//   - flat navy background #0B1220, full-bleed (iOS applies the corner mask)
//
// Do not change these values without a new approval. Run from the repo root:
//   node design/app-icon/render-app-icon.cjs
// Uses sharp from backend/node_modules (cd backend && npm ci first if missing).

const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const sharp = require(path.join(ROOT, 'backend', 'node_modules', 'sharp'));

const SOURCE = path.join(ROOT, 'design', 'brand', 'quizvibe-mark.svg');
const OUTPUT = path.join(ROOT, 'assets', 'images', 'icon.png');
const SIZE = 1024;
const MARK_HEIGHT = 600;
const NAVY = '#0B1220';
const RENDER_DENSITY = 600; // rasterise the SVG well above target size before downscaling

async function main() {
  const mark = await sharp(SOURCE, { density: RENDER_DENSITY }).resize({ height: MARK_HEIGHT }).png().toBuffer();
  const { width, height } = await sharp(mark).metadata();
  const left = Math.round((SIZE - width) / 2);
  const top = Math.round((SIZE - height) / 2);

  await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: NAVY } })
    .composite([{ input: mark, left, top }])
    .flatten({ background: NAVY })
    .removeAlpha()
    .toColorspace('srgb')
    .png()
    .toFile(OUTPUT);

  const out = await sharp(OUTPUT).metadata();
  if (out.width !== SIZE || out.height !== SIZE || out.hasAlpha) {
    throw new Error(`unexpected output: ${out.width}x${out.height} alpha=${out.hasAlpha}`);
  }
  console.log(`icon.png: ${SIZE}x${SIZE}, mark ${width}x${height} at (${left}, ${top}), no alpha`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
