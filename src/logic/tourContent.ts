import type { TipSet, TipStep } from '@/logic/tour';

/**
 * Every tip set the guided tour can run, with its copy. The intro plays once after sign-up; each
 * other set plays the first time its screen opens. `covers` names the Help & features areas a set
 * explains, so the content test can prove every area is taught somewhere.
 *
 * Copy rules: second person, plain words, titles ≤ 60 characters, bodies ≤ 160.
 */

const tip = (target: string | undefined, title: string, body: string, demo: TipStep['demo']): TipStep => ({ target, title, body, demo });

export const TIP_SETS: TipSet[] = [
  // ── Intro (after sign-up) ──────────────────────────────────────────────
  {
    id: 'intro',
    covers: ['Guided tour', 'Collaboration', 'Trip management', 'Planning through completion'],
    steps: [
      tip(undefined, 'Welcome to Atlas', 'Plan trips with your crew in one place: ideas, plans, money and memories. Here’s a 30-second look around.', 'crew'),
      tip('trips.newTrip', 'Start a trip', 'Tap here to pick a place and dates. Then invite your crew to plan it with you.', 'destination'),
      tip('trips.join', 'Join a friend’s trip', 'Got an invite code? Type it here and you’re in the trip with everyone else.', 'joinCode'),
      tip('trips.menu', 'Everything in one place', 'New trip, join with a code, your profile and help are all in this menu.', 'stages'),
      tip('tabs.bar', 'Everything in five tabs', 'Trips, Plan, Budget, Feed and your profile. The tabs follow the trip you have open.', 'tabs'),
      tip('tabs.profile', 'Replay this anytime', 'Open your profile, then Help & features, to watch this tour again or turn tips back on.', 'replay'),
    ],
  },

  // ── Trips ──────────────────────────────────────────────────────────────
  {
    id: 'trips',
    covers: ['Trip management'],
    steps: [
      tip('trips.stories', 'Your crew’s stories', 'Photos, check-ins and notes from this week. Tap one to watch, love it or reply.', 'memory'),
      tip('trips.ask', 'One bar for anything', 'Type a trip or a place, or paste a TikTok or Instagram link. You choose what happens next.', 'destination'),
      tip('trips.filters', 'Sort your trips', 'See what’s coming up, what’s happening now and what’s done.', 'stages'),
      tip('trips.card', 'Open a trip', 'Tap a trip to see its plan. Share it, chat about it or love it from here too.', 'crew'),
    ],
  },
  {
    id: 'createTrip',
    covers: ['Anywhere on Earth', 'Scheduling'],
    steps: [
      tip('createTrip.destination', 'Go anywhere', 'Search any city, island, country or national park. Photos help your crew picture it.', 'destination'),
      tip('createTrip.popular', 'Need an idea?', 'Tap a popular place to start. Next you’ll pick dates, and the trip gets a deck of famous spots nearby.', 'swipe'),
    ],
  },
  {
    id: 'joinTrip',
    covers: ['Collaboration'],
    steps: [
      tip('joinTrip.code', 'Type the code', 'Your friend’s invite code has 6 characters. Capitals and the dash don’t matter.', 'joinCode'),
      tip('joinTrip.submit', 'You’re in', 'Tap Join trip and you’ll land on the trip with the rest of the crew.', 'crew'),
    ],
  },
  {
    id: 'tripOverview',
    covers: ['Trip management', 'Planning through completion', 'Important information', 'Collaboration'],
    steps: [
      tip('tripOverview.stage', 'Where the trip is at', 'Every trip moves from Dream to Plan to Go to Remember. This card shows what to do next.', 'stages'),
      tip('tripOverview.decisions', 'Open decisions', 'Votes with a deadline. Answer before time runs out so plans don’t stall.', 'decision'),
      tip('tripOverview.invite', 'Bring your crew', 'Copy or share the invite code, or send it straight to WhatsApp or X.', 'invite'),
      tip('tripOverview.settings', 'Trip settings', 'See who’s on the trip. Organizers edit details, set Trip Burn and move the trip along here.', 'roles'),
    ],
  },
  {
    id: 'tripSettings',
    covers: ['Collaboration'],
    steps: [
      tip('tripSettings.travelers', 'Who’s on the trip', 'Everyone on the trip, with the organizer marked. Organizers can remove a traveler here.', 'roles'),
      tip('tripSettings.burn', 'Trip Burn', 'Organizers choose when location and personal data delete themselves after the trip.', 'privateCap'),
      tip('tripSettings.lifecycle', 'Move the trip along', 'Organizers can jump to Plan, end the trip early or reopen the swipe deck.', 'stages'),
    ],
  },

  // ── Planning ───────────────────────────────────────────────────────────
  {
    id: 'deck',
    covers: ['Collaboration', 'Planning (AI)'],
    steps: [tip('deck.card', 'Swipe on ideas', 'Right for yes, left for no, up for a must-do. Swipes are private, and you get two vetoes.', 'swipe')],
  },
  {
    id: 'groupDeck',
    covers: ['Collaboration', 'AI import'],
    steps: [
      tip('groupDeck.paste', 'Add your own ideas', 'Paste a TikTok, Instagram or any link — Atlas finds the place and makes it a card for the crew to swipe.', 'groupDeck'),
      tip('groupDeck.agree', 'Where the crew agrees', 'Only group totals show, so you see what everyone likes without anyone being singled out.', 'groupDeck'),
    ],
  },
  {
    id: 'copilot',
    covers: ['Planning (AI)'],
    steps: [
      tip('copilot.prompt', 'Describe the trip', 'Say what you want in plain words, like “4 days, food and beaches”.', 'copilot'),
      tip('copilot.quiz', 'Or take the quiz', 'A 60-second quiz works too. Atlas AI drafts every day for you, privately on your phone.', 'copilot'),
    ],
  },
  {
    id: 'plan',
    covers: ['Scheduling', 'Organization'],
    steps: [
      tip('plan.days', 'Day by day', 'Tap a day to see its plan. Your whole trip, in order.', 'itinerary'),
      tip('plan.item', 'Each plan item', 'Time, place, price and whether it’s booked, all on one card.', 'itinerary'),
      tip('plan.add', 'Add to the plan', 'Add a meal, an activity or a ride. Clashes are flagged right away.', 'clash'),
    ],
  },
  {
    id: 'itemEditor',
    covers: ['Scheduling'],
    steps: [tip('itemEditor.time', 'No double-booking', 'If a time overlaps another plan, you’ll see it while you type and can fix it.', 'clash')],
  },
  {
    id: 'decision',
    covers: ['Communication', 'Collaboration'],
    steps: [
      tip('decision.deadline', 'Every vote has a deadline', 'The pill shows how long is left. Answer before it closes.', 'decision'),
      tip('decision.silence', 'Silence counts', 'Anyone who doesn’t vote in time is counted as opting out, so plans keep moving.', 'decision'),
    ],
  },

  // ── Money ──────────────────────────────────────────────────────────────
  {
    id: 'budget',
    covers: ['Budgeting'],
    steps: [
      tip('budget.summary', 'Three cards, one trip', 'Your share, the crew’s total and what you paid. Swipe to switch, tap to turn a card over.', 'budget'),
      tip('budget.cap', 'A private limit', 'Set a limit only you can see and watch it count down. The crew sees just a comfort zone.', 'privateCap'),
      tip('budget.add', 'Add or scan', 'Tap + to log an expense. To join a friend’s split, use Scan bill under the cards.', 'scanBill'),
      tip('budget.settle', 'Settle up', 'When the trip’s done, pay back in the fewest payments.', 'settleUp'),
    ],
  },
  {
    id: 'addExpense',
    covers: ['Budgeting'],
    steps: [
      tip('addExpense.scan', 'Snap the receipt', 'Take a photo of the receipt and the exact total fills in. Check it, then save.', 'receiptPhoto'),
      tip('addExpense.split', 'Split it fairly', 'Split equally, by percent or by item. Pick who it’s for and the shares add up to the cent.', 'expenseSplit')],
  },
  {
    id: 'scanReceipt',
    covers: ['Budgeting'],
    steps: [tip('scanReceipt.camera', 'Scan a bill’s QR', 'Point at the QR code on a friend’s bill to join that split. No typing needed.', 'scanBill')],
  },
  {
    id: 'budgetCap',
    covers: ['Budgeting'],
    steps: [tip('budgetCap.amount', 'Only you see this', 'Your cap stays private. The crew only sees a comfort zone, like $$.', 'privateCap')],
  },
  {
    id: 'settleUp',
    covers: ['Budgeting'],
    steps: [tip('settleUp.list', 'Fewest payments', 'Balances are boiled down to the fewest payments. Tap Mark as paid when money changes hands.', 'settleUp')],
  },

  // ── Feed and booking ──────────────────────────────────────────────────
  {
    id: 'feed',
    covers: ['Communication', 'Important information', 'Organization', 'Safety'],
    steps: [
      tip('feed.messages', 'Talk it through', 'Your trip’s chat. Everyone in the crew sees it. Press and hold a message to report it or block someone.', 'feed'),
      tip('feed.composer', 'Post an update', 'Write to the whole crew. Organizers can pin a message as the trip’s announcement.', 'feed'),
      tip('feed.pinned', 'Pinned news', 'The one announcement that matters stays pinned at the top.', 'feed'),
      tip('feed.checklist', 'The checklist', 'Packing and to-dos, ticked off together. The ring shows how ready the crew is.', 'checklist'),
    ],
  },
  {
    id: 'checklist',
    covers: ['Organization', 'Important information'],
    steps: [tip('checklist.items', 'Tick it off', 'Packing and to-dos in one shared list. Claim an item so everyone knows who’s on it.', 'checklist')],
  },
  {
    id: 'book',
    covers: ['Travel booking', 'Anywhere on Earth'],
    steps: [
      tip('book.tabs', 'Flights, stays and more', 'Explore ideas, search flights one step at a time, and browse stays, all in one place.', 'booking'),
      tip('book.stays', 'Stays on a map', 'Browse stays as a list, or switch to a map of prices to pick by area.', 'booking'),
      tip('book.saved', 'Save for later', 'Tap the heart on a flight or stay to save it. Your saves wait here.', 'booking'),
    ],
  },
  {
    id: 'flightResults',
    covers: ['Travel booking'],
    steps: [
      tip('flightResults.days', 'Pick the day', 'Slide along the strip to see flights on other days of the trip.', 'itinerary'),
      tip('flightResults.list', 'Compare and choose', 'Times and prices side by side. Tap a flight for its fares, then choose it to add it to your plan.', 'flights'),
    ],
  },

  // ── Memories ──────────────────────────────────────────────────────────
  {
    id: 'storyBoard',
    covers: ['Social media'],
    steps: [
      tip('storyBoard.add', 'Add a memory', 'Post a photo, a check-in or a note. Everyone’s memories build the story.', 'memory'),
      tip('storyBoard.board', 'The trip’s story', 'Memories from the whole crew, sorted by day and place.', 'memory'),
    ],
  },
  {
    id: 'recap',
    covers: ['Social media', 'Planning through completion'],
    steps: [
      tip('recap.card', 'Your trip, wrapped up', 'One card with the highlights, the places and the crew.', 'recapShare'),
      tip('recap.share', 'Share it', 'Send it to Instagram, TikTok, WhatsApp or X.', 'recapShare'),
    ],
  },

  // ── Profile ───────────────────────────────────────────────────────────
  {
    id: 'profile',
    covers: ['Accessibility'],
    steps: [
      tip('profile.display', 'Make it easier to use', 'Easy mode turns on bigger text, bigger buttons, stronger contrast and calmer motion in one tap.', 'easyMode'),
      tip('profile.needs', 'Your needs', 'Tell your crew what matters to you, like food or access needs. Private unless you share it.', 'needs'),
      tip('profile.help', 'Help & features', 'Replay the tour or turn tips back on here.', 'replay'),
    ],
  },
  {
    id: 'needs',
    covers: ['Accessibility'],
    steps: [
      tip('needs.list', 'What you need', 'Food, access and comfort needs help the crew plan for everyone.', 'needs'),
      tip('needs.privacy', 'You choose who sees them', 'Needs are private by default. The crew only sees counts unless you share your name.', 'privateCap'),
    ],
  },
  {
    id: 'editVibes',
    covers: ['Collaboration'],
    steps: [
      tip('editVibes.list', 'Your travel style', 'Pick the vibes you love. They shape the ideas you see.', 'needs'),
      tip('editVibes.save', 'Better ideas first', 'Save your vibes and the swipe deck shows ideas that suit you first.', 'crew'),
    ],
  },
];

export function tipSet(id: string): TipSet | undefined {
  return TIP_SETS.find((s) => s.id === id);
}
