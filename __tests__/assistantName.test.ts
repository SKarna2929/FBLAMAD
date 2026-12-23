import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => {
  const p = join(dir, n);
  return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
});

test('the planner is called Atlas AI; "Copilot" survives only as the route and in code names', () => {
  const route = /name="Copilot"|navigate\('Copilot'|RootScreenProps<'Copilot'>|^\s+Copilot: \{/;
  const left = files(join(__dirname, '../src')).flatMap((f) =>
    readFileSync(f, 'utf8').split('\n').filter((l) => /\bCopilot\b/.test(l) && !route.test(l)).map((l) => `${f}: ${l.trim()}`));
  expect(left).toEqual([]);
});
