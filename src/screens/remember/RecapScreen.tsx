import { useRef, useState } from 'react';
import { Platform, StyleSheet, Text, View, ViewInstance } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';

import { TourTarget } from '@/components/tour/TourTarget';
import { useScreenTips } from '@/components/tour/useScreenTips';
import { AvatarStack } from '@/components/AvatarStack';
import { BrandMark } from '@/components/BrandMark';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { Screen } from '@/components/Screen';
import { TopBar } from '@/components/TopBar';
import { formatRange } from '@/logic/dates';
import { recapStats } from '@/logic/storyBoard';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { recapMessage, type SocialTarget } from '@/logic/socialLinks';
import { canShareStoriesOnIos, captureCard, shareSheet, shareToInstagramStories, shareToSocialApp } from '@/services/socialShareService';
import { toast } from '@/stores/toastStore';
import { brand } from '@/theme/colors';
import { covers, tripCover } from '@/theme/images';
import { useTheme } from '@/theme/theme';
import { useTripData } from '@/viewmodels/useTripData';

/**
 * The trip recap: a 9:16 card rendered from a real view (react-native-view-shot) and sent
 * straight into the Instagram Stories composer — or to TikTok and anything else via the share
 * sheet.
 */
export default function RecapScreen({ route }: RootScreenProps<'Recap'>) {
  useScreenTips('recap');
  const { colors, type } = useTheme();
  const data = useTripData(route.params.tripId);
  const cardRef = useRef<ViewInstance>(null);
  const [busy, setBusy] = useState<'ig' | 'sheet' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const stats = recapStats(data.posts, data.trip);
  const photos = data.posts.filter((p) => p.thumbBase64 || p.coverKey).slice(0, 3);

  const share = async (target: 'ig' | 'sheet') => {
    setError(null);
    setBusy(target);
    try {
      const uri = await captureCard(cardRef);
      const result = target === 'ig' ? await shareToInstagramStories(uri) : await shareSheet(uri, 'Share to TikTok, Instagram or anywhere');
      if (result === 'unavailable') setError('Sharing isn’t available on this device.');
      else if (target === 'ig' && result === 'sheet') toast('Instagram isn’t available here, so we opened the share sheet instead.');
      haptic.success();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  /** WhatsApp / X: the recap as text, opened straight in that app (works in Expo Go too). */
  const post = async (target: SocialTarget) => {
    setError(null);
    const message = recapMessage({
      name: data.trip.name,
      destination: data.trip.destination,
      days: stats.days,
      photos: stats.photos,
      places: stats.places,
      travelers: data.members.length,
    });
    try {
      await shareToSocialApp(target, message, target === 'x' ? ['TogetherWeGo', 'GroupTravel'] : []);
      haptic.success();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen>
      <TopBar title="Share the recap" subtitle={data.trip.name} />
      <TourTarget id="recap.card" style={{ alignItems: 'center' }}>
        {/* The captured card. collapsable={false} keeps it a real native view on Android. */}
        <View ref={cardRef} collapsable={false} style={styles.card} accessible accessibilityLabel={`Recap card: ${data.trip.name}, ${stats.days} days, ${stats.photos} photos, ${stats.places} places, ${data.members.length} travelers.`}>
          <Image source={tripCover(data.trip)} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} alt="" />
          <LinearGradient colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.05)', 'rgba(0,0,0,0.92)']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16 }}>
            <BrandMark size={26} />
            <Text style={[type.label, { color: '#fff', marginLeft: 8 }]}>Together We Go</Text>
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16 }}>
            {photos.length > 0 ? (
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
                {photos.map((p) => (
                  <Image key={p.id} source={p.thumbBase64 ? { uri: `data:image/jpeg;base64,${p.thumbBase64}` } : covers[p.coverKey!]} style={{ flex: 1, height: 84, borderRadius: 12, borderWidth: 2, borderColor: '#fff' }} contentFit="cover" accessible={false} alt="" />
                ))}
              </View>
            ) : null}
            <Text style={[type.overline, { color: 'rgba(255,255,255,0.86)' }]}>{data.trip.destination}</Text>
            <Text style={[type.h1, { color: '#fff', marginTop: 4 }]}>{data.trip.name}</Text>
            <Text style={[type.bodySm, { color: 'rgba(255,255,255,0.85)', marginTop: 4 }]}>{formatRange(data.trip.startDate, data.trip.endDate)}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 16 }}>
              {[
                [stats.days, 'days'],
                [stats.photos, 'photos'],
                [stats.places, 'places'],
                [data.members.length, 'travelers'],
              ].map(([n, l]) => (
                <View key={l} style={{ alignItems: 'center' }}>
                  <Text style={[type.h2, { color: brand.amber }]}>{n}</Text>
                  <Text style={[type.caption, { color: '#fff' }]}>{l}</Text>
                </View>
              ))}
            </View>
            <View style={{ alignItems: 'center', marginTop: 16 }}>
              <AvatarStack avatars={data.members.map((m) => m.avatar)} size={30} max={6} borderColor="#111" />
            </View>
          </View>
        </View>
      </TourTarget>

      <TourTarget id="recap.share" style={{ gap: 12, marginTop: 20 }}>
        <PrimaryButton label="Share to Instagram Stories" icon="logo-instagram" variant="accent" busy={busy === 'ig'} onPress={() => share('ig')} />
        <PrimaryButton label="TikTok & more" icon="logo-tiktok" variant="secondary" busy={busy === 'sheet'} onPress={() => share('sheet')} />
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <PrimaryButton label="WhatsApp" icon="logo-whatsapp" variant="secondary" onPress={() => void post('whatsapp')} accessibilityHint="Opens WhatsApp with the trip recap ready to send" />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton label="Post on X" icon="logo-x" variant="secondary" onPress={() => void post('x')} accessibilityHint="Opens X with the trip recap ready to post" />
          </View>
        </View>
      </TourTarget>
      {error ? <View style={{ marginTop: 12 }}><InlineError message={error} /></View> : null}
      <Text style={[type.caption, { color: colors.subtle, marginTop: 12, textAlign: 'center' }]}>
        {Platform.OS === 'android' || canShareStoriesOnIos() ? 'Instagram opens straight into the Story composer with this card; WhatsApp & X open with the recap ready — nothing is posted until you tap Share or Send there.' : 'Instagram & TikTok: opens the share sheet. WhatsApp & X open straight into a ready message — nothing is posted until you tap Send.'}
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { width: 300, height: 533, borderRadius: 28, overflow: 'hidden', backgroundColor: '#111' },
});
