import { Share, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { formatInviteCode } from '@/logic/inviteCode';
import { inviteMessage, type SocialTarget } from '@/logic/socialLinks';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { shareToSocialApp } from '@/services/socialShareService';
import { toast } from '@/stores/toastStore';
import { useTheme } from '@/theme/theme';
import { Card } from './Card';
import { IconButton } from './IconButton';

/** A trip's invite code, with buttons to copy it or send it through WhatsApp, X or any other app. */
export function InviteCard({ code, name }: { code: string; name: string }) {
  const { colors, type, textScale } = useTheme();
  const roomy = textScale <= 1.1;
  const hint = 'Opens WhatsApp or X with the invite ready to send.';
  const message = inviteMessage(name, formatInviteCode(code));
  const share = () => {
    void Share.share({ message });
  };
  const sendTo = async (target: SocialTarget) => {
    try {
      await shareToSocialApp(target, message, target === 'x' ? ['AtlasApp'] : []);
      haptic.tap();
    } catch (e) {
      toast(errorMessage(e));
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(code);
    haptic.success();
    toast('Invite code copied');
  };
  const copyAndShare = (
    <>
      <IconButton icon="copy-outline" accessibilityLabel="Copy invite code" onPress={copy} />
      <View style={{ width: roomy ? 10 : 0 }} />
      <IconButton icon="share-social-outline" accessibilityLabel="Share invite with any app (SMS, Instagram DM…)" onPress={share} variant="accent" />
    </>
  );
  return (
    <Card style={{ marginTop: 16 }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={[type.overline, { color: colors.subtle }]}>Invite code</Text>
          <Text accessibilityLabel={`Invite code ${code.split('').join(' ')}`} style={[type.display, { color: colors.text, letterSpacing: roomy ? 3 : 1, marginTop: 4 }]}>
            {formatInviteCode(code)}
          </Text>
        </View>
        {roomy ? copyAndShare : null}
      </View>
      {/* With large text the code gets the full width, and every button moves to one row beneath it. */}
      <View style={[styles.row, { marginTop: 12, gap: 10 }]}>
        {roomy ? null : copyAndShare}
        <IconButton icon="logo-whatsapp" accessibilityLabel="Send the invite in WhatsApp" onPress={() => void sendTo('whatsapp')} />
        <IconButton icon="logo-x" accessibilityLabel="Post the invite on X" onPress={() => void sendTo('x')} />
        {roomy ? <Text style={[type.caption, { color: colors.subtle, flex: 1 }]}>{hint}</Text> : null}
      </View>
      {roomy ? null : <Text style={[type.caption, { color: colors.subtle, marginTop: 8 }]}>{hint}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center' } });
