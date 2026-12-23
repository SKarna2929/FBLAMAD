import { type ReactNode, useState } from 'react';
import { Text, View } from 'react-native';
import type { Ionicons } from '@expo/vector-icons';
import Animated from 'react-native-reanimated';

import type { ReportReason } from '@/models';
import { haptic } from '@/services/haptics';
import { errorMessage } from '@/services/me';
import { blockPerson, REPORT_REASONS, reportContent, type ReportTarget } from '@/services/safetyService';
import { toast } from '@/stores/toastStore';
import { riseIn, settleIn, slideIn } from '@/theme/motion';
import { useTheme } from '@/theme/theme';
import { GlowOrb } from './EmptyState';
import { InlineError } from './InlineError';
import { ListRow } from './ListRow';
import { PrimaryButton } from './PrimaryButton';
import { SettingSwitch } from './SettingSwitch';
import { Sheet } from './Sheet';
import { ValidatedInput } from './ValidatedInput';

export interface ContentAction {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
  /** Asks this first, inside the sheet (a second pop-up over a closing sheet can get lost on iPhone). */
  confirm?: string;
}

interface Props {
  target: ReportTarget;
  /** "message" or "post". */
  noun: string;
  authorName: string;
  mine: boolean;
  actions: ContentAction[];
  onClose: () => void;
}

type Step = { kind: 'menu' } | { kind: 'report' } | { kind: 'block' } | { kind: 'sent' } | { kind: 'confirm'; action: ContentAction };

/**
 * What a long press on a message or Story Board post opens: the caller's own actions (pin, delete)
 * and, for other people's content, Report and Block. Mount it only while something is selected.
 */
export function ContentActionsSheet({ target, noun, authorName, mine, actions, onClose }: Props) {
  const { colors, type } = useTheme();
  const [step, setStep] = useState<Step>({ kind: 'menu' });
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = (fn: () => void) => {
    try {
      fn();
      onClose();
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    }
  };

  const block = () =>
    run(() => {
      blockPerson(target.authorUid, authorName);
      toast(`${authorName} is blocked. Undo it in Profile → Blocked people.`);
    });

  const send = async () => {
    if (!reason) {
      setError('Choose a reason first.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await reportContent(target, reason, details);
      if (alsoBlock) blockPerson(target.authorUid, authorName);
      haptic.success();
      setStep({ kind: 'sent' });
    } catch (e) {
      setError(errorMessage(e));
      haptic.warn();
    } finally {
      setBusy(false);
    }
  };

  const title = step.kind === 'sent' ? 'Report sent' : step.kind === 'report' ? `Report ${noun}` : step.kind === 'block' ? `Block ${authorName}?` : step.kind === 'confirm' ? `${step.action.label}?` : mine ? `Your ${noun}` : `${authorName}’s ${noun}`;
  const footer =
    step.kind === 'report' ? (
      <PrimaryButton label="Send report" icon="flag-outline" onPress={send} busy={busy} />
    ) : step.kind === 'block' ? (
      <PrimaryButton label="Block" icon="ban-outline" variant="danger" onPress={block} />
    ) : step.kind === 'confirm' ? (
      <PrimaryButton label={step.action.label} variant={step.action.danger ? 'danger' : 'primary'} onPress={() => run(step.action.onPress)} />
    ) : step.kind === 'sent' ? (
      <PrimaryButton label="Done" onPress={onClose} />
    ) : undefined;

  return (
    <Sheet visible onClose={onClose} title={title} footer={footer}>
      {step.kind === 'menu' ? (
        <View style={{ marginHorizontal: -16 }}>
          {actions.map((a, i) => (
            <Animated.View key={a.label} entering={riseIn(80 + i * 50, 14)}>
            <ListRow icon={a.icon} label={a.label} danger={a.danger} onPress={() => (a.confirm ? setStep({ kind: 'confirm', action: a }) : run(a.onPress))} />
            </Animated.View>
          ))}
          {!mine ? (
            <Animated.View entering={riseIn(80 + actions.length * 50, 14)}>
              <ListRow icon="flag-outline" label={`Report this ${noun}`} onPress={() => setStep({ kind: 'report' })} />
              <ListRow icon="ban-outline" label={`Block ${authorName}`} danger onPress={() => setStep({ kind: 'block' })} />
            </Animated.View>
          ) : null}
        </View>
      ) : null}

      {step.kind === 'confirm' ? (
        <Moment icon={step.action.icon} danger={step.action.danger}>
          {step.action.confirm}
        </Moment>
      ) : null}

      {step.kind === 'sent' ? (
        <Moment icon="shield-checkmark-outline">
          Thank you for looking out for the crew. We’ll review it within 24 hours.{alsoBlock ? ` ${authorName} is blocked, too.` : ''}
        </Moment>
      ) : null}

      {step.kind === 'block' ? (
        <Moment icon="ban-outline" danger>
          You won’t see their messages or posts on any trip. They stay on the trip and aren’t told. You can unblock them in Profile.
        </Moment>
      ) : null}

      {step.kind === 'report' ? (
        <Animated.View entering={slideIn(1)}>
          <Text style={[type.bodySm, { color: colors.subtle, marginBottom: 8 }]}>The Atlas team gets a copy of this {noun}. {authorName} isn’t told who reported it.</Text>
          <View accessibilityRole="radiogroup" style={{ marginHorizontal: -16 }}>
            {REPORT_REASONS.map((r) => (
              <ListRow
                key={r.id}
                icon={reason === r.id ? 'radio-button-on' : 'radio-button-off'}
                label={r.label}
                sublabel={reason === r.id ? 'Selected' : undefined}
                right={<View />}
                onPress={() => {
                  setReason(r.id);
                  setError(null);
                  haptic.select();
                }}
              />
            ))}
          </View>
          <ValidatedInput label="Anything to add? (optional)" value={details} onChangeText={setDetails} multiline maxLength={500} placeholder="What should we know?" />
          <View style={{ marginHorizontal: -16, marginBottom: 12 }}>
            <SettingSwitch icon="ban-outline" title={`Also block ${authorName}`} body="Hide their messages and posts from you." value={alsoBlock} onChange={setAlsoBlock} />
          </View>
        </Animated.View>
      ) : null}

      {error ? <InlineError message={error} /> : null}
    </Sheet>
  );
}

/** One thing to read, led by the glowing orb: a confirmation or a thank-you. */
function Moment({ icon, danger, children }: { icon: keyof typeof Ionicons.glyphMap; danger?: boolean; children: ReactNode }) {
  const { colors, type } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingBottom: 12 }}>
      <Animated.View entering={settleIn()}>
        <GlowOrb icon={icon} danger={danger} />
      </Animated.View>
      <Animated.View entering={riseIn(100)}>
        <Text style={[type.body, { color: colors.text, textAlign: 'center', marginTop: 16 }]}>{children}</Text>
      </Animated.View>
    </View>
  );
}
