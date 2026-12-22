import { useCallback, useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
  useFonts,
} from '@expo-google-fonts/plus-jakarta-sans';
import { InstrumentSerif_400Regular, InstrumentSerif_400Regular_Italic } from '@expo-google-fonts/instrument-serif';

import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { BrandSplash, REVEAL_ZOOM } from '@/components/BrandSplash';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { ToastHost } from '@/components/ToastHost';
import { TourOverlay } from '@/components/tour/TourOverlay';
import { closeSession, openSession } from '@/data/session';
import { RootNavigator } from '@/navigation/RootNavigator';
import { runTripBurn } from '@/services/burnService';
import { useAppStore } from '@/stores/appStore';
import { useAuthStore } from '@/stores/authStore';
import { useCardStore } from '@/stores/cardStore';
import { useHomeStore } from '@/stores/homeStore';
import { useProfileStore } from '@/stores/profileStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useTourStore } from '@/stores/tourStore';
import { darkColors, lightColors } from '@/theme/colors';
import { useIsDark } from '@/theme/theme';
import { setCalmMotion } from '@/theme/motion';
import { setCustomFontsReady } from '@/theme/typography';
import { setHapticsOn } from '@/services/haptics';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

/**
 * App root.
 *
 * DATA INTEGRITY  : Every trip document lives in an on-device SQLite database first (instant,
 *                   works offline). In cloud mode a write-ahead outbox syncs it with Supabase, in
 *                   order, and keeps every change until the server has accepted it.
 * SECURITY        : Supabase URL + publishable key come from app.json extras; no secrets in source. Without
 *                   real keys the app runs in Demo mode (device-only accounts, salted + hashed
 *                   passwords). Private budget caps and needs live in the OS keystore only.
 * ACCESSIBILITY   : Appearance follows the OS unless overridden; multi-generational mode scales
 *                   type ×1.25 with 56 dp targets; every control has a spoken label; errors are
 *                   announced via live regions; animations respect Reduce Motion.
 */
export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
    InstrumentSerif_400Regular,
    InstrumentSerif_400Regular_Italic,
  });
  const fontsSettled = fontsLoaded || fontError != null;
  // Must be set before any themed text renders; children only mount once fonts settle.
  if (fontsSettled) setCustomFontsReady(fontsLoaded);

  const bootstrap = useAuthStore((s) => s._bootstrap);
  const initializing = useAuthStore((s) => s.initializing);
  const user = useAuthStore((s) => s.user);
  const deferEntry = useAuthStore((s) => s.deferEntry);
  const onboardingSeen = useAppStore((s) => s.onboardingSeen);
  const hydrateApp = useAppStore((s) => s.hydrate);
  const hydrateProfile = useProfileStore((s) => s.hydrate);
  const resetProfile = useProfileStore((s) => s.reset);
  const settingsReady = useSettingsStore((s) => s.hydrated);
  // Read during render, before any child animates or buzzes (both are plain module flags).
  setCalmMotion(useSettingsStore((s) => s.reduceMotion || s.multiGen));
  setHapticsOn(useSettingsStore((s) => s.haptics));
  const hydrateSettings = useSettingsStore((s) => s.hydrate);

  useEffect(() => bootstrap(), [bootstrap]);
  // Each account has its own record of which guided-tour tips it has seen.
  const uid = user?.uid ?? null;
  useEffect(() => {
    void useTourStore.getState().hydrate(uid);
  }, [uid]);
  useEffect(() => {
    void hydrateApp();
    void hydrateSettings();
    void useCardStore.getState().hydrate();
    void useHomeStore.getState().hydrate();
  }, [hydrateApp, hydrateSettings]);

  useEffect(() => {
    if (!user) resetProfile();
    // Sign-up writes the profile itself; load it only once the user actually enters the app.
    else if (!deferEntry) void hydrateProfile(user);
  }, [user, deferEntry, hydrateProfile, resetProfile]);

  // Open this traveler's on-device database (and cloud sync) once they're in the app.
  useEffect(() => {
    if (!user || deferEntry) {
      void closeSession();
      return;
    }
    let cancelled = false;
    openSession(user)
      .then(() => (cancelled ? undefined : runTripBurn()))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [user, deferEntry]);

  const ready = fontsSettled && !initializing && onboardingSeen !== null && settingsReady;
  // The branded splash takes over from the native one as soon as its logo is drawn, shows the
  // tagline while everything loads, then flies the plane off and reveals the app.
  const [splashDone, setSplashDone] = useState(false);
  const hideNativeSplash = useCallback(() => SplashScreen.hideAsync().catch(() => undefined), []);
  const finishSplash = useCallback(() => setSplashDone(true), []);

  const isDark = useIsDark();
  const palette = isDark ? darkColors : lightColors;
  const navTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: palette.bg,
        card: palette.surface,
        text: palette.text,
        border: palette.border,
        primary: palette.accentText,
        notification: palette.danger,
      },
    };
  }, [isDark, palette]);

  // The app waits under the splash at a slight zoom and settles to full size as it's revealed.
  const reveal = useSharedValue(0);
  const revealStyle = useAnimatedStyle(() => (reveal.value < 1 ? { flex: 1, transform: [{ scale: 1 + REVEAL_ZOOM * (1 - reveal.value) }] } : { flex: 1, transform: [] }));
  const splash = splashDone ? null : <BrandSplash ready={ready} fontsReady={fontsLoaded} reveal={reveal} onVisible={hideNativeSplash} onDone={finishSplash} />;
  // One stable tree, so the splash stays mounted (and mid-animation) when the app appears beneath it.
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: palette.bg }}>
      {ready ? (
      <Animated.View style={revealStyle}>
      <SafeAreaProvider>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <ErrorBoundary>
          <NavigationContainer theme={navTheme}>
            <RootNavigator />
            <TourOverlay />
          </NavigationContainer>
          <ToastHost />
        </ErrorBoundary>
      </SafeAreaProvider>
      </Animated.View>
      ) : null}
      {splash}
    </GestureHandlerRootView>
  );
}
