// Renders the app icons and in-app mark from assets/brand/logo.png (the official Atlas logo).
// Needs pngjs (installed with expo-splash-screen). Re-run only when the logo changes.
// Run: node scripts/brand-icons.js
const { PNG } = require('pngjs'); const fs = require('fs');
const src = PNG.sync.read(fs.readFileSync('assets/brand/logo.png'));
// Ink bounding box, so the logo is centred by what's visible, not by the file's margins.
let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
for (let y = 0; y < src.height; y++) for (let x = 0; x < src.width; x++) if (src.data[(y * src.width + x) * 4 + 3] > 8) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
/** Area-average resample of the ink box into a `size` canvas, ink fitted to `fill` of it, premultiplied. */
function render(size, fill, bg) {
  const out = new PNG({ width: size, height: size });
  const k = (size * fill) / Math.max(bw, bh); // dest px per source px
  const ox = (size - bw * k) / 2, oy = (size - bh * k) / 2;
  for (let Y = 0; Y < size; Y++) for (let X = 0; X < size; X++) {
    // Source rectangle covered by this destination pixel.
    const sx0 = (X - ox) / k + x0, sx1 = (X + 1 - ox) / k + x0, sy0 = (Y - oy) / k + y0, sy1 = (Y + 1 - oy) / k + y0;
    let r = 0, g = 0, b = 0, a = 0, w = 0;
    for (let sy = Math.floor(sy0); sy < Math.ceil(sy1); sy++) for (let sx = Math.floor(sx0); sx < Math.ceil(sx1); sx++) {
      const wx = Math.min(sx + 1, sx1) - Math.max(sx, sx0), wy = Math.min(sy + 1, sy1) - Math.max(sy, sy0), ww = wx * wy;
      w += ww;
      if (sx < 0 || sy < 0 || sx >= src.width || sy >= src.height) continue;
      const i = (sy * src.width + sx) * 4, al = src.data[i + 3] / 255;
      r += src.data[i] * al * ww; g += src.data[i + 1] * al * ww; b += src.data[i + 2] * al * ww; a += al * ww;
    }
    const o = (Y * size + X) * 4; const A = w ? a / w : 0;
    if (bg) { // composite over the background: fully opaque
      for (let c = 0; c < 3; c++) out.data[o + c] = Math.round((w ? [r, g, b][c] / w : 0) + bg[c] * (1 - A));
      out.data[o + 3] = 255;
    } else {
      for (let c = 0; c < 3; c++) out.data[o + c] = A ? Math.round([r, g, b][c] / w / A) : 0;
      out.data[o + 3] = Math.round(A * 255);
    }
  }
  return PNG.sync.write(out);
}
const cream = [0xf4, 0xf1, 0xec];
fs.writeFileSync('assets/icon.png', render(1024, 0.66, cream));
fs.writeFileSync('assets/adaptive-icon.png', render(1024, 0.5, null));
fs.writeFileSync('assets/favicon.png', render(48, 0.86, cream));
fs.writeFileSync('assets/splash-icon.png', render(512, 0.9, null));
fs.writeFileSync('assets/brand/mark.png', render(256, 0.86, null));
console.log('ink box', bw, bh);
