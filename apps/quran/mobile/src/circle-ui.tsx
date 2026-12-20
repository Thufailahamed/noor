/** Pieces shared by the circle screens. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { type ComponentProps } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { initials, type JuzState } from './circle-logic';
import { CircleError, type CircleFailure } from './circles';
import type { StringKey } from './i18n';
import { DARK_INK, Note, useDirection } from './kit';
import { useT } from './store';
import { Button, T, goldBackground, usePalette } from './ui';

const ERRORS: Record<CircleFailure, StringKey> = {
  not_configured: 'accountUnavailable',
  offline: 'circleErrorOffline',
  wrong: 'circleErrorExpired',
  taken: 'circleErrorTaken',
  busy: 'circleErrorBusy',
  invalid: 'circleErrorInvalid',
  expired: 'circleErrorExpired',
  failed: 'circleErrorFailed',
  not_found: 'circleErrorNotFound',
  full: 'circleErrorFull',
  limit: 'circleErrorLimit',
  owner_only: 'circleErrorOwner',
  day: 'circleErrorInvalid',
};

export const circleErrorKey = (error: unknown): StringKey => ERRORS[error instanceof CircleError ? error.reason : 'failed'];

export function ErrorLine({ error }: { error: unknown }) {
  const t = useT();
  const p = usePalette();
  if (!error) return null;
  return (
    <T variant="caption" color={p.accent} accessibilityRole="alert" style={{ textAlign: 'center' }}>
      {t(circleErrorKey(error))}
    </T>
  );
}

/** Uncontrolled, like the account screen's fields: a controlled field can drop letters typed quickly. */
export function Field(props: ComponentProps<typeof TextInput> & { label: string; hint?: string }) {
  const p = usePalette();
  const { align } = useDirection();
  const { label, hint, ...input } = props;
  return (
    <View style={{ gap: 6 }}>
      <T variant="label" style={{ textAlign: align }}>
        {label}
      </T>
      <TextInput
        {...input}
        placeholderTextColor={p.textSecondary}
        accessibilityLabel={label}
        style={[styles.field, { color: p.text, backgroundColor: p.surfaceMuted, borderColor: p.border, textAlign: align }, input.style]}
      />
      {hint ? (
        <T variant="caption" secondary style={{ textAlign: align }}>
          {hint}
        </T>
      ) : null}
    </View>
  );
}

export function SignInPrompt() {
  const t = useT();
  return (
    <View style={{ gap: spacing.md }}>
      <Note icon="person-circle-outline">{t('circlesSignIn')}</Note>
      <Button tone="gold" icon="log-in-outline" label={t('circlesSignInButton')} onPress={() => router.push('/account')} />
    </View>
  );
}

/** One of the 30 juz: its number, and who has it. */
export function JuzTile({
  juz,
  state,
  holder,
  onPress,
  size,
}: {
  juz: number;
  state: JuzState;
  holder?: string;
  onPress: () => void;
  size: number;
}) {
  const p = usePalette();
  const t = useT();
  const done = state === 'done' || state === 'mine-done';
  const mine = state === 'mine' || state === 'mine-done';
  const label = `${t('circleJuzSheet').replace('{n}', String(juz))}${holder ? `, ${holder}` : ''}, ${t(
    done ? 'circleLegendDone' : state === 'free' ? 'circleLegendFree' : mine ? 'circleLegendMine' : 'circleLegendTaken',
  )}`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.tile,
        { width: size, height: size + 8 },
        done
          ? { backgroundImage: goldBackground, borderColor: 'transparent' }
          : state === 'free'
            ? { backgroundColor: p.surface, borderColor: p.border, borderStyle: 'dashed' }
            : { backgroundColor: mine ? `${p.accent}22` : p.surfaceMuted, borderColor: mine ? p.accent : p.border },
        pressed && { opacity: 0.75 },
      ]}
    >
      <T style={{ fontFamily: fonts.extrabold, fontSize: 17, lineHeight: 21 }} color={done ? DARK_INK : p.text}>
        {juz}
      </T>
      {done ? (
        <Ionicons name="checkmark-circle" size={14} color={DARK_INK} />
      ) : holder ? (
        <T style={{ fontFamily: fonts.bold, fontSize: 10, lineHeight: 13 }} color={mine ? p.accent : p.textSecondary} numberOfLines={1}>
          {initials(holder)}
        </T>
      ) : (
        <View style={{ height: 13 }} />
      )}
    </Pressable>
  );
}

export function Legend() {
  const t = useT();
  const p = usePalette();
  const { row } = useDirection();
  const item = (key: StringKey, style: object) => (
    <View key={key} style={{ flexDirection: row, alignItems: 'center', gap: 6 }}>
      <View style={[{ width: 12, height: 12, borderRadius: 4, borderWidth: 1 }, style]} />
      <T variant="caption" secondary>
        {t(key)}
      </T>
    </View>
  );
  return (
    <View style={{ flexDirection: row, flexWrap: 'wrap', gap: spacing.md }}>
      {item('circleLegendFree', { borderColor: p.border, borderStyle: 'dashed', backgroundColor: p.surface })}
      {item('circleLegendTaken', { borderColor: p.border, backgroundColor: p.surfaceMuted })}
      {item('circleLegendMine', { borderColor: p.accent, backgroundColor: `${p.accent}22` })}
      {item('circleLegendDone', { borderColor: 'transparent', backgroundImage: goldBackground })}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: fonts.medium,
    fontSize: 16,
  },
  tile: {
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
});
