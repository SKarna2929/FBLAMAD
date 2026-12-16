import { useCallback } from 'react';
import { Dimensions, Keyboard } from 'react-native';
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
 * Runs this screen's tips the first time it's opened. It waits for the screen to settle, for any
 * other tips or sheet to finish, and for the first tip's element to exist (it may appear later, say
 * once sample trips load). If the element exists but can't be brought on screen it gives up quietly
 * after a few seconds, without marking anything seen; it tries again next time the screen opens.
 *
 * Leaving the screen while its tips are showing stops them (they'd point at a screen that's gone);
 * they play again next visit.
 *
 * Tips never play under the keyboard. A keyboard that opened by itself as the screen appeared
 * (an autofocused field) is closed so the tips can show first; one the person opened is waited out.
 */
export function useScreenTips(setId: string): void {
  const insets = useSafeAreaInsets();
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      let waited = 0;
      let firstTry = true;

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
        if (waited > GIVE_UP_MS) return;
        const keyboardUp = Keyboard.isVisible();
        // Only once we know the tips are due (loaded), so a seen screen keeps its autofocus.
        if (s.loaded) {
          if (keyboardUp && firstTry) Keyboard.dismiss();
          firstTry = false;
        }
        if (canStart(s) && !keyboardUp) {
          const first = set.steps[0]?.target;
          let ready = !first;
          if (first && hasTarget(first)) {
            const rect = await measureTarget(first);
            const { width, height } = Dimensions.get('window');
            ready = !!rect && targetVisible(rect, { width, height, top: insets.top, bottom: insets.bottom });
            if (!ready) {
              waited += RETRY_MS;
              void scrollTargetIntoView(first);
            }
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
        useTourStore.getState().interrupt(setId);
      };
    }, [setId, insets.top, insets.bottom]),
  );
}
