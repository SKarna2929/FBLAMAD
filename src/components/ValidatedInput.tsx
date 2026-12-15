import { forwardRef, ReactNode, useState } from 'react';
import {
  KeyboardTypeOptions,
  Pressable,
  ReturnKeyTypeOptions,
  StyleSheet,
  Text,
  TextInput,
  TextInputInstance,
  TextInputProps,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '@/theme/theme';

interface Props {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  validator?: (v: string) => string | null;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoComplete?: TextInputProps['autoComplete'];
  textContentType?: TextInputProps['textContentType'];
  /** Grows to several lines (notes, captions). */
  multiline?: boolean;
  returnKeyType?: ReturnKeyTypeOptions;
  onSubmitEditing?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  maxLength?: number;
  autoFocus?: boolean;
  /** Helper text shown under the field while there's no error. */
  hint?: string;
  /** Show the validation error even if the field hasn't been touched (e.g. after submit). */
  showErrors?: boolean;
  /** Extra content under the field (e.g. a strength meter). */
  footer?: ReactNode;
  /** Hide the visible label (still spoken) when a screen title already names the field. */
  hideLabel?: boolean;
}

/**
 * Bubbly text field with live validation. Errors are announced politely by screen readers
 * and paired with an icon so they don't rely on color.
 */
export const ValidatedInput = forwardRef<TextInputInstance, Props>(function ValidatedInput(
  {
    label,
    value,
    onChangeText,
    validator,
    placeholder,
    keyboardType = 'default',
    secureTextEntry = false,
    autoCapitalize = 'sentences',
    autoComplete,
    textContentType,
    returnKeyType = 'next',
    onSubmitEditing,
    icon,
    maxLength = 120,
    autoFocus,
    hint,
    showErrors = false,
    footer,
    hideLabel = false,
    multiline = false,
  },
  ref,
) {
  const { colors, type, radii, isDark } = useTheme();
  const [touched, setTouched] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(secureTextEntry);
  const error = (touched || showErrors) && validator ? validator(value) : null;

  const focusColor = colors.accent;
  const borderColor = error ? colors.danger : focused ? focusColor : colors.border;
  const glow = focused
    ? error
      ? '0px 0px 0px 4px rgba(255,107,107,0.18)'
      : isDark
        ? '0px 0px 0px 4px rgba(28,29,33,0.08)'
        : '0px 0px 0px 4px rgba(22,20,26,0.08)'
    : undefined;

  return (
    <View style={{ marginBottom: 16 }}>
      {hideLabel ? null : (
        <Text style={[type.label, { color: colors.subtle, marginBottom: 8, marginLeft: 4 }]}>{label}</Text>
      )}
      <View
        style={[
          styles.row,
          {
            backgroundColor: colors.surface,
            borderColor,
            borderRadius: radii.lg,
            boxShadow: glow,
          },
        ]}
      >
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={focused ? focusColor : colors.subtle}
            style={{ marginRight: 12 }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          />
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={hint ?? placeholder}
          value={value}
          onChangeText={(t) => {
            onChangeText(t);
            if (!touched && t.length > 0) setTouched(true);
          }}
          onFocus={() => setFocused(true)}
          onBlur={() => {
            setFocused(false);
            setTouched(true);
          }}
          placeholder={placeholder}
          placeholderTextColor={colors.subtle}
          keyboardType={keyboardType}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          secureTextEntry={hidden}
          autoCapitalize={autoCapitalize}
          autoComplete={autoComplete}
          textContentType={textContentType}
          autoCorrect={false}
          returnKeyType={returnKeyType}
          onSubmitEditing={onSubmitEditing}
          maxLength={maxLength}
          autoFocus={autoFocus}
          multiline={multiline}
          textAlignVertical={multiline ? 'top' : 'center'}
          selectionColor={colors.accent}
          style={[styles.input, type.body, { color: colors.text }, multiline && { minHeight: 96, paddingTop: 16 }]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            onPress={() => setHidden((h) => !h)}
            hitSlop={12}
            style={styles.eye}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.subtle} />
          </Pressable>
        ) : null}
      </View>
      {footer}
      {error ? (
        <View accessible accessibilityLiveRegion="polite" style={styles.messageRow}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} style={{ marginRight: 8 }} />
          <Text style={[type.caption, { color: colors.danger, flex: 1 }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[type.caption, { color: colors.subtle, marginTop: 8, marginLeft: 4 }]}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    paddingHorizontal: 16,
    minHeight: 58,
  },
  input: { flex: 1, paddingVertical: 16, outlineStyle: 'none' } as object,
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  messageRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8, marginLeft: 4 },
});
