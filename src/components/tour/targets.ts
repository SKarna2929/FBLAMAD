import type { Rect } from '@/logic/tour';

/**
 * The elements the guided tour can point at. Each `<TourTarget id>` registers how to measure itself
 * (and, inside a scroll view, how to bring itself into view). When two mounted screens register the
 * same id, the most recent one wins: that's the screen on top.
 */
interface Entry {
  measure: () => Promise<Rect | null>;
  scrollIntoView?: () => void;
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

export function scrollTargetIntoView(id: string): void {
  current(id)?.scrollIntoView?.();
}
