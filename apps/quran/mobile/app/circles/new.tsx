import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { ramadanPhase } from '@noor/lifestyle';
import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { CircleKind } from '../../src/circle-logic';
import { CircleError, createCircle } from '../../src/circles';
import { ErrorLine, Field, SignInPrompt } from '../../src/circle-ui';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Note, useDirection } from '../../src/kit';
import { usePlaceToday, useRamadan } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { Button, T, usePalette } from '../../src/ui';

export default withJourneyTheme(NewCircle);

function NewCircle() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const params = useLocalSearchParams<{ kind?: string }>();
  const account = useStore((s) => s.account);
  const language = useStore((s) => s.language);
  const savedName = useStore((s) => s.circleName);
  const today = usePlaceToday();
  const ramadan = useRamadan(today);
  const ramadanAvailable = ramadanPhase(ramadan, today).phase !== 'after';
  const [kind, setKind] = useState<CircleKind>(
    params.kind === 'ramadan' && ramadanAvailable ? 'ramadan' : 'khatam',
  );
  const name = useRef('');
  const displayName = useRef(savedName);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const defaultName =
    kind === 'ramadan' ? fill(t('circleNameRamadan'), { year: ramadan.year }) : t('circleNameKhatam');

  const create = async () => {
    const chosen = name.current.trim() || defaultName;
    const me = displayName.current.trim();
    if (!me) return setError(new CircleError('invalid'));
    setBusy(true);
    setError(null);
    try {
      const detail = await createCircle(
        kind === 'ramadan'
          ? {
              kind,
              name: chosen,
              displayName: me,
              hijriYear: ramadan.year,
              startDay: ramadan.start,
              endDay: ramadan.end,
            }
          : { kind, name: chosen, displayName: me },
      );
      router.replace({ pathname: '/circles/[id]', params: { id: detail.circle.id, created: '1' } });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  if (!account) {
    return (
      <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circlesCreate')} fallback="/circles">
        <SignInPrompt />
      </JourneyPage>
    );
  }

  const option = (
    key: CircleKind,
    icon: 'people-outline' | 'moon-outline',
    title: string,
    body: string,
    disabled = false,
  ) => {
    const selected = kind === key;
    return (
      <Pressable
        key={key}
        disabled={disabled}
        onPress={() => setKind(key)}
        accessibilityRole="radio"
        accessibilityState={{ selected, disabled }}
        style={({ pressed }) => [
          styles.option,
          { flexDirection: row, backgroundColor: p.surface, borderColor: selected ? p.accent : p.border },
          selected && { backgroundColor: `${p.accent}12` },
          disabled && { opacity: 0.5 },
          pressed && { opacity: 0.8 },
        ]}
      >
        <View style={[styles.optionIcon, { backgroundColor: selected ? p.accentSoft : p.surfaceMuted }]}>
          <Ionicons name={icon} size={20} color={selected ? '#1A1307' : p.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="label" style={{ textAlign: align }}>
            {title}
          </T>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {body}
          </T>
        </View>
        <Ionicons
          name={selected ? 'radio-button-on' : 'radio-button-off'}
          size={20}
          color={selected ? p.accent : p.textSecondary}
        />
      </Pressable>
    );
  };

  return (
    <JourneyPage illustration="people" eyebrow={t('circles')} title={t('circlesCreate')} fallback="/circles">
      <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
        {option('khatam', 'people-outline', t('circleKhatam'), t('circleKhatamBody'))}
        {option('ramadan', 'moon-outline', t('circleRamadan'), t('circleRamadanBody'), !ramadanAvailable)}
      </View>
      {kind === 'ramadan' ? (
        <Note icon="moon-outline">
          {fill(t('circleRamadanDates'), {
            year: ramadan.year,
            from: formatDay(ramadan.start, language),
            to: formatDay(ramadan.end, language),
          })}
        </Note>
      ) : null}
      {!ramadanAvailable ? <Note>{t('circleRamadanOver')}</Note> : null}

      <Field
        key={`name-${kind}`}
        label={t('circleName')}
        placeholder={defaultName}
        maxLength={60}
        onChangeText={(v) => (name.current = v)}
        returnKeyType="next"
      />
      <Field
        label={t('circleYourName')}
        hint={t('circleYourNameHint')}
        defaultValue={savedName}
        maxLength={40}
        autoComplete="name"
        textContentType="nickname"
        onChangeText={(v) => (displayName.current = v)}
        onSubmitEditing={(e) => {
          displayName.current = e.nativeEvent.text;
          void create();
        }}
        returnKeyType="done"
      />
      <ErrorLine error={error} />
      <Button
        tone="gold"
        icon={busy ? undefined : 'checkmark'}
        label={busy ? '…' : t('circleCreateButton')}
        onPress={() => (busy ? undefined : void create())}
      />
      <T variant="caption" secondary style={{ textAlign: 'center', fontFamily: fonts.medium }}>
        {t('circleInviteBody')}
      </T>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  option: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
  },
  optionIcon: { width: 42, height: 42, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});
