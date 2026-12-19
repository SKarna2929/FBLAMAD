/**
 * The on-phone database file. Online, each account gets its own file, so two people sharing a
 * phone never see each other's cached trips. Demo mode shares one file on purpose: it plays the
 * role of "the cloud" so demo travelers on one phone can join each other's trips.
 */
export function cacheNameFor(mode: 'demo' | 'cloud', uid: string): string {
  return mode === 'cloud' ? `twg-cache-${uid.replace(/[^A-Za-z0-9_-]/g, '_')}.db` : 'twg-demo.db';
}
