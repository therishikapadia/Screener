// Generates every raster/vector icon from branding/logo.svg.  Run: node branding/generate-icons.mjs
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const res = join(root, 'android/app/src/main/res');
const master = readFileSync(join(root, 'branding/logo.svg'));

// The mark alone (no background tile), in the master's 512 coordinate space
const MARK = `
  <defs><clipPath id="lens"><circle cx="226" cy="226" r="96"/></clipPath></defs>
  <g clip-path="url(#lens)">
    <rect x="158" y="250" width="36" height="140" rx="10" fill="#1F7A45"/>
    <rect x="208" y="205" width="36" height="185" rx="10" fill="#22A55A"/>
    <rect x="258" y="150" width="36" height="240" rx="10" fill="#4ADE80"/>
  </g>
  <circle cx="226" cy="226" r="118" fill="none" stroke="#F4F4F5" stroke-width="30"/>
  <path d="M312 312 L392 392" stroke="#F4F4F5" stroke-width="44" stroke-linecap="round"/>`;
const BG = '#0D1511';
// Mark bounding box is x/y 93..414 → centre 253.5, size 321
const MARK_CENTER = 253.5;
const MARK_SIZE = 321;

const markSvg = (canvas, markPx, bg) => {
  const s = markPx / MARK_SIZE;
  const t = canvas / 2 - MARK_CENTER * s;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}">` +
      (bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : '') +
      `<g transform="translate(${t} ${t}) scale(${s})">${MARK}</g></svg>`,
  );
};

const png = (svg, size, out) => {
  mkdirSync(dirname(out), { recursive: true });
  return sharp(svg, { density: 384 }).resize(size, size).png().toFile(out);
};

// ---- Android legacy launcher PNGs (API < 26) ----
const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [d, k] of Object.entries(densities)) {
  const dir = join(res, `mipmap-${d}`);
  await png(master, 48 * k, join(dir, 'ic_launcher.png'));
  const round = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><clipPath id="r"><circle cx="256" cy="256" r="256"/></clipPath></defs>` +
      `<g clip-path="url(#r)"><rect width="512" height="512" fill="${BG}"/><g transform="translate(${256 - MARK_CENTER * 0.82} ${256 - MARK_CENTER * 0.82}) scale(0.82)">${MARK}</g></g></svg>`,
  );
  await png(round, 48 * k, join(dir, 'ic_launcher_round.png'));
  // Superseded by the vector foreground; remove stale raster so it can't be picked up
  const fg = join(dir, 'ic_launcher_foreground.png');
  if (existsSync(fg)) rmSync(fg);
}

// ---- Android splash images (pre-Android 12) ----
const splashDirs = {
  drawable: [480, 320],
  'drawable-land-mdpi': [480, 320], 'drawable-land-hdpi': [800, 480], 'drawable-land-xhdpi': [1280, 720],
  'drawable-land-xxhdpi': [1600, 960], 'drawable-land-xxxhdpi': [1920, 1280],
  'drawable-port-mdpi': [320, 480], 'drawable-port-hdpi': [480, 800], 'drawable-port-xhdpi': [720, 1280],
  'drawable-port-xxhdpi': [960, 1600], 'drawable-port-xxxhdpi': [1280, 1920],
};
for (const [dir, [w, h]] of Object.entries(splashDirs)) {
  const markPx = Math.round(Math.min(w, h) * 0.28);
  const tile = await sharp(markSvg(markPx * 1.2, markPx)).png().toBuffer();
  await sharp({ create: { width: w, height: h, channels: 4, background: '#000000' } })
    .composite([{ input: tile, gravity: 'center' }])
    .png()
    .toFile(join(res, dir, 'splash.png'));
}

// ---- Web ----
writeFileSync(join(root, 'src/app/icon.svg'), master);
await png(master, 180, join(root, 'src/app/apple-icon.png'));
await png(master, 192, join(root, 'public/icons/icon-192.png'));
await png(master, 512, join(root, 'public/icons/icon-512.png'));
// Maskable: full-bleed background, mark inside the 80% safe zone
await png(markSvg(512, 300, BG), 512, join(root, 'public/icons/maskable-512.png'));

console.log('✔ icons generated');
