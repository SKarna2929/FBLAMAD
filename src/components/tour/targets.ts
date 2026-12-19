import type { Rect } from '@/logic/tour';

/**
 * The elements the guided tour can point at. Each `<TourTarget id>` registers how to measure itself
 * (and, inside a scroll view, how to bring itself into view). When two mounted screens register the
 * same id, the most recent one wins: that's the screen on top.
 */
interface Entry {
  measure: () => Promise<Rect | null>;
  /** Resolves true if it had to scroll. */
  scrollIntoView?: () => Promise<boolean>;
}

const registry = new Map<string, Entry[]>();

export function registerTarget(id: string, entry: Entry): () => void {
  const list = registry.get(id) ?? [];
  list.push(entry);
  registry.set(id, list);
  return () => {
    const now = registry.get(id);
    if (!now) return;
    const i = now.lastIndexOf(entry);
    if (i >= 0) now.splice(i, 1);
    if (now.length === 0) registry.delete(id);
  };
}

const current = (id: string): Entry | undefined => {
  const list = registry.get(id);
  return list ? list[list.length - 1] : undefined;
};

export function hasTarget(id: string): boolean {
  return !!current(id);
}

export async function measureTarget(id: string): Promise<Rect | null> {
  const e = current(id);
  if (!e) return null;
  try {
    return await e.measure();
  } catch {
    return null;
  }
}

/** Brings an element on screen if it's scrolled out of view; resolves true if anything moved. */
export async function scrollTargetIntoView(id: string): Promise<boolean> {
  try {
    return (await current(id)?.scrollIntoView?.()) ?? false;
  } catch {
    return false;
  }
}
