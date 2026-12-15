import { compareTripsForHome, deriveStage, matchesFilter, tripDayNumber } from '../src/logic/lifecycle';
import { addDays, daysInRange, diffDays, formatRange, isIsoDay, minToTime, relativeDays, timeToMin } from '../src/logic/dates';
import { generateInviteCode, INVITE_ALPHABET, isValidInviteCode, normalizeInviteCode } from '../src/logic/inviteCode';
import { Validator } from '../src/services/validator';
import { trip } from './factories';

describe('deriveStage', () => {
  const t = trip({ startDate: '2026-04-20', endDate: '2026-04-25' });

  test('dream before anything is decided', () => {
    expect(deriveStage(t, '2026-04-01', 0)).toBe('dream');
  });
  test('plan once the deck closes, an item is confirmed, or the organizer says so', () => {
    expect(deriveStage({ ...t, deckClosedAt: 1 }, '2026-04-01', 0)).toBe('plan');
    expect(deriveStage(t, '2026-04-01', 1)).toBe('plan');
    expect(deriveStage({ ...t, stageOverride: 'plan' }, '2026-04-01', 0)).toBe('plan');
  });
  test('go from the first day through the last day', () => {
    expect(deriveStage(t, '2026-04-20', 0)).toBe('go');
    expect(deriveStage(t, '2026-04-25', 0)).toBe('go');
  });
  test('remember after the end date, or when the organizer ends it early', () => {
    expect(deriveStage(t, '2026-04-26', 0)).toBe('remember');
    expect(deriveStage({ ...t, stageOverride: 'remember' }, '2026-04-21', 0)).toBe('remember');
  });
  test('filters map stages to chips', () => {
    expect(matchesFilter('dream', 'upcoming')).toBe(true);
    expect(matchesFilter('plan', 'upcoming')).toBe(true);
    expect(matchesFilter('go', 'ongoing')).toBe(true);
    expect(matchesFilter('remember', 'past')).toBe(true);
    expect(matchesFilter('go', 'past')).toBe(false);
    expect(matchesFilter('remember', 'all')).toBe(true);
  });
  test('home order: ongoing, then soonest upcoming, then most recent past', () => {
    const list = [
      { stage: 'remember' as const, trip: { startDate: '2026-01-01', endDate: '2026-01-05' } },
      { stage: 'plan' as const, trip: { startDate: '2026-06-01', endDate: '2026-06-05' } },
      { stage: 'go' as const, trip: { startDate: '2026-04-01', endDate: '2026-04-05' } },
      { stage: 'dream' as const, trip: { startDate: '2026-05-01', endDate: '2026-05-05' } },
    ].sort(compareTripsForHome);
    expect(list.map((x) => x.stage)).toEqual(['go', 'dream', 'plan', 'remember']);
  });
  test('day number only during the trip', () => {
    expect(tripDayNumber(t, '2026-04-22')).toBe(3);
    expect(tripDayNumber(t, '2026-04-19')).toBeNull();
  });
});

describe('dates', () => {
  test('day arithmetic is DST-proof', () => {
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(diffDays('2026-02-27', '2026-03-01')).toBe(2);
    expect(daysInRange('2026-04-20', '2026-04-22')).toEqual(['2026-04-20', '2026-04-21', '2026-04-22']);
  });
  test('validates real calendar days only', () => {
    expect(isIsoDay('2026-02-29')).toBe(false);
    expect(isIsoDay('2028-02-29')).toBe(true);
    expect(isIsoDay('2026-4-1')).toBe(false);
  });
  test('formats ranges and times', () => {
    expect(formatRange('2026-04-20', '2026-04-25')).toBe('Apr 20 – 25');
    expect(formatRange('2026-04-28', '2026-05-02')).toBe('Apr 28 – May 2');
    expect(timeToMin('09:30')).toBe(570);
    expect(minToTime(570)).toBe('09:30');
    expect(relativeDays('2026-04-20', '2026-04-21')).toBe('tomorrow');
  });
});

describe('invite codes', () => {
  test('six characters from the unambiguous alphabet', () => {
    const bytes = Uint8Array.from([0, 31, 32, 255, 100, 7]);
    const code = generateInviteCode(() => bytes);
    expect(code).toHaveLength(6);
    for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
    expect(INVITE_ALPHABET).not.toMatch(/[01OI]/);
  });
  test('every byte value maps without bias (256 is a multiple of 32)', () => {
    expect(256 % INVITE_ALPHABET.length).toBe(0);
  });
  test('normalizes what people type', () => {
    expect(normalizeInviteCode(' rme-x26 ')).toBe('RMEX26');
    expect(isValidInviteCode('RMEX26')).toBe(true);
    expect(isValidInviteCode('ROMA2')).toBe(false);
    expect(isValidInviteCode('ROMAO6')).toBe(false); // letter O is excluded
  });
  test('validator rejects short or ambiguous codes with a helpful message', () => {
    expect(Validator.inviteCode('rmex26')).toBeNull();
    expect(Validator.inviteCode('')).toMatch(/Enter/);
    expect(Validator.inviteCode('R0MA26')).toMatch(/no 0, O, 1 or I/);
  });
});

describe('trip validation', () => {
  test('names and destinations', () => {
    expect(Validator.tripName('Rome with the crew')).toBeNull();
    expect(Validator.tripName('R')).toMatch(/at least 2/);
    expect(Validator.tripName('x'.repeat(41))).toMatch(/40/);
    expect(Validator.destination('')).toMatch(/required/);
  });
  test('dates must be ordered, at most 30 days, and not already over', () => {
    const today = '2026-04-01';
    expect(Validator.tripDates('2026-04-20', '2026-04-25', today)).toBeNull();
    expect(Validator.tripDates('2026-04-25', '2026-04-20', today)).toMatch(/after the start/);
    expect(Validator.tripDates('2026-04-01', '2026-05-15', today)).toMatch(/30 days/);
    expect(Validator.tripDates('2026-03-01', '2026-03-05', today)).toMatch(/already be over/);
    expect(Validator.tripDates('2026-03-01', '2026-03-05', today, false)).toBeNull();
  });
});
