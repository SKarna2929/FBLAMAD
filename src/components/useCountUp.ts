import { useEffect, useRef, useState } from 'react';

import { useCalmMotion } from '@/theme/theme';

/** A number that rolls to its new value instead of jumping. With calm motion it simply changes. */
export function useCountUp(target: number, duration = 520): number {
  const calm = useCalmMotion();
  const [shown, setShown] = useState(target);
  const current = useRef(target);

  useEffect(() => {
    const from = current.current;
    if (from === target) return undefined;
    let frame = 0;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = calm ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      current.current = Math.round(from + (target - from) * eased);
      setShown(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration, calm]);

  return shown;
}
