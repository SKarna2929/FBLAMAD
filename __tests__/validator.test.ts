import { Validator } from '../src/services/validator';

describe('Validator.email', () => {
  test('accepts common formats', () => {
    expect(Validator.email('a@b.co')).toBeNull();
    expect(Validator.email('student.name+tag@school.edu')).toBeNull();
  });
  test('rejects malformed addresses', () => {
    expect(Validator.email('')).not.toBeNull();
    expect(Validator.email('no-at.com')).not.toBeNull();
    expect(Validator.email('a@b')).not.toBeNull();
    expect(Validator.email('a@.com')).not.toBeNull();
  });
});

describe('Validator.password', () => {
  test('requires 8+ chars with letter and number', () => {
    expect(Validator.password('abc12345')).toBeNull();
    expect(Validator.password('short1')).not.toBeNull();
    expect(Validator.password('onlyletters')).not.toBeNull();
    expect(Validator.password('12345678')).not.toBeNull();
  });
});

describe('Validator.moneyString + toCents', () => {
  test('accepts up to 2 decimals', () => {
    expect(Validator.moneyString('0.01')).toBeNull();
    expect(Validator.moneyString('12')).toBeNull();
    expect(Validator.moneyString('12.5')).toBeNull();
    expect(Validator.moneyString('12.50')).toBeNull();
  });
  test('rejects invalid money', () => {
    expect(Validator.moneyString('')).not.toBeNull();
    expect(Validator.moneyString('abc')).not.toBeNull();
    expect(Validator.moneyString('12.345')).not.toBeNull();
    expect(Validator.moneyString('0')).not.toBeNull();   // must be > 0
    expect(Validator.moneyString('-5')).not.toBeNull();
  });
  test('toCents converts without floating point error', () => {
    expect(Validator.toCents('0.01')).toBe(1);
    expect(Validator.toCents('0.1')).toBe(10);
    expect(Validator.toCents('12.50')).toBe(1250);
    expect(Validator.toCents('100')).toBe(10000);
  });
});

describe('Validator.sanitize', () => {
  test('strips control chars, zero-width, and angle brackets', () => {
    expect(Validator.sanitize('  Hello  ')).toBe('Hello');
    expect(Validator.sanitize('He<script>llo')).toBe('Hescriptllo');
    expect(Validator.sanitize('A\u200BB')).toBe('AB');
  });
});

describe('Validator.dateRange', () => {
  test('end must be same day or after start (ISO YYYY-MM-DD)', () => {
    expect(Validator.dateRange('2026-10-10', '2026-10-12')).toBeNull();
    expect(Validator.dateRange('2026-10-10', '2026-10-10')).toBeNull();
    expect(Validator.dateRange('2026-10-12', '2026-10-10')).not.toBeNull();
    expect(Validator.dateRange(null, '2026-10-10')).not.toBeNull();
    expect(Validator.dateRange('2026-10-10', null)).not.toBeNull();
  });
});
