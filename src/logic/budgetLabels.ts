import { formatCents } from './money';

/** The Budget tab's cap button: "Set cap" until you've set one, then your private daily cap. */
export function capActionLabel(capCents: number | null): string {
  return capCents == null ? 'Set cap' : `${formatCents(capCents, { whole: true })}/day`;
}
