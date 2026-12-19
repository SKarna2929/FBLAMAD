import { SAMPLE_CODES, SAMPLE_TRIP_IDS } from './seed';

/**
 * Sample trips are exploration data with made-up travelers, so online they stay on this phone:
 * the server would rightly refuse writes "by" those travelers, and their fixed ids would clash
 * between accounts. Sync neither uploads these paths nor removes them during catch-up.
 */
const TRIP_IDS = new Set<string>(Object.values(SAMPLE_TRIP_IDS));
const CODES = new Set<string>(Object.values(SAMPLE_CODES));

export function isSamplePath(path: string): boolean {
  const [root, id] = path.split('/');
  if (root === 'trips') return TRIP_IDS.has(id);
  if (root === 'invites') return CODES.has(id);
  return false;
}
