// Builds the web copies of the nine App Store promotional images and the
// Open Graph share image for quizvibe.se.
//
// Folders starting with "_" are not published by Jekyll, so this script stays
// out of the public site. The PNG originals are NOT committed — only the
// resized WebP copies in docs/assets/store/.
//
// Usage (from the repo root):
//   node docs/_tools/build-images.mjs "<folder with the nine PNGs>"
//
// sharp is taken from backend/node_modules (already a backend dependency).
// Set SHARP_DIR to another folder that has node_modules/sharp if needed.
//
// The artwork is never cropped or edited: every image is only scaled down
// (keeping its aspect ratio) and re-encoded.

import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const docs = path.resolve(here, '..');
const repo = path.resolve(docs, '..');

const sharpBase = process.env.SHARP_DIR
  ? path.join(process.env.SHARP_DIR, 'package.json')
  : path.join(repo, 'backend', 'package.json');
const sharp = createRequire(sharpBase)('sharp');

const srcDir = process.argv[2];
if (!srcDir || !fs.existsSync(srcDir)) {
  console.error('Give the folder with the nine App Store PNGs as the first argument.');
  process.exit(1);
}

// Slot number in the file name → web slug. File names change between
// versions (v1, ASC_1206x2622 …), the leading number does not.
const SLUGS = {
  '01': 'hero',
  '02': 'party',
  '03': 'on-the-go',
  '04': 'just-play',
  '05': 'remote',
  '06': 'generations',
  '07': 'memories',
  '08': 'customization',
  '09': 'rematch',
};
const WIDTHS = [480, 720, 960];

const outDir = path.join(docs, 'assets', 'store');
fs.mkdirSync(outDir, { recursive: true });

const files = fs.readdirSync(srcDir).filter((f) => /\.png$/i.test(f));
const found = {};
for (const f of files) {
  const m = f.match(/_(0[1-9])_/);
  if (m && SLUGS[m[1]]) found[m[1]] = path.join(srcDir, f);
}
const missing = Object.keys(SLUGS).filter((k) => !found[k]);
if (missing.length) {
  console.error('Missing images for slots: ' + missing.join(', '));
  process.exit(1);
}

for (const [slot, file] of Object.entries(found).sort()) {
  const slug = `${slot}-${SLUGS[slot]}`;
  const meta = await sharp(file).metadata();
  for (const w of WIDTHS) {
    const width = Math.min(w, meta.width); // never upscale
    const out = path.join(outDir, `${slug}-${w}.webp`);
    await sharp(file).resize({ width }).webp({ quality: 82, effort: 6 }).toFile(out);
    const kb = Math.round(fs.statSync(out).size / 1024);
    console.log(`${path.basename(file)} → ${path.relative(docs, out)} (${kb} KB)`);
  }
}

// ── Apple touch icon (home-screen bookmark) from the app icon ───────────
const appIcon = path.join(repo, 'assets', 'images', 'icon.png');
if (fs.existsSync(appIcon)) {
  const iconOut = path.join(docs, 'assets', 'brand', 'quizvibe-app-icon-180.png');
  await sharp(appIcon).resize(180, 180).png({ compressionLevel: 9 }).toFile(iconOut);
  console.log(`App icon → ${path.relative(docs, iconOut)}`);
}

// ── Open Graph image (1200×630)─────────────────────────────────────────
// Navy background, the QuizVibe logo and slogan on the left, the Hero image
// placed whole (scaled, not cropped) on the right.
const OG_W = 1200;
const OG_H = 630;
const heroH = 570;
const hero = await sharp(found['01']).resize({ height: heroH }).png().toBuffer();
const heroMeta = await sharp(hero).metadata();

const logoSvg = fs.readFileSync(path.join(docs, 'assets', 'brand', 'quizvibe-logo.svg'));
const logo = await sharp(logoSvg, { density: 300 }).resize({ width: 300 }).png().toBuffer();
const logoMeta = await sharp(logo).metadata();

const text = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${OG_W}" height="${OG_H}">
  <style>
    .h { font: 700 54px 'Segoe UI', Arial, sans-serif; fill: #FFFFFF; }
    .g { font: 700 54px 'Segoe UI', Arial, sans-serif; fill: #F5A623; }
    .s { font: 500 28px 'Segoe UI', Arial, sans-serif; fill: #A8B3C7; }
  </style>
  <text x="80" y="${70 + logoMeta.height + 80}" class="h">Play your way.</text>
  <text x="80" y="${70 + logoMeta.height + 146}" class="g">Anytime. Anywhere.</text>
  <text x="80" y="${70 + logoMeta.height + 206}" class="s">Free to download. Free to play.</text>
</svg>`);

const ogDir = path.join(docs, 'assets', 'og');
fs.mkdirSync(ogDir, { recursive: true });
const ogOut = path.join(ogDir, 'quizvibe-og.png');
await sharp({ create: { width: OG_W, height: OG_H, channels: 3, background: '#0B1220' } })
  .composite([
    { input: logo, left: 80, top: 70 },
    { input: text, left: 0, top: 0 },
    { input: hero, left: OG_W - heroMeta.width - 110, top: Math.round((OG_H - heroH) / 2) },
  ])
  .png({ compressionLevel: 9 })
  .toFile(ogOut);
console.log(`OG image → ${path.relative(docs, ogOut)} (${Math.round(fs.statSync(ogOut).size / 1024)} KB)`);
