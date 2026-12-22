import { createContext, useCallback, useRef } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent, ScrollViewInstance, ViewInstance } from 'react-native';

import { scrollOffsetFor } from '@/logic/tour';
import { isCalmMotion } from '@/theme/motion';

/**
 * Lets a tour target inside a scroll view bring itself on screen. A scrolling screen provides
 * `scrollTo` through `TourScrollContext`; `TourTarget` uses it when the tour needs an element that's
 * scrolled out of view.
 */
export const TourScrollContext = createContext<((node: ViewInstance) => Promise<boolean>) | null>(null);

/**
 * For a screen's own scroll view: pass `ref` and `onScroll` to it, and `scrollTo` to the context.
 * `bottomCover` is how much of the view's bottom is hidden under something floating (the tab bar).
 */
export function useTourScroll(bottomCover = 0) {
  const ref = useRef<ScrollViewInstance | null>(null);
  const offset = useRef(0);

  /** For a scroll view driven by an animated handler, which reports just the number. */
  const setOffset = useCallback((y: number) => {
    offset.current = y;
  }, []);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => setOffset(e.nativeEvent.contentOffset.y), [setOffset]);

  const scrollTo = useCallback(
    (node: ViewInstance) =>
      new Promise<boolean>((resolve) => {
        const view = ref.current;
        if (!view) return resolve(false);
        view.measureInWindow((_vx, vy, _vw, vh) => {
          node.measureInWindow((_x, y, _w, h) => {
            const next = scrollOffsetFor({ y, height: h }, { top: vy, height: Math.max(1, vh - bottomCover) }, offset.current);
            if (next === offset.current) return resolve(false);
            view.scrollTo({ y: next, animated: !isCalmMotion() });
            resolve(true);
          });
        });
      }),
    [bottomCover],
  );

  return { ref, onScroll, setOffset, scrollTo };
}
