/** @jest-environment node */
import fs from 'fs';
import path from 'path';

import { cacheNameFor } from '@/data/cacheName';

const root = path.join(__dirname, '..');
function filesUnder(dir: string, exts: string[]): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return filesUnder(p, exts);
    return exts.some((x) => e.name.endsWith(x)) ? [p] : [];
  });
}

describe('per-person cache on the phone', () => {
  test('online accounts each get their own database file; demo mode shares one', () => {
    expect(cacheNameFor('cloud', 'a1b2-c3')).toBe('twg-cache-a1b2-c3.db');
    expect(cacheNameFor('cloud', 'x')).not.toBe(cacheNameFor('cloud', 'y'));
    expect(cacheNameFor('demo', 'anyone')).toBe('twg-demo.db');
  });
  test('an odd user id can’t reach outside the app’s folder', () => {
    expect(cacheNameFor('cloud', '../../etc/x')).toBe('twg-cache-______etc_x.db');
  });
});

describe('Firebase is fully gone', () => {
  test('no app code imports firebase', () => {
    const hits = filesUnder(path.join(root, 'src'), ['.ts', '.tsx']).filter((f) => /from ['"](firebase|@firebase)[/'"]/.test(fs.readFileSync(f, 'utf8')));
    expect(hits).toEqual([]);
  });
  test('firebase is not a dependency and its config files are removed', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    expect(pkg.dependencies.firebase).toBeUndefined();
    expect(fs.existsSync(path.join(root, 'firebase.json'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'firestore.rules'))).toBe(false);
  });
});

test('no secret Supabase key is in the app, its settings or the docs', () => {
  const files = [...filesUnder(path.join(root, 'src'), ['.ts', '.tsx']), path.join(root, 'app.json'), ...filesUnder(path.join(root, 'docs'), ['.md']), path.join(root, '.env.example')];
  const leaks = files.filter((f) => /sb_secret_[A-Za-z0-9]|"role"\s*:\s*"service_role"/.test(fs.readFileSync(f, 'utf8')));
  expect(leaks).toEqual([]);
});
