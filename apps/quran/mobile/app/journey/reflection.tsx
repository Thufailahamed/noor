import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import { naturalBreak } from '../../src/ads/service';
import { fonts, radius, spacing } from '@noor/design-system';
import { AYAH_COUNTS, QURAN_FONT, isValidAyah } from '@noor/quran-content';
import { randomUUID } from 'expo-crypto';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, TextInput, View } from 'react-native';
import { Chips, Note, Stepper, useDirection } from '../../src/kit';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { useTranslation } from '../../src/translations';
import { shareReflection } from '../../src/reader';
import { Button, Card, Loading, T, TextError, usePalette } from '../../src/ui';

const MAX = 5000;

export default withJourneyTheme(ReflectionEditor);

function ReflectionEditor() {
  const params = useLocalSearchParams<{
    id?: string;
    surah?: string;
    ayah?: string;
    source?: string;
  }>();
  const t = useT();
  const p = usePalette();
  const { align } = useDirection();
  const quran = useQuran();
  const translation = useTranslation();
  const existing = useStore((s) => (params.id ? s.reflections.find((r) => r.id === params.id) : undefined));
  const saveReflection = useStore((s) => s.saveReflection);
  const deleteReflection = useStore((s) => s.deleteReflection);

  const initialSurah = existing?.surah ?? (Number(params.surah) || 1);
  const initialAyah = existing?.ayah ?? (Number(params.ayah) || 1);
  const valid = isValidAyah(initialSurah, initialAyah);
  const [surah, setSurah] = useState(valid ? initialSurah : 1);
  const [ayah, setAyah] = useState(valid ? initialAyah : 1);
  const [text, setText] = useState(existing?.text ?? '');
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const id = useMemo(() => existing?.id ?? params.id ?? randomUUID(), [existing?.id, params.id]);

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const info = quran.data.surahs[surah - 1]!;
  const arabic = quran.data.verses[surah - 1]?.[ayah - 1];
  const meaning = translation.verses?.[surah - 1]?.[ayah - 1]?.text;
  const back = () => (router.canGoBack() ? router.back() : router.replace('/journey/reflections'));

  const save = () => {
    const body = text.trim();
    if (!body) return setError(t('reflectionEmptyText'));
    if (body.length > MAX) return setError(t('reflectionTooLong'));
    if (!isValidAyah(surah, ayah)) return setError(t('reflectionAyahInvalid'));
    saveReflection({ id, surah, ayah, text: body });
    back();
    // After the note is saved and the screen is leaving, never while writing.
    if (params.source !== 'immersive') naturalBreak();
  };

  const remove = () =>
    Alert.alert(t('reflectionDelete'), t('reflectionDeleteBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: () => {
          deleteReflection(id);
          back();
        },
      },
    ]);

  const addPrompt = (prompt: string) =>
    setText((current) => (current.trim() ? `${current.trimEnd()}\n\n${prompt}\n` : `${prompt}\n`));

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <JourneyPage
        illustration="create"
        eyebrow={`${info.nameSimple} · ${surah}:${ayah}`}
        title={existing ? t('reflectionEdit') : t('reflectionNew')}
        fallback="/journey/reflections"
      >
        <Card style={{ gap: spacing.sm }}>
          {arabic ? (
            <T
              variant="arabic"
              style={{
                fontFamily: QURAN_FONT.family,
                writingDirection: 'rtl',
                textAlign: 'right',
                color: p.primary,
                fontSize: 30,
                lineHeight: 64,
              }}
            >
              {arabic}
            </T>
          ) : null}
          {meaning ? (
            <T
              secondary
              style={{
                writingDirection: translation.entry?.direction,
                textAlign: translation.entry?.direction === 'rtl' ? 'right' : 'left',
              }}
            >
              {meaning}
            </T>
          ) : null}
          <View style={{ flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' }}>
            <Button quiet label={t('reflectionChange')} onPress={() => setChoosing((v) => !v)} />
            <Button
              quiet
              label={t('reflectionOpenAyah')}
              onPress={() => router.push(`/surah/${surah}?ayah=${ayah}`)}
            />
          </View>
        </Card>

        {choosing ? (
          <JourneyCard title={t('reflectionChange')}>
            <T variant="label" style={{ textAlign: align }}>
              {t('surah')}: {info.nameSimple}
            </T>
            <Stepper
              label={t('surah')}
              value={surah}
              min={1}
              max={114}
              onChange={(n) => {
                setSurah(n);
                setAyah((a) => Math.min(a, AYAH_COUNTS[n - 1]!));
              }}
            />
            <T variant="label" style={{ textAlign: align }}>
              {t('ayah')}
            </T>
            <Stepper
              label={t('ayah')}
              value={ayah}
              min={1}
              max={AYAH_COUNTS[surah - 1]!}
              step={1}
              onChange={setAyah}
            />
          </JourneyCard>
        ) : null}

        <Chips
          options={[t('reflectionPrompt1'), t('reflectionPrompt2'), t('reflectionPrompt3')].map((prompt) => ({
            key: prompt,
            label: prompt,
          }))}
          value={null}
          onChange={addPrompt}
        />

        <TextInput
          value={text}
          onChangeText={(v) => {
            setText(v);
            setError(null);
          }}
          multiline
          maxLength={MAX}
          placeholder={t('reflectionPlaceholder')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('reflectionPlaceholder')}
          textAlignVertical="top"
          style={[
            styles.input,
            {
              backgroundColor: p.surface,
              borderColor: error ? p.accent : p.border,
              color: p.text,
              textAlign: align,
            },
          ]}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <T
            variant="caption"
            color={error ? p.accent : p.textSecondary}
            style={{ fontFamily: error ? fonts.bold : fonts.medium }}
          >
            {error ?? ''}
          </T>
          <T variant="caption" secondary>
            {text.length}/{MAX}
          </T>
        </View>
        <Button tone="gold" icon="checkmark" label={t('save')} onPress={save} />
        {existing && arabic && text.trim() ? (
          <Button
            icon="share-social-outline"
            label={t('shareReflection')}
            onPress={() =>
              shareReflection({
                surah,
                ayah,
                surahName: info.nameSimple,
                arabic,
                meaning,
                reflection: text.trim(),
              })
            }
          />
        ) : null}
        {existing ? <Button quiet label={t('reflectionDelete')} onPress={remove} /> : null}
        <Note icon="cloud-outline">{t('reflectionSyncNote')}</Note>
      </JourneyPage>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 200,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    fontFamily: fonts.medium,
    fontSize: 16,
    lineHeight: 24,
  },
});
