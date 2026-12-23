/**
 * Privacy Policy and Terms: the one source for the in-app screens and the public copies in docs/.
 * After editing, run `UPDATE_DOCS=1 npx jest legal` to rewrite the docs (a test keeps them equal).
 * If what the app collects or sends changes, change this too.
 */

/** Shown publicly. `npm run release:check` (and every production build) fails while it's the placeholder. */
export const CONTACT_EMAIL = 'atlastripsnow@gmail.com';

/** Bump when the terms change; stored with each account at sign-up. */
export const TERMS_VERSION = '2026-12-23';

export interface LegalSection {
  title: string;
  /** Strings are paragraphs; arrays are bullet lists. */
  body: (string | string[])[];
}
export interface LegalDoc {
  title: string;
  updated: string;
  intro: string;
  /** Three quick points shown as tiles in the app only. */
  glance: { icon: 'eye-off-outline' | 'people-outline' | 'trash-outline' | 'heart-outline' | 'flag-outline' | 'person-outline'; text: string }[];
  sections: LegalSection[];
}

export const PRIVACY: LegalDoc = {
  title: 'Privacy Policy',
  updated: 'December 23, 2026',
  intro:
    'Atlas is a group trip planner made by a student team. This page says what the app collects, where it goes and how to delete it. We don’t sell your data, show ads, or use analytics or tracking tools.',
  glance: [
    { icon: 'eye-off-outline', text: 'No ads or tracking' },
    { icon: 'people-outline', text: 'Trips shared only with your crew' },
    { icon: 'trash-outline', text: 'Delete it all anytime' },
  ],
  sections: [
    {
      title: 'What we collect',
      body: [
        [
          'Account: your email address, a password (stored only as a scrambled hash by our sign-in provider), and when you accepted our terms.',
          'Profile: your name, the avatar you design, travel style and pace. Any signed-in Atlas user could look up a profile; your email is never part of it.',
          'Trips: trip details, swipes, vetoes, plans, bookings you add (which can include addresses and confirmation codes), decisions, checklists, expenses and payments.',
          'What you post: messages, Story Board notes, check-ins and photos, and the hearts you give. A photo is shared as a small preview with the date it was taken; the original stays on your phone.',
          'Needs: if you add needs such as a diet or accessibility need, they are shared with your trips under your name or, if you prefer, anonymously. Some needs can hint at health or religion, so adding them is always optional.',
          'Safety: people you block, and reports you send, including a copy of the message or post you reported.',
          'AI import count: how many imports you made each day, to enforce the daily limit.',
        ],
        'Members of a trip can see what is in that trip. Other people never see who you’ve blocked. The small team that runs Atlas can also see stored data, such as names, trips and messages, and looks at it only to run the app, fix problems and review reports.',
      ],
    },
    {
      title: 'What stays on your phone',
      body: [
        [
          'Your private daily budget and any notes on your needs. The group sees only a shared comfort level, never your amount.',
          'Receipt photos: the text is read on your phone and the photo is not uploaded.',
          'Full-size photos, saved places, display settings and which tips you’ve seen.',
        ],
        'Atlas does not use GPS or track your location. A check-in records only the place you type or choose.',
      ],
    },
    {
      title: 'Services that receive data',
      body: [
        [
          'Supabase runs our accounts and database. It stores everything under “What we collect” and, like any host, handles technical data such as your IP address and request logs.',
          'Anthropic (Claude) powers AI import, only when you use it and after you agree. We send the link you paste along with the text and cover image of its page, or the confirmation text, screenshot or PDF you choose, plus the trip’s destination and dates. Your name, email and account id are not added, but a confirmation may contain personal details. Atlas doesn’t keep what is sent. Anthropic may keep it for a limited time under its own policies: https://www.anthropic.com/legal/privacy',
          'Google also delivers our password reset emails, so it receives your email address when you ask for one.',
          'Netlify hosts our website, including the page where you choose a new password. The password goes straight to Supabase, not to Netlify.',
          'The website you import from is opened by our server, not by your phone.',
          'Photon (photon.komoot.io) receives the place names you search for, and sometimes the trip’s map position so nearby results come first.',
          'Wikipedia and Wikimedia receive place names and map positions to find sights and photos, and your phone loads those photos from them.',
          'Google receives an empty connection check (no account or trip data) that tells the app whether the internet is reachable.',
        ],
        'These services see your phone’s IP address when it contacts them directly (Supabase, Photon, Wikipedia, Wikimedia and Google). If you choose to open a map or share to Instagram, TikTok, WhatsApp, X or another app, that app receives what you share under its own policy.',
      ],
    },
    {
      title: 'How we use it',
      body: ['Only to run Atlas: signing you in, syncing trips with your crew, finding places, keeping people safe by reviewing reports, and fixing problems. We don’t use your data for advertising or to train AI models.'],
    },
    {
      title: 'How long we keep it',
      body: [
        [
          'Account and trip data: until you delete it, the trip is deleted, or you delete your account.',
          'Story Board posts and check-in places: until the trip’s Trip Burn time, if your organizer set one.',
          'AI import counts: older days are removed after about a week, the next time you import.',
          'Reports: as long as we need them to keep people safe.',
          'Our host may hold deleted data in backups for a short time.',
        ],
      ],
    },
    {
      title: 'Deleting your account',
      body: [
        'Go to Profile → Account → Delete account. It happens straight away and can’t be undone.',
        [
          'Deleted: your sign-in, profile, messages, posts, swipes, vetoes, needs, blocks, and your name and avatar on every trip.',
          'Handed on: trips you organize go to another traveler. A trip with nobody else on it is deleted.',
          'Kept: shared expenses and payments, so your crew’s totals still add up. They show “Former traveler” and hold only a random id. Plans, cards and list items you added to a trip also stay, without your name attached.',
          'Reports about you stay as a record, without the content. Reports you made stay without your name or note.',
          'Your phone: Atlas also clears your data from the phone you delete from. On any other phone you used, sign out and remove the app.',
        ],
        'Needs you shared anonymously can be found only from the phone you shared them on, because nobody else can tell they are yours. If you used more than one phone, remove your needs on each one before deleting your account.',
        'Can’t get into the app? Email us from your account’s address and we’ll delete it for you.',
      ],
    },
    {
      title: 'Security',
      body: ['Data travels over encrypted connections. Database rules let only a trip’s members read that trip, and your sign-in is kept in your phone’s secure storage. No system is perfect, so please don’t post passwords or card numbers.'],
    },
    {
      title: 'Children',
      body: ['Atlas is for people aged 13 and over. If you think a younger child has made an account, email us and we’ll delete it.'],
    },
    {
      title: 'Your choices and contact',
      body: [
        `You can edit your profile and trips in the app. To ask for a copy of your data, a correction or a deletion, or to ask anything else, email ${CONTACT_EMAIL}.`,
        'If this policy changes, we’ll update the date at the top, and tell you in the app if the change is important.',
      ],
    },
  ],
};

export const TERMS: LegalDoc = {
  title: 'Terms of Use',
  updated: 'December 23, 2026',
  intro: 'By creating an Atlas account you agree to these terms and to our Privacy Policy. They’re short, so please read them.',
  glance: [
    { icon: 'person-outline', text: '13 and over' },
    { icon: 'heart-outline', text: 'Be decent to each other' },
    { icon: 'flag-outline', text: 'Report what isn’t' },
  ],
  sections: [
    { title: 'Who can use Atlas', body: ['You must be at least 13. If you’re under 18, check with a parent or guardian first. Keep your password to yourself; you’re responsible for what happens on your account.'] },
    {
      title: 'Be decent',
      body: [
        'We have zero tolerance for objectionable content and abusive people. Don’t post or share:',
        ['harassment, bullying, threats or hate speech', 'sexual content, or anything that sexualizes a minor', 'graphic violence, or encouraging anyone to hurt themselves or others', 'spam, scams, or pretending to be someone else', 'other people’s private information, or anything illegal'],
      ],
    },
    {
      title: 'Reporting and blocking',
      body: [
        'Press and hold any message or Story Board post to report it or block its author. Blocking hides everything they post from you, straight away, and they aren’t told.',
        'We review reports within 24 hours. We remove content that breaks these rules and close the accounts of people who post it.',
        'Atlas also stops some offensive words before they’re posted, but no filter catches everything. Please report what it misses.',
      ],
    },
    { title: 'Your content', body: ['What you post stays yours. You let us store it and show it to the members of the trip you post it in, only so that Atlas works.'] },
    { title: 'Plans, money and AI', body: ['Atlas helps you plan. It doesn’t sell travel or move money: “paid” marks are notes between friends. Prices, places, travel times and anything read by AI can be wrong, so check bookings, opening hours and allergies yourself.'] },
    { title: 'Ending your account', body: ['You can delete your account at any time in Profile. We may suspend or close accounts that break these terms.'] },
    { title: 'No guarantees', body: ['Atlas is provided “as is”. As far as the law allows, we aren’t liable for losses that come from using it. Nothing here takes away rights you have by law.'] },
    { title: 'Changes and contact', body: [`If we change these terms in an important way, we’ll tell you in the app. Questions: ${CONTACT_EMAIL}.`] },
  ],
};

export function toMarkdown(doc: LegalDoc): string {
  const block = (b: string | string[]) => (Array.isArray(b) ? b.map((x) => `- ${x}`).join('\n') : b);
  return [`# Atlas ${doc.title}`, `Last updated: ${doc.updated}`, doc.intro, ...doc.sections.flatMap((s) => [`## ${s.title}`, ...s.body.map(block)])].join('\n\n') + '\n';
}
