import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import Animated from 'react-native-reanimated';

import { AmbientBackground } from '@/components/AmbientBackground';
import { AvatarStack } from '@/components/AvatarStack';
import { DemoBadge } from '@/components/DemoBadge';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PrimaryButton } from '@/components/PrimaryButton';
import { ValidatedInput } from '@/components/ValidatedInput';
import { googleClientIds } from '@/config/google';
import { CREW_PRESETS } from '@/logic/avatar';
import type { RootScreenProps } from '@/navigation/types';
import { Validator } from '@/services/validator';
import { useAuthStore } from '@/stores/authStore';
import { riseIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

WebBrowser.maybeCompleteAuthSession();

export default function LoginScreen({ navigation }: RootScreenProps<'Login'>) {
  const { colors, type } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const busy = useAuthStore((s) => s.busy);
  const error = useAuthStore((s) => s.error);
  const mode = useAuthStore((s) => s.mode);
  const signIn = useAuthStore((s) => s.signIn);
  const signInGoogle = useAuthStore((s) => s.signInWithGoogleIdToken);
  const sendReset = useAuthStore((s) => s.sendPasswordReset);
  const clearError = useAuthStore((s) => s.clearError);

  // Google OAuth via expo-auth-session.
  // - `webClientId` is used for the id_token exchange on all platforms (required).
  // - `androidClientId` is picked up when running in a standalone Android build.
  const [, googleResponse, promptGoogle] = Google.useIdTokenAuthRequest({
    clientId: googleClientIds.webClientId,
    androidClientId: googleClientIds.androidClientId,
    webClientId: googleClientIds.webClientId,
  });

  useEffect(() => {
    if (googleResponse?.type === 'success') {
      const idToken = googleResponse.params.id_token;
      if (idToken) signInGoogle(idToken);
    }
  }, [googleResponse, signInGoogle]);

  useEffect(() => clearError, [clearError]);

  const formError = Validator.email(email) ?? Validator.required(password, 'Password');

  const submit = () => {
    setNotice(null);
    if (formError) {
      setShowErrors(true);
      return;
    }
    signIn(Validator.sanitize(email), password);
  };

  const onForgot = async () => {
    clearError();
    if (Validator.email(email)) {
      setNotice('Enter your email above first, then tap “Forgot password?”.');
      return;
    }
    if (await sendReset(email)) setNotice('Password reset email sent. Check your inbox.');
  };

  const online = mode === 'supabase';
  const googleReady = online && !!googleClientIds.webClientId;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="split" />
      <SafeAreaView style={{ flex: 1 }} edges={['top', 'bottom']}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.topBar}>
              {navigation.canGoBack() ? (
                <IconButton icon="arrow-back" accessibilityLabel="Back" onPress={() => navigation.goBack()} size={44} />
              ) : (
                <View />
              )}
              <DemoBadge compact />
            </View>

            <Animated.View entering={riseIn()}>
              <View style={[styles.crew, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <AvatarStack
                  avatars={CREW_PRESETS.slice(0, 4).map((p) => p.avatar)}
                  size={40}
                  max={4}
                  borderColor={colors.surface}
                  accessibilityLabel="Your crew is waiting"
                />
                <Text style={[type.label, { color: colors.subtle, marginLeft: 12 }]}>Your crew is waiting</Text>
              </View>
              <Text accessibilityRole="header" style={[type.display, { color: colors.text, marginTop: 24 }]}>
                Welcome back
              </Text>
              <Text style={[type.body, { color: colors.subtle, marginTop: 8, marginBottom: 28 }]}>
                Sign in to pick up where your crew left off.
              </Text>
            </Animated.View>

            <ValidatedInput
              label="Email"
              icon="mail-outline"
              value={email}
              onChangeText={setEmail}
              validator={Validator.email}
              showErrors={showErrors}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              placeholder="you@example.com"
            />
            <ValidatedInput
              label="Password"
              icon="lock-closed-outline"
              value={password}
              onChangeText={setPassword}
              validator={(v) => Validator.required(v, 'Password')}
              showErrors={showErrors}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="password"
              textContentType="password"
              returnKeyType="done"
              onSubmitEditing={submit}
            />

            {online ? (
              <Pressable
                onPress={onForgot}
                accessibilityRole="button"
                hitSlop={8}
                style={{ alignSelf: 'flex-end', paddingVertical: 8, marginBottom: 16 }}
              >
                <Text style={[type.label, { color: colors.text, textDecorationLine: 'underline' }]}>
                  Forgot password?
                </Text>
              </Pressable>
            ) : (
              <View style={{ height: 8 }} />
            )}

            {error ? <InlineError message={error} /> : null}
            {notice ? <InlineError tone="info" message={notice} /> : null}

            <PrimaryButton label="Sign in" trailingIcon="arrow-forward" busy={busy} onPress={submit} />

            {googleReady ? (
              <>
                <View style={styles.dividerRow}>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <Text style={[type.caption, { color: colors.subtle, marginHorizontal: 12 }]}>or</Text>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                </View>
                <PrimaryButton
                  label="Continue with Google"
                  icon="logo-google"
                  variant="secondary"
                  disabled={busy}
                  onPress={() => promptGoogle()}
                />
                <Text onPress={() => navigation.navigate('Terms')} accessibilityRole="link" style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 12 }]}>
                  By continuing you agree to the Terms of Use and Privacy Policy.
                </Text>
              </>
            ) : null}

            <Pressable
              onPress={() => navigation.replace('Signup')}
              accessibilityRole="button"
              style={{ alignSelf: 'center', paddingVertical: 16, marginTop: 16 }}
              hitSlop={6}
            >
              <Text style={[type.body, { color: colors.subtle }]}>
                New here?{' '}
                <Text style={[type.button, { color: colors.text, textDecorationLine: 'underline' }]}>
                  Build your traveler
                </Text>
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
    marginBottom: 16,
  },
  crew: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 8,
    paddingLeft: 8,
    paddingRight: 16,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 16 },
  divider: { flex: 1, height: 1 },
});
