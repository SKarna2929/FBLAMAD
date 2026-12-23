import { useCallback, useEffect, useState } from 'react';
import {
  AccessibilityInfo,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import { AmbientBackground } from '@/components/AmbientBackground';
import { Avatar } from '@/components/Avatar';
import { AvatarBuilder } from '@/components/AvatarBuilder';
import { Confetti } from '@/components/Confetti';
import { IconButton } from '@/components/IconButton';
import { InlineError } from '@/components/InlineError';
import { PassportCard } from '@/components/PassportCard';
import { PrimaryButton } from '@/components/PrimaryButton';
import { CtaBar } from '@/components/Screen';
import { StepProgress } from '@/components/StepProgress';
import { ValidatedInput } from '@/components/ValidatedInput';
import { VibePicker } from '@/components/VibePicker';
import { createRng, randomAvatar } from '@/logic/avatar';
import { VIBES, vibeFor } from '@/logic/vibes';
import type { AvatarConfig, TravelerProfile, TravelPace, TravelVibeId } from '@/models';
import type { RootScreenProps } from '@/navigation/types';
import { haptic } from '@/services/haptics';
import { NAME_MAX, PasswordStrength, Validator } from '@/services/validator';
import { useTourStore } from '@/stores/tourStore';
import { useAuthStore } from '@/stores/authStore';
import { useProfileStore } from '@/stores/profileStore';
import { riseIn, settleIn, slideIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';

const STEPS = ['Look', 'Name', 'Vibe', 'Passport'] as const;
const VIBE_IDS = VIBES.map((v) => v.id);

const COPY = [
  { title: 'Design your traveler', subtitle: 'Tap a style to try it on, or shuffle for a surprise.' },
  { title: 'What should the crew call you?', subtitle: 'This is how you’ll show up on shared trips.' },
  { title: 'What’s your travel vibe?', subtitle: 'Your picks seed your Swipe to Shape deck.' },
  { title: 'Lock in your passport', subtitle: 'Last step — create the sign-in for your traveler.' },
];

const MUST_AGREE = 'Please agree to the Terms of Use and Privacy Policy first.';

const CTA = ['Looks good', 'That’s me', 'Next: passport', 'Create my passport'];

export default function SignupScreen({ navigation }: RootScreenProps<'Signup'>) {
  const { colors, type } = useTheme();
  const { height } = useWindowDimensions();

  const [step, setStep] = useState(0); // 4 = celebration
  const [dir, setDir] = useState<1 | -1>(1);
  const [avatar, setAvatar] = useState<AvatarConfig>(() => randomAvatar(createRng(Date.now())));
  const [name, setName] = useState('');
  const [vibes, setVibes] = useState<TravelVibeId[]>([]);
  const [pace, setPace] = useState<TravelPace>('balanced');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [profile, setProfile] = useState<TravelerProfile | null>(null);

  const busy = useAuthStore((s) => s.busy);
  const error = useAuthStore((s) => s.error);
  const mode = useAuthStore((s) => s.mode);
  const signUp = useAuthStore((s) => s.signUp);
  const clearError = useAuthStore((s) => s.clearError);
  const setDeferEntry = useAuthStore((s) => s.setDeferEntry);
  const createProfile = useProfileStore((s) => s.createProfile);

  const nameError = Validator.displayName(name);
  const vibesError = Validator.vibes(vibes, VIBE_IDS);
  const accountError = Validator.email(email) ?? Validator.password(password) ?? (agreed ? null : MUST_AGREE);
  const stepError = [null, nameError, vibesError, accountError][step] ?? null;

  const go = useCallback(
    (to: number) => {
      setDir(to > step ? 1 : -1);
      setShowErrors(false);
      clearError();
      setStep(to);
    },
    [step, clearError],
  );

  const enter = useCallback(() => setDeferEntry(false), [setDeferEntry]);

  useEffect(() => {
    if (step < 4) AccessibilityInfo.announceForAccessibility(`Step ${step + 1} of 4: ${STEPS[step]}`);
  }, [step]);

  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (step === 4) {
          enter();
          return true;
        }
        if (step > 0) {
          go(step - 1);
          return true;
        }
        return false;
      });
      return () => sub.remove();
    }, [step, go, enter]),
  );

  const back = () => (step === 0 ? navigation.goBack() : go(step - 1));

  const next = async () => {
    if (stepError) {
      setShowErrors(true);
      haptic.warn();
      return;
    }
    if (step < 3) return go(step + 1);

    // Stay on this screen after the account exists so the celebration can play.
    setDeferEntry(true);
    const user = await signUp(Validator.sanitize(email), password, Validator.sanitize(name));
    if (!user) {
      setDeferEntry(false);
      haptic.warn();
      return;
    }
    // A brand-new account gets the guided tour once it reaches the app.
    useTourStore.getState().queueIntro(user.uid);
    const created = await createProfile(user, { avatar, vibes, pace });
    setProfile(created);
    haptic.success();
    go(4);
  };

  if (step === 4 && profile) return <Celebration profile={profile} onEnter={enter} />;

  const stageSize = Math.round(Math.max(128, Math.min(184, height * 0.2)));
  const entering = slideIn(dir > 0 ? 1 : -1);

  const cta = (
    <CtaBar>
      <PrimaryButton
        label={CTA[step]}
        trailingIcon={step < 3 ? 'arrow-forward' : 'sparkles'}
        busy={busy}
        onPress={next}
        accessibilityHint={stepError && step > 0 ? stepError : undefined}
      />
    </CtaBar>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="top" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View style={styles.topBar}>
          <IconButton icon="arrow-back" accessibilityLabel={step === 0 ? 'Back to welcome' : 'Previous step'} onPress={back} size={44} />
          <View style={{ flex: 1, marginHorizontal: 16 }}>
            <StepProgress step={step} total={4} labels={[...STEPS]} />
          </View>
          <Text style={[type.label, { color: colors.subtle, minWidth: 34, textAlign: 'right' }]}>
            {step + 1}/4
          </Text>
        </View>

        <Animated.View key={`h${step}`} entering={entering} style={styles.header}>
          <Text style={[type.overline, { color: colors.accentText }]}>
            Step {step + 1} · {STEPS[step]}
          </Text>
          <Text accessibilityRole="header" style={[type.h1, { color: colors.text, marginTop: 8 }]}>
            {COPY[step].title}
          </Text>
          <Text style={[type.bodySm, { color: colors.subtle, marginTop: 4 }]}>{COPY[step].subtitle}</Text>
        </Animated.View>

        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
          <Animated.View key={`b${step}`} entering={entering} style={{ flex: 1 }}>
            {step === 0 ? (
              <AvatarBuilder value={avatar} onChange={setAvatar} stageSize={stageSize} footer={cta} />
            ) : (
              <>
                <ScrollView
                  style={{ flex: 1 }}
                  contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}
                >
                  {step === 1 ? (
                    <NameStep avatar={avatar} name={name} onChangeName={setName} showErrors={showErrors} onSubmit={next} />
                  ) : null}
                  {step === 2 ? (
                    <>
                      {showErrors && vibesError ? <InlineError message={vibesError} /> : null}
                      <VibePicker vibes={vibes} onChangeVibes={setVibes} pace={pace} onChangePace={setPace} />
                    </>
                  ) : null}
                  {step === 3 ? (
                    <AccountStep
                      avatar={avatar}
                      name={name}
                      vibes={vibes}
                      email={email}
                      password={password}
                      onChangeEmail={setEmail}
                      onChangePassword={setPassword}
                      agreed={agreed}
                      onChangeAgreed={setAgreed}
                      onOpen={(doc) => navigation.navigate(doc)}
                      showErrors={showErrors}
                      error={error}
                      demo={mode === 'demo'}
                      onSubmit={next}
                      onSignIn={() => navigation.replace('Login')}
                    />
                  ) : null}
                </ScrollView>
                {cta}
              </>
            )}
          </Animated.View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

/* ───────────────────────────── Step 2 · Name ───────────────────────────── */

function NameStep({
  avatar,
  name,
  onChangeName,
  showErrors,
  onSubmit,
}: {
  avatar: AvatarConfig;
  name: string;
  onChangeName: (v: string) => void;
  showErrors: boolean;
  onSubmit: () => void;
}) {
  const { colors, type, shadows } = useTheme();
  const shown = name.trim();

  return (
    <View>
      <View style={{ alignItems: 'center', marginTop: 8, marginBottom: 24 }}>
        <Avatar config={avatar} size={148} ring={colors.accent} />
        <View
          accessible
          accessibilityLabel={shown ? `Name tag: ${shown}` : 'Blank name tag'}
          style={[styles.nameTag, { boxShadow: shadows.card }]}
        >
          <View style={styles.nameTagBand}>
            <Text style={[type.overline, { color: '#FFFFFF', letterSpacing: 2.4 }]}>Hello</Text>
            <Text style={[type.caption, { color: '#FFFFFF' }]}>my name is</Text>
          </View>
          <Text
            style={[type.h1, { color: shown ? '#111214' : '#9AA3B5', paddingVertical: 12, paddingHorizontal: 16, textAlign: 'center' }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {shown || 'Your name'}
          </Text>
        </View>
      </View>

      <ValidatedInput
        label="Your name"
        icon="person-outline"
        value={name}
        onChangeText={onChangeName}
        validator={Validator.displayName}
        showErrors={showErrors}
        placeholder="e.g. Maya"
        autoCapitalize="words"
        autoComplete="given-name"
        textContentType="givenName"
        maxLength={NAME_MAX}
        returnKeyType="next"
        onSubmitEditing={onSubmit}
        autoFocus
        hint={`${shown.length}/${NAME_MAX} · letters, spaces, apostrophes or hyphens`}
      />
    </View>
  );
}

/* ───────────────────────────── Step 4 · Passport ───────────────────────────── */

function AccountStep({
  avatar,
  name,
  vibes,
  email,
  password,
  onChangeEmail,
  onChangePassword,
  agreed,
  onChangeAgreed,
  onOpen,
  showErrors,
  error,
  demo,
  onSubmit,
  onSignIn,
}: {
  avatar: AvatarConfig;
  name: string;
  vibes: TravelVibeId[];
  email: string;
  password: string;
  onChangeEmail: (v: string) => void;
  onChangePassword: (v: string) => void;
  agreed: boolean;
  onChangeAgreed: (v: boolean) => void;
  onOpen: (doc: 'Terms' | 'PrivacyPolicy') => void;
  showErrors: boolean;
  error: string | null;
  demo: boolean;
  onSubmit: () => void;
  onSignIn: () => void;
}) {
  const { colors, type, radii, isDark } = useTheme();
  const strength = Validator.passwordStrength(password);

  return (
    <View>
      <View
        style={[
          styles.miniPass,
          {
            backgroundColor: colors.surface,
            borderRadius: radii.xl,
            borderColor: isDark ? 'rgba(255,255,255,0.06)' : colors.border,
          },
        ]}
      >
        <Avatar config={avatar} size={58} framing="head" accessibilityLabel="" />
        <View style={{ flex: 1, marginLeft: 16 }}>
          <Text style={[type.h3, { color: colors.text }]} numberOfLines={1}>
            {name.trim()}
          </Text>
          <Text style={[type.caption, { color: colors.subtle, marginTop: 2 }]} numberOfLines={1}>
            {vibes.map((v) => `${vibeFor(v)?.emoji} ${vibeFor(v)?.label}`).join('  ·  ')}
          </Text>
        </View>
        <View style={[styles.passTag, { backgroundColor: colors.accentSoft }]}>
          <Text style={[type.caption, { color: colors.accentText }]}>Pass</Text>
        </View>
      </View>

      <ValidatedInput
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={onChangeEmail}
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
        onChangeText={onChangePassword}
        validator={Validator.password}
        showErrors={showErrors}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        hint="8+ characters with at least one letter and one number"
        footer={password.length > 0 ? <StrengthMeter strength={strength} /> : null}
      />

      <Pressable
        onPress={() => onChangeAgreed(!agreed)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: agreed }}
        aria-checked={agreed}
        accessibilityLabel="I’m 13 or older and agree to the Terms of Use and Privacy Policy"
        style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingVertical: 8 }}
      >
        <Animated.View key={agreed ? 'on' : 'off'} entering={settleIn(0, 200)}>
          <Ionicons name={agreed ? 'checkbox' : 'square-outline'} size={26} color={agreed ? colors.accentText : showErrors ? colors.danger : colors.text} />
        </Animated.View>
        <Text style={[type.bodySm, { color: colors.text, flex: 1, marginLeft: 12 }]}>I’m 13 or older and agree to the Terms of Use, including no abusive or objectionable content, and the Privacy Policy.</Text>
      </Pressable>
      <View style={{ flexDirection: 'row', gap: 24, marginLeft: 38, marginBottom: 8 }}>
        {([['Terms', 'Read the terms'], ['PrivacyPolicy', 'Privacy Policy']] as const).map(([doc, label]) => (
          <Pressable key={doc} onPress={() => onOpen(doc)} accessibilityRole="link" hitSlop={8} style={{ paddingVertical: 8 }}>
            <Text style={[type.label, { color: colors.text, textDecorationLine: 'underline' }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {showErrors && !agreed ? <InlineError message={MUST_AGREE} /> : null}

      {error ? <InlineError message={error} /> : null}
      {demo ? (
        <InlineError tone="info" message="Demo mode: your account is stored only on this device." />
      ) : null}

      <Pressable onPress={onSignIn} accessibilityRole="button" style={{ alignSelf: 'center', padding: 12 }} hitSlop={6}>
        <Text style={[type.bodySm, { color: colors.subtle }]}>
          Already have a passport? <Text style={[type.label, { color: colors.text, textDecorationLine: 'underline' }]}>Sign in</Text>
        </Text>
      </Pressable>
    </View>
  );
}

function StrengthMeter({ strength }: { strength: PasswordStrength }) {
  const { colors, type } = useTheme();
  const tone =
    strength.score <= 1 ? colors.danger : strength.score === 2 ? colors.warning : colors.success;
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={`Password strength: ${strength.label}`}
      style={styles.meterRow}
    >
      {[1, 2, 3, 4].map((i) => (
        <View
          key={i}
          style={[styles.meterBar, { backgroundColor: i <= Math.max(1, strength.score) ? tone : colors.border }]}
        />
      ))}
      <Text style={[type.caption, { color: tone, marginLeft: 8, minWidth: 64, textAlign: 'right' }]}>
        {strength.label}
      </Text>
    </View>
  );
}

/* ───────────────────────────── Celebration ───────────────────────────── */

function Celebration({ profile, onEnter }: { profile: TravelerProfile; onEnter: () => void }) {
  const { colors, type } = useTheme();
  const first = profile.displayName.split(/\s+/)[0];

  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(`Passport issued. Welcome aboard, ${first}!`);
  }, [first]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <AmbientBackground variant="center" />
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <Animated.View entering={riseIn()}>
            <Text style={[type.overline, { color: colors.accentText }]}>Passport issued ✦</Text>
            <Text accessibilityRole="header" style={[type.display, { color: colors.text, marginTop: 8 }]}>
              Welcome aboard,{'\n'}
              {first}! 🎉
            </Text>
            <Text style={[type.body, { color: colors.subtle, marginTop: 8 }]}>
              Your traveler pass is ready. Next up: start a trip and invite your crew.
            </Text>
          </Animated.View>
          <Animated.View
            entering={settleIn(180)}
            style={{ marginTop: 24, transform: [{ rotate: '-1.5deg' }] }}
          >
            <PassportCard profile={profile} />
          </Animated.View>
        </ScrollView>
        <CtaBar>
          <PrimaryButton label="Start exploring" variant="accent" trailingIcon="arrow-forward" onPress={onEnter} />
          <Text style={[type.caption, { color: colors.subtle, textAlign: 'center', marginTop: 12 }]}>
            Change your look anytime from the Profile tab.
          </Text>
        </CtaBar>
      </SafeAreaView>
      <Confetti seed={profile.uid} />
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, paddingTop: 8 },
  header: { paddingHorizontal: 24, paddingTop: 16, paddingBottom: 12 },
  nameTag: {
    marginTop: -24,
    minWidth: 220,
    maxWidth: 300,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
    transform: [{ rotate: '-4deg' }],
  },
  nameTagBand: { backgroundColor: '#111214', alignItems: 'center', paddingVertical: 8 },
  miniPass: { flexDirection: 'row', alignItems: 'center', padding: 16, marginBottom: 16, borderWidth: 1 },
  passTag: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, marginHorizontal: 4 },
  meterBar: { flex: 1, height: 5, borderRadius: 3 },
});
