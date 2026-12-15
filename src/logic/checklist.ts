import type { ChecklistItem, DestinationKey } from '@/models';

/** Shared packing list + to-dos: progress, grouping and starter templates. */

export function progress(items: ChecklistItem[]): { done: number; total: number; ratio: number } {
  const total = items.length;
  const done = items.filter((i) => i.done).length;
  return { done, total, ratio: total === 0 ? 0 : done / total };
}

export function forAssignee(items: ChecklistItem[], uid: string | null): ChecklistItem[] {
  return uid == null ? items.filter((i) => !i.assigneeUid) : items.filter((i) => i.assigneeUid === uid);
}

/** Open items first (oldest first), then finished ones. */
export function sortChecklist(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt);
}

const BASE = ['Passports / ID', 'Phone chargers + power bank', 'Travel insurance details', 'First-aid kit', 'Reusable water bottles'];
const BEACH = ['Sunscreen (reef-safe)', 'Swimsuits', 'Beach towels'];
const CITY = ['Comfortable walking shoes', 'Transit cards / passes', 'Day backpack'];
const OUTDOOR = ['Warm layers for sunrise', 'Hiking shoes', 'Headlamp'];
const LONG = ['Laundry bag', 'Travel-size detergent'];
const TODOS = ['Book airport transfer', 'Share flight numbers in the feed', 'Download offline maps'];

export function starterTemplate(lengthDays: number, destination: DestinationKey): { text: string; category: 'packing' | 'todo' }[] {
  const packing = [...BASE];
  if (destination === 'maldives' || destination === 'amalfi') packing.push(...BEACH);
  if (destination === 'cappadocia') packing.push(...OUTDOOR);
  if (destination === 'rome' || destination === 'kyoto' || destination === 'other') packing.push(...CITY);
  if (lengthDays >= 6) packing.push(...LONG);
  return [...packing.map((text) => ({ text, category: 'packing' as const })), ...TODOS.map((text) => ({ text, category: 'todo' as const }))];
}
