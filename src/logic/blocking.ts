/** Drops everything written by people I've blocked. Returns the same array when nobody is blocked. */
export function withoutBlocked<T extends { authorUid: string }>(items: T[], blocked: { id: string }[]): T[] {
  if (blocked.length === 0) return items;
  const hidden = new Set(blocked.map((b) => b.id));
  return items.filter((i) => !hidden.has(i.authorUid));
}
