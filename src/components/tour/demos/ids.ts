/** Every looping mini-demo the tour can play. Plain data, so tests can read it without rendering. */
export const DEMO_IDS = [
  'crew', 'destination', 'joinCode', 'stages', 'tabs', 'replay',
  'swipe', 'groupDeck', 'copilot', 'itinerary', 'clash', 'decision',
  'budget', 'privateCap', 'expenseSplit', 'scanBill', 'receiptPhoto', 'settleUp',
  'feed', 'checklist', 'booking', 'flights', 'memory', 'recapShare',
  'roles', 'invite', 'easyMode', 'needs',
] as const;

export type DemoId = (typeof DEMO_IDS)[number];
