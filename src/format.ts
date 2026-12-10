import type { Expense, Status, Trip } from "./types";

export function isoOffset(days: number): string {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + days);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function parseDay(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

export function tripStatus(trip: Pick<Trip, "start" | "end">): Status {
  const today = parseDay(isoOffset(0)).getTime();
  if (today < parseDay(trip.start).getTime()) return "Upcoming";
  if (today > parseDay(trip.end).getTime()) return "Past";
  return "Ongoing";
}

export function formatRange(start: string, end: string): string {
  const left = parseDay(start);
  const right = parseDay(end);
  const sameMonth = left.getMonth() === right.getMonth();
  const startLabel = left.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const endLabel = right.toLocaleDateString("en-US", sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" });
  return `${startLabel} – ${endLabel}`;
}

export function tripLength(trip: Pick<Trip, "start" | "end">): number {
  const ms = parseDay(trip.end).getTime() - parseDay(trip.start).getTime();
  return Math.round(ms / 86400000) + 1;
}

export function dayNumber(trip: Pick<Trip, "start" | "end">): { n: number; total: number } {
  const total = tripLength(trip);
  const raw = Math.round((parseDay(isoOffset(0)).getTime() - parseDay(trip.start).getTime()) / 86400000) + 1;
  return { n: Math.min(total, Math.max(1, raw)), total };
}

export function money(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function weekday(iso: string): string {
  return parseDay(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }).toUpperCase();
}

function portion(cents: number, participantIds: string[], memberId: string): number {
  const count = participantIds.length;
  if (count === 0 || !participantIds.includes(memberId)) return 0;
  const base = Math.floor(cents / count);
  const extra = cents - base * count;
  const index = participantIds.indexOf(memberId);
  return base + (index < extra ? 1 : 0);
}

export function yourShare(expenses: Expense[], userId: string): number {
  return expenses.reduce((sum, expense) => sum + portion(expense.cents, expense.participantIds, userId), 0);
}

export function balances(expenses: Expense[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const expense of expenses) {
    for (const memberId of expense.participantIds) {
      totals[memberId] = (totals[memberId] ?? 0) - portion(expense.cents, expense.participantIds, memberId);
    }
    totals[expense.payerId] = (totals[expense.payerId] ?? 0) + expense.cents;
  }
  return totals;
}

export function settlementLines(expenses: Expense[], names: Record<string, string>): string[] {
  const nets = Object.entries(balances(expenses))
    .filter(([, cents]) => cents !== 0)
    .map(([id, cents]) => ({ id, cents }));
  const debtors = nets.filter((row) => row.cents < 0).map((row) => ({ id: row.id, left: -row.cents }));
  const creditors = nets.filter((row) => row.cents > 0).map((row) => ({ id: row.id, left: row.cents }));
  debtors.sort((a, b) => b.left - a.left);
  creditors.sort((a, b) => b.left - a.left);
  const lines: string[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;
  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const pay = Math.min(debtors[debtorIndex].left, creditors[creditorIndex].left);
    if (pay > 0) {
      const from = names[debtors[debtorIndex].id] ?? "Someone";
      const to = names[creditors[creditorIndex].id] ?? "someone";
      lines.push(`${from} pays ${to} ${money(pay)}`);
    }
    debtors[debtorIndex].left -= pay;
    creditors[creditorIndex].left -= pay;
    if (debtors[debtorIndex].left === 0) debtorIndex += 1;
    if (creditors[creditorIndex].left === 0) creditorIndex += 1;
  }
  return lines;
}
