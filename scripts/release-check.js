// Stops a store build that still has placeholder contact details.
// Run by hand with `npm run release:check`; EAS runs it with --eas before every build, where only
// the production profile is held to it.
const fs = require('fs');
const path = require('path');

if (process.argv.includes('--eas') && process.env.EAS_BUILD_PROFILE !== 'production') process.exit(0);
const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'content', 'legal.ts'), 'utf8');
const email = /CONTACT_EMAIL = '([^']*)'/.exec(src)?.[1] ?? '';
if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(email) || /@example\./i.test(email)) {
  console.error(`Not ready to release: CONTACT_EMAIL in src/content/legal.ts is "${email}". Set the real address, then run: UPDATE_DOCS=1 npx jest legal`);
  process.exit(1);
}
console.log('Release check passed.');
