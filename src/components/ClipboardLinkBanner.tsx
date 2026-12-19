import { useCallback, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { linkWorthOffering } from '@/logic/clipboardLink';
import { haptic } from '@/services/haptics';
import { aiImportAvailable } from '@/services/importService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';

/** Shared across screens for this run of the app, so a link is offered once. */
let lastOffered: string | null = null;
let dismissedIos = false;

/**
 * "Copied a link?" — offered when the screen comes into view. On iOS only the presence of a link is
 * checked (no paste prompt) until the person taps; elsewhere the text is checked so the same link
 * is never offered twice. Never on the web.
 */
export function ClipboardLinkBanner({ onImport }: { onImport: (url: string) => void }) {
  const { colors, type, radii } = useTheme();
  const [offer, setOffer] = useState<string | 'unknown' | null>(null);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      (async () => {
        if (Platform.OS === 'web' || !aiImportAvailable()) return;
        try {
          if (Platform.OS === 'ios') {
            if (!dismissedIos && (await Clipboard.hasUrlAsync()) && live) setOffer('unknown');
            return;
          }
          const url = linkWorthOffering(await Clipboard.getStringAsync(), lastOffered);
          if (url && live) setOffer(url);
        } catch {
          // Clipboard unavailable: offer nothing.
        }
      })();
      return () => {
        live = false;
      };
    }, []),
  );

  if (!offer) return null;

  const close = () => {
    if (offer === 'unknown') dismissedIos = true;
    else lastOffered = offer;
    setOffer(null);
  };

  const go = async () => {
    haptic.select();
    let url = offer === 'unknown' ? null : offer;
    if (!url) {
      url = linkWorthOffering(await Clipboard.getStringAsync().catch(() => ''), lastOffered);
      dismissedIos = true;
    }
    setOffer(null);
    if (!url) {
      toast('That link was already imported, or it can’t be read.');
      return;
    }
    lastOffered = url;
    onImport(url);
  };

  return (
    <View style={[styles.wrap, { backgroundColor: colors.accentSoft, borderColor: colors.border, borderRadius: radii.md }]}>
      <Pressable onPress={go} accessibilityRole="button" accessibilityLabel="You copied a link. Find the place in it and add it to the deck." style={styles.main}>
        <Ionicons name="sparkles-outline" size={18} color={colors.accentText} />
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={[type.label, { color: colors.text }]}>Copied a link?</Text>
          <Text style={[type.caption, { color: colors.subtle }]}>Find the place in it and add it to the deck</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.text} />
      </Pressable>
      <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel="Dismiss" style={{ padding: 8 }}>
        <Ionicons name="close" size={16} color={colors.subtle} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, marginTop: 12, paddingLeft: 12, paddingRight: 4 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
});
