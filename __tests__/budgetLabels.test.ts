import { capActionLabel } from '../src/logic/budgetLabels';
import { formatCents } from '../src/logic/money';

describe('capActionLabel', () => {
  it('asks you to set a cap when there is none', () => {
    expect(capActionLabel(null)).toBe('Set cap');
  });

  it('shows the daily cap in whole dollars', () => {
    expect(capActionLabel(20000)).toBe('$200/day');
  });

  it('rounds the same way the rest of the app shows whole dollars', () => {
    expect(capActionLabel(4550)).toBe(`${formatCents(4550, { whole: true })}/day`);
  });
});
