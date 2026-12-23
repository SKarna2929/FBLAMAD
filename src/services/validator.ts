/**
 * Pure-TS input validation used by every form.
 *
 *   SYNTACTIC rules live here (required, email format, max length, money regex, dates).
 *   SEMANTIC  rules (date-range order, split sums, membership) also live here but take
 *             richer inputs so they can be reused by the Trip / Expense models.
 *
 * Every function returns `null` when valid, or a short screen-reader-friendly message.
 */

import type { ExpenseLine, ItineraryItem, Member, Trip, TripBurnPolicy } from '@/models';
import { MAX_DAILY_CAP_CENTS } from '@/logic/comfortZone';
import { addDays, diffDays, formatDay, isClockTime, isIsoDay, timeToMin } from '@/logic/dates';
import { isObjectionable, OBJECTIONABLE } from '@/logic/contentFilter';
import { isValidInviteCode, normalizeInviteCode } from '@/logic/inviteCode';
import { parseSocialUrl } from '@/logic/linkIntake';
import { checkPlacement, ScheduledItem } from '@/logic/schedule';
import { isOutsideTrip } from '@/logic/storyBoard';
import { validateBurnPolicy } from '@/logic/tripBurn';

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const MONEY_RE = /^\d+(\.\d{1,2})?$/;
const UNSAFE_RE = /[<>\u0000-\u001F\u007F\u200B-\u200D\uFEFF]/g;
/** Names may use any script, spaces, apostrophes, hyphens and periods — but no digits or symbols. */
const NAME_FORBIDDEN_RE = /[0-9_@#$%^&*()+=[\]{};:"\\|,<>/?~`!]/;
const COMMON_PASSWORDS = ['password', '12345678', 'qwerty', 'letmein', 'iloveyou', 'abc12345', 'travel123'];

export const MAX_SHORT_TEXT = 60;
export const MAX_LONG_TEXT = 500;
export const NAME_MIN = 2;
export const NAME_MAX = 24;
export const MAX_TRIP_DAYS = 30;
export const MAX_MESSAGE = 500;
export const MAX_THUMB_BYTES = 100 * 1024;
export const MAX_VETOES = 2;

export interface PasswordStrength {
  /** 0 = too weak to submit … 4 = excellent */
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Too weak' | 'Weak' | 'Okay' | 'Strong' | 'Excellent';
}

export const Validator = {
  /** Removes invisible/control characters and trims whitespace. */
  sanitize(input: string): string {
    return input.replace(UNSAFE_RE, '').trim();
  },

  required(v: string | null | undefined, field = 'This field'): string | null {
    if (v == null || v.trim().length === 0) return `${field} is required.`;
    return null;
  },

  maxLen(v: string | null | undefined, max: number, field = 'This field'): string | null {
    if (v != null && v.length > max) return `${field} must be ${max} characters or fewer.`;
    return null;
  },

  /** Words nobody should have to read (basic filter, see logic/contentFilter). */
  clean(v: string | null | undefined): string | null {
    return isObjectionable(v) ? OBJECTIONABLE : null;
  },

  email(v: string | null | undefined): string | null {
    const req = Validator.required(v, 'Email');
    if (req) return req;
    if (!EMAIL_RE.test((v as string).trim())) return 'Enter a valid email address.';
    return null;
  },

  /** 8+ chars, at least one letter and one digit. Stricter than the server’s own minimum. */
  password(v: string | null | undefined): string | null {
    const req = Validator.required(v, 'Password');
    if (req) return req;
    const s = v as string;
    if (s.length < 8) return 'Password must be at least 8 characters.';
    if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) {
      return 'Password must include a letter and a number.';
    }
    return null;
  },

  /** Strength meter shown under the password field. Score ≥ 1 is required to submit. */
  passwordStrength(v: string | null | undefined): PasswordStrength {
    const s = v ?? '';
    if (Validator.password(s)) return { score: 0, label: 'Too weak' };
    const lower = s.toLowerCase();
    if (COMMON_PASSWORDS.some((p) => lower.includes(p)) || /^(.)\1+$/.test(s)) {
      return { score: 1, label: 'Weak' };
    }
    let score = 1;
    if (s.length >= 12) score++;
    if (/[a-z]/.test(s) && /[A-Z]/.test(s)) score++;
    if (/[^A-Za-z0-9]/.test(s)) score++;
    const labels = ['Too weak', 'Weak', 'Okay', 'Strong', 'Excellent'] as const;
    const clamped = Math.min(score, 4) as PasswordStrength['score'];
    return { score: clamped, label: labels[clamped] };
  },

  /** 2–24 characters, letters in any language; no digits or symbols. */
  displayName(v: string | null | undefined): string | null {
    const req = Validator.required(v, 'Name');
    if (req) return req;
    const s = Validator.sanitize(v as string);
    if (s.length < NAME_MIN) return `Name must be at least ${NAME_MIN} characters.`;
    if (s.length > NAME_MAX) return `Name must be ${NAME_MAX} characters or fewer.`;
    if (NAME_FORBIDDEN_RE.test(s)) return 'Use letters, spaces, apostrophes or hyphens only.';
    if (!/[^\s.'-]/.test(s)) return 'Name needs at least one letter.';
    return Validator.clean(s);
  },

  /** Semantic rule: 1–3 unique vibes, all from the known catalog. */
  vibes(selected: readonly string[], known: readonly string[], max = 3): string | null {
    if (selected.length === 0) return 'Pick at least one travel vibe.';
    if (selected.length > max) return `Pick up to ${max} vibes.`;
    if (new Set(selected).size !== selected.length) return 'Each vibe can only be picked once.';
    if (selected.some((v) => !known.includes(v))) return 'That vibe isn’t available.';
    return null;
  },

  shortText(v: string | null | undefined, field = 'Title'): string | null {
    return (
      Validator.required(v, field) ??
      Validator.maxLen(v, MAX_SHORT_TEXT, field) ??
      Validator.clean(v)
    );
  },

  longText(v: string | null | undefined, field = 'Description'): string | null {
    if (!v || v.length === 0) return null; // optional
    return Validator.maxLen(v, MAX_LONG_TEXT, field) ?? Validator.clean(v);
  },

  /** User-entered money. Checks format AND that the amount is > 0. */
  moneyString(v: string | null | undefined): string | null {
    const req = Validator.required(v, 'Amount');
    if (req) return req;
    const s = (v as string).trim();
    if (!MONEY_RE.test(s)) return 'Enter a number with up to 2 decimals (e.g. 12.50).';
    if (Validator.toCents(s) <= 0) return 'Amount must be greater than 0.';
    return null;
  },

  /** Converts a validated money string to integer cents without float drift. */
  toCents(validated: string): number {
    const s = validated.trim();
    const dot = s.indexOf('.');
    if (dot < 0) return parseInt(s, 10) * 100;
    const whole = s.slice(0, dot);
    let frac = s.slice(dot + 1);
    if (frac.length === 1) frac += '0';
    return parseInt(whole, 10) * 100 + parseInt(frac, 10);
  },

  /** Semantic rule: end date on or after start date. Dates are ISO (YYYY-MM-DD). */
  dateRange(startIso: string | null | undefined, endIso: string | null | undefined): string | null {
    if (!startIso) return 'Start date is required.';
    if (!endIso) return 'End date is required.';
    if (endIso < startIso) return 'End date must be the same day or after the start date.';
    return null;
  },

  /* ─────────────── Semantic rules (product spec §4.5) ─────────────── */

  tripName(v: string | null | undefined): string | null {
    const req = Validator.required(v, 'Trip name');
    if (req) return req;
    const s = Validator.sanitize(v as string);
    if (s.length < 2) return 'Trip name must be at least 2 characters.';
    return Validator.maxLen(s, 40, 'Trip name') ?? Validator.clean(s);
  },

  destination(v: string | null | undefined): string | null {
    return Validator.required(v, 'Destination') ?? Validator.maxLen(Validator.sanitize(v ?? ''), MAX_SHORT_TEXT, 'Destination');
  },

  /** Valid ISO days, end ≥ start, at most 30 days long, and (for new trips) not already over. */
  tripDates(startIso: string, endIso: string, todayIso: string, isNew = true): string | null {
    if (!isIsoDay(startIso) || !isIsoDay(endIso)) return 'Pick a start and end date.';
    const order = Validator.dateRange(startIso, endIso);
    if (order) return order;
    if (diffDays(startIso, endIso) + 1 > MAX_TRIP_DAYS) return `Trips can be at most ${MAX_TRIP_DAYS} days long.`;
    if (isNew && endIso < todayIso) return 'This trip would already be over. Pick dates from today on.';
    if (diffDays(todayIso, startIso) > 730) return 'Pick a start date within the next two years.';
    return null;
  },

  inviteCode(v: string | null | undefined): string | null {
    const code = normalizeInviteCode(v ?? '');
    if (code.length === 0) return 'Enter the 6-character invite code.';
    if (!isValidInviteCode(code)) return 'Codes are 6 letters or numbers (no 0, O, 1 or I).';
    return null;
  },

  clockTime(v: string | null | undefined): string | null {
    return isClockTime(v) ? null : 'Pick a time.';
  },

  durationMin(min: number): string | null {
    if (!Number.isInteger(min) || min < 5) return 'Duration must be at least 5 minutes.';
    if (min > 12 * 60) return 'Duration can be at most 12 hours.';
    return null;
  },

  /** Flights may leave the day before the trip and come home the day after it. */
  flightDay(day: string | null | undefined, trip: Pick<Trip, 'startDate' | 'endDate'>): string | null {
    if (!day || !isIsoDay(day)) return 'Pick a day.';
    const first = addDays(trip.startDate, -1);
    const last = addDays(trip.endDate, 1);
    if (day < first || day > last) return `Pick a day between ${formatDay(first)} and ${formatDay(last)}.`;
    return null;
  },

  flightDuration(min: number): string | null {
    if (!Number.isInteger(min) || min < 20) return 'A flight takes at least 20 minutes.';
    if (min > 36 * 60) return 'A flight can take at most 36 hours.';
    return null;
  },

  itemWithinTrip(day: string | null | undefined, trip: Pick<Trip, 'startDate' | 'endDate'>): string | null {
    if (!day || !isIsoDay(day)) return 'Pick a day.';
    if (day < trip.startDate || day > trip.endDate) {
      return `Pick a day between ${formatDay(trip.startDate)} and ${formatDay(trip.endDate)}.`;
    }
    return null;
  },

  /** No overlaps and enough travel time on either side (see logic/schedule). */
  itemPlacement(candidate: ScheduledItem, others: ItineraryItem[]): string | null {
    return checkPlacement(candidate, others);
  },

  lodgingRange(
    checkIn: string | null | undefined,
    checkOut: string | null | undefined,
    trip: Pick<Trip, 'startDate' | 'endDate'>,
  ): string | null {
    if (!checkIn || !checkOut || !isIsoDay(checkIn) || !isIsoDay(checkOut)) return 'Pick check-in and check-out days.';
    if (checkOut <= checkIn) return 'Check-out must be after check-in.';
    if (checkIn < addDays(trip.startDate, -1) || checkOut > addDays(trip.endDate, 1)) {
      return 'Check-in and check-out must be inside the trip (one day of slack each side).';
    }
    return null;
  },

  splitSums(splitCents: Record<string, number>, amountCents: number): string | null {
    const values = Object.values(splitCents);
    if (values.some((c) => !Number.isInteger(c) || c < 0)) return 'Each share must be a whole number of cents, 0 or more.';
    const sum = values.reduce((s, c) => s + c, 0);
    if (sum !== amountCents) return `Shares add up to ${dollars(sum)}, bill is ${dollars(amountCents)}.`;
    return null;
  },

  percentSums(percents: Record<string, number>): string | null {
    const values = Object.values(percents);
    if (values.some((p) => !Number.isInteger(p) || p < 0 || p > 100)) return 'Use whole percentages from 0 to 100.';
    const sum = values.reduce((s, p) => s + p, 0);
    if (sum !== 100) return `Percentages add up to ${sum}%, need 100%.`;
    return null;
  },

  itemizedLines(lines: ExpenseLine[], amountCents: number): string | null {
    if (lines.length === 0) return 'Add at least one line.';
    for (const l of lines) {
      if (!l.label.trim()) return 'Every line needs a name.';
      if (!Number.isInteger(l.cents) || l.cents <= 0) return `“${l.label}” needs an amount above 0.`;
      if (l.uids.length === 0) return `Pick who shared “${l.label}”.`;
    }
    const sum = lines.reduce((s, l) => s + l.cents, 0);
    if (sum > amountCents) return `Lines add up to ${dollars(sum)}, more than the ${dollars(amountCents)} bill.`;
    return null;
  },

  splitMembersAreTripMembers(uids: string[], members: Pick<Member, 'uid' | 'displayName' | 'status'>[]): string | null {
    for (const u of uids) {
      const m = members.find((x) => x.uid === u);
      if (!m) return 'Someone in this split is not on the trip.';
      if (m.status === 'left') return `${m.displayName} is no longer on this trip.`;
    }
    return null;
  },

  deadlineInFuture(deadlineAt: number, now: number): string | null {
    return deadlineAt <= now ? 'The deadline must be in the future.' : null;
  },

  warningFitsWindow(warningMs: number, deadlineAt: number, now: number): string | null {
    if (warningMs <= 0) return 'Warning time must be more than 0.';
    return warningMs > deadlineAt - now ? 'Warning time is longer than the whole window.' : null;
  },

  /** `itemStartMs` is the item's local start instant. */
  deadlineBeforeStart(deadlineAt: number, itemStartMs: number | null): string | null {
    if (itemStartMs == null) return null;
    return deadlineAt >= itemStartMs ? 'Deadline must be before the activity starts.' : null;
  },

  vetoLimit(vetoesUsed: number): string | null {
    return vetoesUsed >= MAX_VETOES ? 'You have used both vetoes. Remove one first.' : null;
  },

  budgetCap(cents: number): string | null {
    if (!Number.isInteger(cents) || cents < 0) return 'Daily budget must be $0 or more.';
    if (cents > MAX_DAILY_CAP_CENTS) return `Daily budget can be at most ${dollars(MAX_DAILY_CAP_CENTS)}.`;
    return null;
  },

  socialUrl(v: string | null | undefined): string | null {
    const r = parseSocialUrl(v ?? '');
    return r.ok ? null : r.error;
  },

  /** A WARNING (not an error): memories more than a day outside the trip are allowed. */
  storyItemDate(takenAt: number, trip: Pick<Trip, 'startDate' | 'endDate'>): string | null {
    return isOutsideTrip(takenAt, trip) ? 'Heads up: this is from outside the trip dates.' : null;
  },

  thumbSize(base64: string | null | undefined): string | null {
    if (!base64) return null;
    const bytes = Math.floor((base64.length * 3) / 4);
    return bytes > MAX_THUMB_BYTES ? 'That photo is too large to share. Try another.' : null;
  },

  message(v: string | null | undefined): string | null {
    const s = Validator.sanitize(v ?? '');
    if (!s) return 'Write something first.';
    return Validator.maxLen(s, MAX_MESSAGE, 'Message') ?? Validator.clean(s);
  },

  burnPolicy(p: TripBurnPolicy): string | null {
    return validateBurnPolicy(p);
  },

  /** Local start instant of a scheduled item (for deadline checks). */
  itemStartMs(day: string | null | undefined, time: string | null | undefined): number | null {
    if (!day || !time || !isIsoDay(day) || !isClockTime(time)) return null;
    const [y, m, d] = day.split('-').map(Number);
    const min = timeToMin(time);
    return new Date(y, m - 1, d, Math.floor(min / 60), min % 60).getTime();
  },
};

function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}
