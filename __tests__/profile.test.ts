import { DEFAULT_AVATAR } from '../src/logic/avatar';
import { parseProfile } from '../src/logic/profile';
import { MAX_VIBES, sanitizePace, sanitizeVibes, toggleVibe, VIBES } from '../src/logic/vibes';
import { Validator } from '../src/services/validator';

const VIBE_IDS = VIBES.map((v) => v.id);

describe('Validator.displayName', () => {
  test('accepts names in any language with spaces, apostrophes and hyphens', () => {
    for (const name of ['Maya', 'Jean-Luc', "O'Brien", 'Zoë', 'José María', '美咲', 'Dr. Lee']) {
      expect(Validator.displayName(name)).toBeNull();
    }
  });
  test('rejects too short, too long, digits and symbols', () => {
    expect(Validator.displayName('')).not.toBeNull();
    expect(Validator.displayName('A')).not.toBeNull();
    expect(Validator.displayName('A'.repeat(25))).not.toBeNull();
    expect(Validator.displayName('Maya2')).not.toBeNull();
    expect(Validator.displayName('M@ya')).not.toBeNull();
    expect(Validator.displayName("--''")).not.toBeNull();
  });
  test('strips markup characters before validating', () => {
    expect(Validator.displayName('<b>Maya</b>')).not.toBeNull(); // "/" remains → rejected
    expect(Validator.sanitize('<Maya>')).toBe('Maya');
  });
});

describe('Validator.vibes', () => {
  test('requires 1–3 unique, known vibes', () => {
    expect(Validator.vibes([], VIBE_IDS)).not.toBeNull();
    expect(Validator.vibes(['foodie'], VIBE_IDS)).toBeNull();
    expect(Validator.vibes(['foodie', 'beach', 'photo'], VIBE_IDS)).toBeNull();
    expect(Validator.vibes(['foodie', 'beach', 'photo', 'nature'], VIBE_IDS)).not.toBeNull();
    expect(Validator.vibes(['foodie', 'foodie'], VIBE_IDS)).not.toBeNull();
    expect(Validator.vibes(['skydiving'], VIBE_IDS)).not.toBeNull();
  });
});

describe('Validator.passwordStrength', () => {
  test('scores from too weak to excellent', () => {
    expect(Validator.passwordStrength('abc').score).toBe(0);
    expect(Validator.passwordStrength('password1').score).toBe(1);
    expect(Validator.passwordStrength('kyoto2026').score).toBe(1);
    expect(Validator.passwordStrength('Kyoto2026').score).toBe(2);
    expect(Validator.passwordStrength('Kyoto2026-trip').score).toBe(4);
  });
});

describe('vibe rules', () => {
  test('toggleVibe enforces the max and returns the same array when full', () => {
    let picked = toggleVibe([], 'foodie');
    picked = toggleVibe(picked, 'beach');
    picked = toggleVibe(picked, 'photo');
    expect(picked).toHaveLength(MAX_VIBES);
    expect(toggleVibe(picked, 'nature')).toBe(picked);
    expect(toggleVibe(picked, 'beach')).toEqual(['foodie', 'photo']);
  });
  test('sanitizeVibes drops unknown and duplicate ids and caps the list', () => {
    expect(sanitizeVibes(['foodie', 'x', 'foodie', 'beach', 'photo', 'nature'])).toEqual(['foodie', 'beach', 'photo']);
    expect(sanitizeVibes('foodie')).toEqual([]);
  });
  test('sanitizePace falls back to balanced', () => {
    expect(sanitizePace('packed')).toBe('packed');
    expect(sanitizePace('turbo')).toBe('balanced');
  });
});

describe('parseProfile', () => {
  test('returns null when there is no avatar', () => {
    expect(parseProfile(null, 'u1')).toBeNull();
    expect(parseProfile({ displayName: 'Maya' }, 'u1')).toBeNull();
  });
  test('repairs a corrupted record instead of crashing', () => {
    const p = parseProfile(
      { displayName: 'M4ya!!', avatar: { top: '???' }, vibes: ['beach', 'nope'], pace: 7, createdAt: 'yesterday' },
      'u1',
      1000,
    );
    expect(p).toEqual({
      uid: 'u1',
      displayName: 'Traveler',
      avatar: DEFAULT_AVATAR,
      vibes: ['beach'],
      pace: 'balanced',
      createdAt: 1000,
      updatedAt: 1000,
    });
  });
  test('keeps valid data and always uses the caller’s uid', () => {
    const p = parseProfile(
      { uid: 'attacker', displayName: 'Maya', avatar: DEFAULT_AVATAR, vibes: ['foodie'], pace: 'chill', createdAt: 5, updatedAt: 9 },
      'u1',
    );
    expect(p?.uid).toBe('u1');
    expect(p?.displayName).toBe('Maya');
    expect(p?.pace).toBe('chill');
    expect(p?.updatedAt).toBe(9);
  });
});
