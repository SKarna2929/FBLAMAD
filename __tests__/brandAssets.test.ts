/**
 * The Atlas logo is the app's icon everywhere: store icon, Android adaptive icon, web favicon and
 * the in-app mark. These check the files are shaped the way each platform needs.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { Png, readPng } from './helpers/png';

const root = join(__dirname, '..');
const png = (p: string) => readPng(join(root, p));
const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8')).expo;

/** Bounding box of visible ink: pixels that are opaque and not the background colour. */
function inkBox(img: Png, bg?: [number, number, number]) {
  let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
  for (let y = 0; y < img.height; y++)
    for (let x = 0; x < img.width; x++) {
      const i = (y * img.width + x) * 4;
      const [r, g, b, a] = [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]];
      const ink = bg ? Math.abs(r - bg[0]) + Math.abs(g - bg[1]) + Math.abs(b - bg[2]) > 24 : a > 24;
      if (ink) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    }
  return { x0, y0, x1, y1 };
}
const hex = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];

describe('Atlas brand assets', () => {
  test('store icon: 1024 × 1024, fully opaque, the logo on the brand cream', () => {
    const icon = png(app.icon.replace('./', ''));
    expect([icon.width, icon.height]).toEqual([1024, 1024]);
    for (let i = 3; i < icon.data.length; i += 4) expect(icon.data[i]).toBe(255);
    expect(Array.from(icon.data.slice(0, 3))).toEqual(hex('#F4F1EC'));
    const box = inkBox(icon, hex('#F4F1EC'));
    // Logo is present and comfortably inside the corners iOS rounds away.
    expect(box.x1 - box.x0).toBeGreaterThan(600);
    expect(box.x0).toBeGreaterThan(80);
    expect(box.y0).toBeGreaterThan(80);
  });

  test('Android adaptive icon: transparent, cream behind it, logo inside the safe zone', () => {
    expect(app.android.adaptiveIcon.backgroundColor).toBe('#F4F1EC');
    const fg = png(app.android.adaptiveIcon.foregroundImage.replace('./', ''));
    expect([fg.width, fg.height]).toEqual([1024, 1024]);
    expect(fg.data[3]).toBe(0);
    // Launchers may crop to a circle 66 % of the canvas across: every visible pixel stays inside it.
    const c = 511.5, r = 1024 * 0.33;
    let outside = 0;
    for (let y = 0; y < fg.height; y++)
      for (let x = 0; x < fg.width; x++) if (fg.data[(y * fg.width + x) * 4 + 3] > 24 && Math.hypot(x - c, y - c) > r) outside++;
    expect(outside).toBe(0);
    const box = inkBox(fg);
    expect(box.x1 - box.x0).toBeGreaterThan(500); // and it still fills the zone
  });

  test('favicon and in-app mark are the Atlas logo, not the old route-and-dots motif', () => {
    expect([png('assets/favicon.png').width, png('assets/favicon.png').height]).toEqual([48, 48]);
    const mark = png('assets/brand/mark.png');
    expect(mark.width).toBe(256);
    const src = readFileSync(join(root, 'src/components/BrandMark.tsx'), 'utf8');
    expect(src).toContain('brand/mark.png');
    expect(src).not.toMatch(/strokeDasharray|<Circle/);
  });
});
