/** @jest-environment node */
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';

import { CONTACT_EMAIL, PRIVACY, TERMS, toMarkdown } from '@/content/legal';

const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

test.each([['docs/privacy-policy.md', PRIVACY], ['docs/terms.md', TERMS]] as const)('%s matches the in-app text', (file, doc) => {
  if (process.env.UPDATE_DOCS === '1') fs.writeFileSync(path.join(root, file), toMarkdown(doc));
  expect(read(file)).toBe(toMarkdown(doc));
});

test('the policy names every outside service the code talks to, and gives a contact', () => {
  const text = toMarkdown(PRIVACY);
  for (const name of ['Supabase', 'Anthropic', 'Photon', 'Wikipedia', 'Google', CONTACT_EMAIL]) expect(text).toContain(name);
  // A new host in the network code means the policy needs another look.
  const hosts = [...read('src/services/placeService.ts').matchAll(/'https:\/\/([^/']+)/g)].map((m) => m[1]).sort();
  expect(hosts).toEqual(['en.wikipedia.org', 'photon.komoot.io']);
});

test('the support page shows the same contact email', () => {
  expect(read('docs/support.md')).toContain(`mailto:${CONTACT_EMAIL}`);
});

test('sign-up requires the terms, and both documents open signed in or out', () => {
  expect(read('src/screens/auth/SignupScreen.tsx')).toMatch(/agreed \? null : MUST_AGREE/);
  const profile = read('src/screens/profile/ProfileScreen.tsx');
  for (const s of ["navigate('PrivacyPolicy')", "navigate('Terms')", "navigate('BlockedPeople')", "label: 'Delete account'"]) expect(profile).toContain(s);
});

test('a production build is refused while the contact email is a placeholder', () => {
  const run = (profile: string) => {
    try {
      execFileSync(process.execPath, [path.join(root, 'scripts/release-check.js'), '--eas'], { env: { ...process.env, EAS_BUILD_PROFILE: profile }, stdio: 'pipe' });
      return true;
    } catch {
      return false;
    }
  };
  expect(run('preview')).toBe(true);
  expect(run('production')).toBe(!CONTACT_EMAIL.includes('@example.'));
});
