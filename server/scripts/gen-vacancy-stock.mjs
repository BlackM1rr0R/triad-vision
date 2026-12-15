// One-off generator of the built-in vacancy cover gallery (server/assets/vacancy-stock/<sector>-<n>.webp, 1280x720).
// Stylised illustrations (no photos, no licences). Run: node server/scripts/gen-vacancy-stock.mjs
import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'vacancy-stock');
mkdirSync(out, { recursive: true });

// Glyphs drawn in a 200x200 box, stroke/fill = currentColor-like "F".
const G = (f) => ({
  logistics: `<rect x="10" y="60" width="110" height="80" rx="8" fill="${f}"/><path d="M120 85h40l30 30v25h-70z" fill="${f}"/><circle cx="55" cy="150" r="20" fill="${f}" stroke="#0000001f" stroke-width="6"/><circle cx="155" cy="150" r="20" fill="${f}" stroke="#0000001f" stroke-width="6"/>`,
  courier: `<path d="M30 70l70-35 70 35v80l-70 35-70-35z" fill="${f}"/><path d="M30 70l70 35 70-35M100 105v80" fill="none" stroke="#0000002e" stroke-width="8"/>`,
  industry: `<path d="M10 180V90l50 30V90l50 30V90l50 30V40h30v140z" fill="${f}"/><rect x="150" y="10" width="14" height="40" fill="${f}"/>`,
  construction: `<path d="M20 180h160M60 180V60h80v120M30 60h140M100 60V10l60 20" fill="none" stroke="${f}" stroke-width="14" stroke-linejoin="round" stroke-linecap="round"/><rect x="85" y="100" width="30" height="40" fill="${f}"/>`,
  hospitality: `<path d="M20 150h160M40 150a60 60 0 0 1 120 0M100 82V62" fill="none" stroke="${f}" stroke-width="14" stroke-linecap="round"/><circle cx="100" cy="52" r="10" fill="${f}"/>`,
  healthcare: `<path d="M75 20h50v55h55v50h-55v55H75v-55H20V75h55z" fill="${f}"/>`,
  agriculture: `<path d="M100 185V90M100 120c0-40-30-60-70-60 0 40 30 60 70 60zM100 95c0-35 25-55 65-55 0 35-25 55-65 55z" fill="${f}" stroke="${f}" stroke-width="6" stroke-linejoin="round"/>`,
  other: `<rect x="20" y="65" width="160" height="110" rx="14" fill="${f}"/><path d="M70 65V45a12 12 0 0 1 12-12h36a12 12 0 0 1 12 12v20" fill="none" stroke="${f}" stroke-width="12"/><path d="M20 115h160" stroke="#0000002e" stroke-width="8"/>`,
});

const PAL = {
  logistics: [['#0f4c81', '#38a3d1'], ['#1b2a41', '#4f8fc0'], ['#e8f1f8', '#a9cde8']],
  courier: [['#b45309', '#f59e0b'], ['#7c2d12', '#fb923c'], ['#fff4e0', '#fcd9a0']],
  industry: [['#334155', '#64748b'], ['#0f172a', '#475569'], ['#eef2f6', '#c5d0dc']],
  construction: [['#a16207', '#facc15'], ['#3f3f46', '#eab308'], ['#fff9db', '#f7e08a']],
  hospitality: [['#9f1239', '#f43f5e'], ['#4c0519', '#e11d48'], ['#fff0f3', '#fbc2cf']],
  healthcare: [['#0e7490', '#22d3ee'], ['#134e4a', '#2dd4bf'], ['#e6fbfd', '#a5ecf3']],
  agriculture: [['#166534', '#4ade80'], ['#14532d', '#84cc16'], ['#eefbe9', '#b7e8a4']],
  other: [['#4338ca', '#818cf8'], ['#1e1b4b', '#6366f1'], ['#eeefff', '#c3c6fb']],
};

const svg = (sector, i) => {
  const [a, b] = PAL[sector][i];
  const light = i === 2;
  const fg = light ? a.replace(/^#e.*/, '#0f4c81') : '#ffffff';
  const glyphColor = light ? '#' + (sector === 'construction' ? 'a16207' : PAL[sector][0][0].slice(1)) : '#ffffffee';
  const x = [430, 400, 460][i];
  const rot = [0, -6, 4][i];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="1280" height="720" fill="url(#g)"/>
<circle cx="${[200, 1100, 1050][i]}" cy="${[600, 140, 560][i]}" r="${[320, 280, 360][i]}" fill="#ffffff" opacity="${light ? 0.45 : 0.1}"/>
<circle cx="${[1150, 120, 160][i]}" cy="${[90, 640, 120][i]}" r="${[180, 200, 150][i]}" fill="#ffffff" opacity="${light ? 0.35 : 0.08}"/>
<path d="M0 ${[560, 600, 520][i]} Q320 ${[480, 520, 600][i]} 640 ${[560, 600, 540][i]} T1280 ${[540, 580, 560][i]} V720 H0z" fill="#000" opacity="0.10"/>
<g transform="translate(${x} 160) rotate(${rot} 200 200) scale(2.1)">${G(glyphColor)[sector]}</g>
</svg>`;
};

for (const sector of Object.keys(PAL)) {
  for (let i = 0; i < 3; i++) {
    const buf = await sharp(Buffer.from(svg(sector, i))).webp({ quality: 82 }).toBuffer();
    writeFileSync(join(out, `${sector}-${i + 1}.webp`), buf);
  }
}
console.log('done');
