// Builds the Atlas website (support, privacy, terms) from docs/*.md into site/dist.
//   npm run site:build    then    npm run site:deploy
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const out = path.join(__dirname, 'dist');
const PAGES = [
  { slug: 'support', nav: 'Support', file: 'support.md', about: 'Get help with Atlas, the group trip planner.' },
  { slug: 'privacy', nav: 'Privacy', file: 'privacy-policy.md', about: 'What Atlas collects, where it goes and how to delete it.' },
  { slug: 'terms', nav: 'Terms', file: 'terms.md', about: 'The rules for using Atlas.' },
];

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const idOf = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hrefOf = (h) => {
  const page = PAGES.find((p) => p.file === h);
  return page ? `/${page.slug}` : h;
};

/** Links, bold, and bare web and email addresses. One pass, so a link's text is never linked twice. */
function inline(text) {
  return esc(text).replace(
    /\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)|(https:\/\/[^\s)]+[^\s).,])|([\w.+-]+@[\w-]+\.[a-z]{2,})/g,
    (_, bold, label, href, url, mail) => {
      if (bold) return `<strong>${inline(bold)}</strong>`;
      if (label) return `<a href="${hrefOf(href)}">${label}</a>`;
      return url ? `<a href="${url}">${url}</a>` : `<a href="mailto:${mail}">${mail}</a>`;
    },
  );
}

/** The small part of Markdown our docs use: #, ##, ###, lists and paragraphs. */
function parse(md) {
  const doc = { title: '', intro: '', sections: [] };
  let open = false;
  const add = (html) => {
    if (doc.sections.length) doc.sections[doc.sections.length - 1].html += html;
    else doc.intro += html;
  };
  const close = () => {
    if (open) add('</details>');
    open = false;
  };
  for (const block of md.trim().split(/\n{2,}/)) {
    if (block.startsWith('### ')) {
      close();
      add(`<details><summary>${inline(block.slice(4))}</summary>`);
      open = true;
    } else if (block.startsWith('## ')) {
      close();
      doc.sections.push({ title: block.slice(3), html: '' });
    } else if (block.startsWith('# ')) {
      doc.title = block.slice(2).replace(/^Atlas /, '');
    } else if (block.startsWith('- ')) {
      add(`<ul>${block.split('\n').map((l) => `<li>${inline(l.replace(/^- /, ''))}</li>`).join('')}</ul>`);
    } else {
      const mail = /^\*\*\[([^\]]+)\]\((mailto:[^)]+)\)\*\*$/.exec(block);
      if (mail) add(`<p><a class="button" href="${mail[2]}">${esc(mail[1])}</a></p>`);
      else add(`<p${/^Last updated/.test(block) ? ' class="date"' : ''}>${inline(block)}</p>`);
    }
  }
  close();
  return doc;
}

const bar = (now) => `<header class="bar wrap">
<a class="brand" href="/"><img src="/logo.png" alt="" width="40" height="40">Atlas</a>
<nav aria-label="Main">${PAGES.map((p) => `<a href="/${p.slug}"${p.slug === now ? ' aria-current="page"' : ''}>${p.nav}</a>`).join('')}</nav>
</header>`;

const shell = (title, about, body) => `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<meta name="theme-color" content="#F4F1EC">
<link rel="icon" href="/favicon.png">
<link rel="stylesheet" href="/style.css">
</head>
<body>
${body}
</body>
</html>
`;

function page(p, email) {
  const doc = parse(fs.readFileSync(path.join(root, 'docs', p.file), 'utf8'));
  return shell(`${doc.title} · Atlas`, p.about, `${bar(p.slug)}
<main class="wrap">
<div class="intro rise"><h1>${esc(doc.title)}</h1>${doc.intro}</div>
<div class="cols">
<nav class="toc" aria-label="On this page">${doc.sections.map((s) => `<a href="#${idOf(s.title)}">${esc(s.title)}</a>`).join('')}</nav>
<div class="rise">${doc.sections.map((s) => `<section class="card" id="${idOf(s.title)}"><h2>${esc(s.title)}</h2>${s.html}</section>`).join('\n')}</div>
</div>
</main>
<footer><div class="wrap"><span>Atlas, made by a student team</span><a href="mailto:${email}">${email}</a></div></footer>`);
}

const home = () => shell('Atlas · Plan trips together', 'Atlas is a group trip planner: plan together, split costs and keep the memories.', `<div class="hero">
<img src="/hero.jpg" alt="">
${bar('')}
<main class="wrap words"><h1 class="rise">One trip.<br>The whole crew.</h1>
<p class="rise">Atlas helps friends pick a place, plan the days, split the costs and keep the memories.</p>
<a class="button rise" href="/support">Get help</a></main>
</div>`);

/** Opened from the password reset email (see supabaseAuthService.sendPasswordReset). */
const reset = ({ supabaseUrl, supabaseKey }) => shell('Choose a new password · Atlas', 'Choose a new password for Atlas.', `${bar('')}
<main class="wrap"><div class="reset rise"><h1>Choose a new password</h1>
<p id="note" role="status">This page needs JavaScript to change your password.</p>
<form hidden data-api="${esc(supabaseUrl)}" data-key="${esc(supabaseKey)}">
<label>New password<input type="password" name="password" autocomplete="new-password" required></label>
<label>Type it again<input type="password" name="again" autocomplete="new-password" required></label>
<button class="button">Save password</button>
</form></div></main>
<script src="/reset.js"></script>`);

function build() {
  // The publishable key is public by design: it's already in the app (see docs/supabase-setup.md).
  const { extra } = JSON.parse(fs.readFileSync(path.join(root, 'app.json'), 'utf8')).expo;
  const email = /CONTACT_EMAIL = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'src/content/legal.ts'), 'utf8'))[1];
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
  const write = (name, text) => fs.writeFileSync(path.join(out, name), text);
  const copy = (from, to) => fs.copyFileSync(path.join(root, from), path.join(out, to));
  write('index.html', home());
  for (const p of PAGES) write(`${p.slug}.html`, page(p, email));
  write('reset.html', reset(extra));
  write('404.html', shell('Page not found · Atlas', 'Page not found.', `${bar('')}<main class="wrap intro"><h1>This page isn’t on the map</h1><p>Try <a href="/support">Support</a> instead.</p></main>`));
  write('_headers', '/*\n  X-Content-Type-Options: nosniff\n  X-Frame-Options: DENY\n  Referrer-Policy: strict-origin-when-cross-origin\n' +
    // The reset page may talk to our Supabase project and nothing else.
    ['/reset', '/reset.html'].map((p) => `${p}\n  Content-Security-Policy: default-src 'self'; connect-src ${extra.supabaseUrl}; form-action 'none'; base-uri 'none'; frame-ancestors 'none'\n  Cache-Control: no-store\n`).join(''));
  copy('site/style.css', 'style.css');
  copy('site/reset.js', 'reset.js');
  copy('site/logo.png', 'logo.png');
  copy('assets/favicon.png', 'favicon.png');
  copy('assets/images/home-hero.jpg', 'hero.jpg');
  const fonts = 'node_modules/@expo-google-fonts';
  copy(`${fonts}/instrument-serif/400Regular/InstrumentSerif_400Regular.ttf`, 'fonts/serif.ttf');
  copy(`${fonts}/plus-jakarta-sans/400Regular/PlusJakartaSans_400Regular.ttf`, 'fonts/sans.ttf');
  copy(`${fonts}/plus-jakarta-sans/600SemiBold/PlusJakartaSans_600SemiBold.ttf`, 'fonts/sans-semibold.ttf');
}

module.exports = { parse, PAGES };
if (require.main === module) build();
