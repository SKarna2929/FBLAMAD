import { useEffect } from 'react';

import { useTourStore } from '@/stores/tourStore';

/** Holds back tips while a sheet or modal is open, so they never start over it or mis-measure. */
export function useTourBlock(open: boolean): void {
  useEffect(() => (open ? useTourStore.getState().block() : undefined), [open]);
}
