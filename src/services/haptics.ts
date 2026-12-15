import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Tactile feedback that never throws (web and some Android devices have no engine). */
const supported = Platform.OS === 'ios' || Platform.OS === 'android';
let wanted = true;
let enabled = supported;

/** The Haptic feedback switch in Display & accessibility. */
export function setHapticsOn(on: boolean): void {
  wanted = on;
  enabled = supported && wanted;
}

export const haptic = {
  select(): void {
    if (enabled) Haptics.selectionAsync().catch(() => undefined);
  },
  tap(): void {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
  },
  thud(): void {
    if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => undefined);
  },
  success(): void {
    if (enabled) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    }
  },
  warn(): void {
    if (enabled) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
    }
  },
};
