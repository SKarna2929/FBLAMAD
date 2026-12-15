import { readFileSync, existsSync } from 'fs';
import { join } from 'path';

/**
 * Automated copyright compliance: every package the app ships with must be credited in
 * docs/licenses.md, and every bundled image must exist and be listed in the asset table.
 */
const root = join(__dirname, '..');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
  dependencies: Record<string, string>;
  devDependencies: Record<string, string>;
};
const licenses = readFileSync(join(root, 'docs', 'licenses.md'), 'utf8');

describe('licenses & credits', () => {
  test('every runtime and dev dependency is listed with a license', () => {
    const missing = [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)].filter((name) => !licenses.includes(`\`${name}\``));
    expect(missing).toEqual([]);
  });

  test('no package is listed with an unknown license', () => {
    const rows = licenses.split('\n').filter((l) => l.startsWith('| `'));
    expect(rows.filter((r) => /\| — \|$|UNLICENSED/.test(r))).toEqual([]);
  });

  test('bundled photos and icons exist and are credited', () => {
    for (const f of ['home-hero', 'onboarding-plan', 'onboarding-swipe', 'onboarding-budget', 'onboarding-story']) {
      expect(existsSync(join(root, 'assets', 'images', `${f}.jpg`))).toBe(true);
    }
    for (const f of ['icon.png', 'adaptive-icon.png', 'splash-icon.png', 'favicon.png']) expect(existsSync(join(root, 'assets', f))).toBe(true);
    expect(licenses).toMatch(/Travel photography/);
    expect(licenses).toMatch(/Avataaars/);
    expect(licenses).toMatch(/Plus Jakarta Sans/);
    expect(licenses).toMatch(/trademark of Meta/);
  });
});
