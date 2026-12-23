import { createContext, ReactNode, useContext, useMemo } from 'react';

import { formatCents } from '@/logic/money';

const DOTS = '••••';

interface Amounts {
  hidden: boolean;
  /** An amount for the screen: dots while amounts are hidden. */
  money: (cents: number, opts?: Parameters<typeof formatCents>[1]) => string;
  /** The same for a screen reader, which would otherwise read the amount (or the dots) aloud. */
  spoken: (cents: number) => string;
}

const AmountsContext = createContext<Amounts>({ hidden: false, money: formatCents, spoken: (c) => formatCents(c) });

/** Everything on the Budget tab prints money through this, so "Hide amounts" can't miss a spot. */
export function AmountsProvider({ hidden, children }: { hidden: boolean; children: ReactNode }) {
  const value = useMemo<Amounts>(
    () => ({
      hidden,
      money: (cents, opts) => (hidden ? DOTS : formatCents(cents, opts)),
      spoken: (cents) => (hidden ? 'amount hidden' : formatCents(cents)),
    }),
    [hidden],
  );
  return <AmountsContext.Provider value={value}>{children}</AmountsContext.Provider>;
}

export const useAmounts = () => useContext(AmountsContext);
