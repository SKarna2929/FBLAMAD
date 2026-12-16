import { useCallback } from 'react';
import { Dimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isDue, targetVisible } from '@/logic/tour';
import { tipSet } from '@/logic/tourContent';
import { canStart, useTourStore } from '@/stores/tourStore';

import { hasTarget, measureTarget, scrollTargetIntoView } from './targets';

const SETTLE_MS = 400;
const RETRY_MS = 300;
const GIVE_UP_MS = 3000;

/**
 * Runs this screen's tips the first time it's opened. It waits for the screen to settle and for the
 * first tip's element to be on screen, and gives up quietly (without marking anything seen) if that
 * never happens, for example when a sheet is open.
 */
export function useScreenTips(setId: string): void {
  const insets = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const started = Date.now();

      const due = () => {
        const s = useTourStore.getState();
        if (setId === 'intro') return s.introPending && !s.state.off;
        return isDue(s.state, setId);
      };

      const attempt = async () => {
        if (cancelled) return;
        const s = useTourStore.getState();
        const set = tipSet(setId);
        if (!set || (s.loaded && !due())) return;
        if (Date.now() - started > GIVE_UP_MS) return;
        if (canStart(s)) {
          const first = set.steps[0]?.target;
          let ready = !first;
          if (first && hasTarget(first)) {
            const rect = await measureTarget(first);
            const { width, height } = Dimensions.get('window');
            ready = !!rect && targetVisible(rect, { width, height, top: insets.top, bottom: insets.bottom });
            if (!ready) scrollTargetIntoView(first);
          }
          if (cancelled) return;
          if (ready && useTourStore.getState().start(setId)) return;
        }
        timer = setTimeout(() => void attempt(), RETRY_MS);
      };

      timer = setTimeout(() => void attempt(), SETTLE_MS);
      return () => {
        cancelled = true;
        if (timer) clearTimeout(timer);
      };
    }, [setId, insets.top, insets.bottom]),
  );
}
