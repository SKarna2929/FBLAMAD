import {
  ACCESSORIES,
  avatarKey,
  BUBBLES,
  CLOTHING,
  createRng,
  CREW_PRESETS,
  DEFAULT_AVATAR,
  describeAvatar,
  EYES,
  isHeadwear,
  MOUTHS,
  randomAvatar,
  sanitizeAvatar,
  TOPS,
} from '../src/logic/avatar';

describe('createRng', () => {
  test('is deterministic for the same seed', () => {
    const a = createRng('maya');
    const b = createRng('maya');
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
  test('stays within [0, 1)', () => {
    const rng = createRng(42);
    for (let i = 0; i < 500; i++) {
      const v = rng();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});

describe('randomAvatar', () => {
  test('always produces a valid, catalog-only look', () => {
    const rng = createRng('shuffle');
    for (let i = 0; i < 200; i++) {
      const look = randomAvatar(rng);
      expect(sanitizeAvatar(look)).toEqual(look);
    }
  });
  test('never rolls unfriendly faces or the eyepatch', () => {
    const rng = createRng('friendly');
    for (let i = 0; i < 200; i++) {
      const look = randomAvatar(rng);
      expect(['cry', 'xDizzy', 'eyeRoll', 'closed']).not.toContain(look.eyes);
      expect(['sad', 'vomit', 'screamOpen', 'grimace']).not.toContain(look.mouth);
      expect(look.accessory).not.toBe('eyepatch');
      expect(look.top).not.toBe('none');
    }
  });
});

describe('sanitizeAvatar (semantic validation)', () => {
  test('keeps a valid config unchanged', () => {
    expect(sanitizeAvatar(DEFAULT_AVATAR)).toEqual(DEFAULT_AVATAR);
    CREW_PRESETS.forEach((p) => expect(sanitizeAvatar(p.avatar)).toEqual(p.avatar));
  });
  test('replaces unknown options and malformed colors with defaults', () => {
    const dirty = sanitizeAvatar({
      ...DEFAULT_AVATAR,
      top: 'mohawk<script>',
      eyes: 42,
      skin: 'not-a-color',
      clothesColor: '#FF5C5C',
      bubble: 'neon',
    });
    expect(dirty.top).toBe(DEFAULT_AVATAR.top);
    expect(dirty.eyes).toBe(DEFAULT_AVATAR.eyes);
    expect(dirty.skin).toBe(DEFAULT_AVATAR.skin);
    expect(dirty.clothesColor).toBe('ff5c5c'); // '#' stripped, lower-cased
    expect(dirty.bubble).toBe(DEFAULT_AVATAR.bubble);
  });
  test('handles garbage input', () => {
    expect(sanitizeAvatar(null)).toEqual(DEFAULT_AVATAR);
    expect(sanitizeAvatar('avatar')).toEqual(DEFAULT_AVATAR);
    expect(sanitizeAvatar([1, 2, 3])).toEqual(DEFAULT_AVATAR);
  });
});

describe('catalog integrity', () => {
  test('option ids are unique in every category', () => {
    for (const list of [TOPS, EYES, MOUTHS, ACCESSORIES, CLOTHING, BUBBLES]) {
      const ids = list.map((o) => o.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  test('headwear detection', () => {
    expect(isHeadwear('hijab')).toBe(true);
    expect(isHeadwear('winterHat1')).toBe(true);
    expect(isHeadwear('bun')).toBe(false);
  });
});

describe('avatarKey / describeAvatar', () => {
  test('key changes when any field changes', () => {
    expect(avatarKey({ ...DEFAULT_AVATAR, mouth: 'tongue' })).not.toBe(avatarKey(DEFAULT_AVATAR));
    expect(avatarKey({ ...DEFAULT_AVATAR })).toBe(avatarKey(DEFAULT_AVATAR));
  });
  test('screen-reader description names hair, extras and outfit', () => {
    const text = describeAvatar({ ...DEFAULT_AVATAR, top: 'curly', hairColor: '2c1b18', accessory: 'sunglasses' });
    expect(text).toBe('Avatar: curly black hair, sunnies, together indigo hoodie');
    expect(describeAvatar({ ...DEFAULT_AVATAR, top: 'none' })).toContain('bald');
  });
});
