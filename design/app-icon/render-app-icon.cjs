// Renders the iOS app icon (assets/images/icon.png) and the launch-screen image
// (assets/images/splash-icon.png) from the Brand Master mark.
//
// Icon A, approved by Peter 2026-12-01 (Phase D gate G1b):
//   - source: design/brand/quizvibe-mark.svg (mark v2, metallic gold), paths unchanged
//   - 1024 x 1024 PNG, sRGB, no alpha
//   - mark height 600 px, centred
//   - flat navy background #0B1220, full-bleed (iOS applies the corner mask)
//
// Splash, approved by Peter 2026-12-01 (Phase D plan rev 3):
//   - same source and mark (v2 metallic gold), mark height 600 px, centred
//   - 1024 x 1024 PNG with a TRANSPARENT background; the navy #0B1220 comes from
//     the expo-splash-screen config in app.json (imageWidth 200, contain)
//
// Do not change these values without a new approval. Run from the repo root:
//   node design/app-icon/render-app-icon.cjs
// Uses sharp from backend/node_modules (cd backend && npm ci first if missing).

const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const sharp = require(path.join(ROOT, 'backend', 'node_modules', 'sharp'));

const SOURCE = path.join(ROOT, 'design', 'brand', 'quizvibe-mark.svg');
const ICON_OUTPUT = path.join(ROOT, 'assets', 'images', 'icon.png');
const SPLASH_OUTPUT = path.join(ROOT, 'assets', 'images', 'splash-icon.png');
const SIZE = 1024;
const MARK_HEIGHT = 600;
const NAVY = '#0B1220';
const RENDER_DENSITY = 600; // rasterise the SVG well above target size before downscaling

async function renderMark() {
  const mark = await sharp(SOURCE, { density: RENDER_DENSITY }).resize({ height: MARK_HEIGHT }).png().toBuffer();
  const { width, height } = await sharp(mark).metadata();
  return { mark, width, height, left: Math.round((SIZE - width) / 2), top: Math.round((SIZE - height) / 2) };
}

async function renderIcon({ mark, left, top }) {
  await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: NAVY } })
    .composite([{ input: mark, left, top }])
    .flatten({ background: NAVY })
    .removeAlpha()
    .toColorspace('srgb')
    .png()
    .toFile(ICON_OUTPUT);
  const out = await sharp(ICON_OUTPUT).metadata();
  if (out.width !== SIZE || out.height !== SIZE || out.hasAlpha) {
    throw new Error(`unexpected icon output: ${out.width}x${out.height} alpha=${out.hasAlpha}`);
  }
}

async function renderSplash({ mark, left, top }) {
  await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: mark, left, top }])
    .png()
    .toFile(SPLASH_OUTPUT);
  const out = await sharp(SPLASH_OUTPUT).metadata();
  if (out.width !== SIZE || out.height !== SIZE || !out.hasAlpha) {
    throw new Error(`unexpected splash output: ${out.width}x${out.height} alpha=${out.hasAlpha}`);
  }
}

async function main() {
  const m = await renderMark();
  await renderIcon(m);
  await renderSplash(m);
  console.log(`icon.png + splash-icon.png: ${SIZE}x${SIZE}, mark ${m.width}x${m.height} at (${m.left}, ${m.top})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
