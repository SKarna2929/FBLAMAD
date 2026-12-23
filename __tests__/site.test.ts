/** @jest-environment node */
import fs from 'fs';
import path from 'path';

const { parse, PAGES } = jest.requireActual('../site/build.js') as {
  parse: (md: string) => { title: string; intro: string; sections: { title: string; html: string }[] };
  PAGES: { slug: string; file: string }[];
};

test.each(PAGES.map((p) => [p.slug, p.file]))('the website’s %s page carries all of docs/%s', (_slug, file) => {
  const md = fs.readFileSync(path.join(__dirname, '..', 'docs', file), 'utf8');
  const doc = parse(md);
  expect(doc.sections.map((s) => s.title)).toEqual([...md.matchAll(/^## (.+)$/gm)].map((m) => m[1]));
  const html = doc.intro + doc.sections.map((s) => s.html).join('');
  expect(html).not.toMatch(/\*\*|\]\(|\.md"/); // no leftover Markdown, no links to files that aren't on the site
  expect((html.match(/<li>/g) ?? []).length).toBe((md.match(/^- /gm) ?? []).length);
});

test('the reset email opens the site’s password page', () => {
  const read = (p: string) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  expect(read('src/services/supabaseAuthService.ts')).toMatch(/RESET_URL = 'https:\/\/atlastrips\.netlify\.app\/reset'[\s\S]*redirectTo: RESET_URL/);
  expect(read('site/build.js')).toContain("write('reset.html'");
});
