import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { deleteRecitations, downloadRecitation, recitationKey } from './audio';
import type { StringKey } from './i18n';
import { REPEAT_TIMES, SLEEP_MINUTES, type SleepChoice, type useRecitation } from './recitation';
import { Segmented, Sheet } from './reader-ui';
import { useStore, useT } from './store';
import { DownloadError, type DownloadFailure } from './translations';
import { T, usePalette } from './ui';

const ERRORS: Record<DownloadFailure, StringKey> = {
  not_configured: 'audioNotConfigured',
  offline: 'audioFailed',
  unavailable: 'audioUnavailable',
  corrupt: 'audioFailed',
  storage: 'errorStorage',
};

export function PlayerBar({
  recitation,
  surah,
  ayahCount,
}: {
  recitation: ReturnType<typeof useRecitation>;
  surah: number;
  ayahCount: number;
}) {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const reciter = useStore((s) => s.reciter);
  const key = reciter ? recitationKey(reciter.id, surah) : '';
  const saved = useStore((s) => Boolean(s.recitations[key]));
  const [downloading, setDownloading] = useState(false);
  const [downloadFailure, setDownloadFailure] = useState<DownloadFailure | null>(null);
  const [repeatOpen, setRepeatOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const { ayah, loading, playing, timed } = recitation;
  const failure = recitation.failure ?? downloadFailure;

  if (!reciter || !recitation.active) return null;

  const download = async () => {
    setDownloading(true);
    setDownloadFailure(null);
    try {
      await downloadRecitation(reciter, surah);
    } catch (error) {
      setDownloadFailure(error instanceof DownloadError ? error.reason : 'storage');
    } finally {
      setDownloading(false);
    }
  };

  const button = (
    icon: React.ComponentProps<typeof Ionicons>['name'],
    label: string,
    onPress: () => void,
    options: { disabled?: boolean; on?: boolean } = {},
  ) => (
    <Pressable
      onPress={onPress}
      disabled={options.disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: options.disabled, selected: options.on }}
      hitSlop={6}
      style={[styles.button, options.disabled && { opacity: 0.35 }]}
    >
      <Ionicons name={icon} size={22} color={options.on ? p.accent : p.text} />
    </Pressable>
  );

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: p.surface,
          borderTopColor: p.border,
          paddingBottom: insets.bottom + 8,
        },
      ]}
    >
      {failure ? (
        <T variant="caption" color={p.accent} accessibilityRole="alert" style={{ textAlign: 'center' }}>
          {t(ERRORS[failure])}
        </T>
      ) : recitation.loop ? (
        <T variant="caption" color={p.accent} style={{ textAlign: 'center', fontFamily: fonts.semibold }}>
          {t('repeating')} {surah}:{recitation.loop.from}
          {recitation.loop.to !== recitation.loop.from ? `–${recitation.loop.to}` : ''}
          {recitation.loop.times ? ` · ${Math.min(recitation.loop.count + 1, recitation.loop.times)}/${recitation.loop.times}` : ' · ∞'}
        </T>
      ) : recitation.loaded && !timed && !loading ? (
        <T variant="caption" secondary style={{ textAlign: 'center' }}>
          {t('noTimings')}
        </T>
      ) : null}
      <View style={styles.row}>
        <Pressable
          onPress={recitation.cycleRate}
          accessibilityRole="button"
          accessibilityLabel={`${t('speed')} ${recitation.rate}×`}
          style={styles.button}
        >
          <T variant="caption" style={{ fontFamily: fonts.bold }}>
            {recitation.rate}×
          </T>
        </Pressable>
        {button('play-skip-back', t('previousAyah'), () => void recitation.play(ayah! - 1), {
          disabled: ayah === null || ayah <= 1,
        })}
        <Pressable
          onPress={recitation.toggle}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel={t(playing ? 'pause' : 'play')}
          style={[styles.main, { backgroundColor: p.accent }]}
        >
          {loading ? <ActivityIndicator color="#1A1307" /> : <Ionicons name={playing ? 'pause' : 'play'} size={24} color="#1A1307" />}
        </Pressable>
        {button('play-skip-forward', t('nextAyah'), () => void recitation.play(ayah! + 1), {
          disabled: ayah === null || ayah >= ayahCount,
        })}
        {button('repeat', t('repeat'), () => setRepeatOpen(true), {
          disabled: !timed,
          on: recitation.repeating,
        })}
        {downloading ? (
          <View style={styles.button} accessibilityLabel={t('downloading')}>
            <ActivityIndicator color={p.accent} />
          </View>
        ) : saved ? (
          button('checkmark-circle', t('deleteDownload'), () => deleteRecitations([key]), { on: true })
        ) : (
          button('download-outline', t('downloadSurah'), () => void download())
        )}
      </View>
      <View style={styles.row}>
        <Pressable
          onPress={() => router.push('/reciters')}
          accessibilityRole="button"
          accessibilityLabel={t('reciters')}
          style={{ flex: 1 }}
        >
          {/* Never truncated: the reciter and Quran Foundation must both be credited. */}
          <T variant="caption" secondary>
            {reciter.name}
            {ayah === null ? '' : ` · ${surah}:${ayah}`} · Quran Foundation
          </T>
        </Pressable>
        {button('headset-outline', 'NOOR Immersive', () => router.push({ pathname: '/immersive/player', params: { surah, ayah: ayah ?? 1 } }))}
        {button(recitation.sleepTimer ? 'moon' : 'moon-outline', t('sleepTimer'), () => setSleepOpen(true), {
          on: recitation.sleepTimer !== null,
        })}
        {button('close', t('closePlayer'), recitation.stop)}
      </View>
      <RepeatSheet
        visible={repeatOpen}
        onClose={() => setRepeatOpen(false)}
        recitation={recitation}
        ayahCount={ayahCount}
        current={ayah ?? 1}
      />
      <SleepSheet visible={sleepOpen} onClose={() => setSleepOpen(false)} recitation={recitation} />
    </View>
  );
}

function RangeStepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const p = usePalette();
  const step = (delta: number, icon: React.ComponentProps<typeof Ionicons>['name']) => (
    <Pressable
      onPress={() => onChange(Math.min(max, Math.max(min, value + delta)))}
      onLongPress={() => onChange(Math.min(max, Math.max(min, value + delta * 10)))}
      disabled={value + delta < min || value + delta > max}
      accessibilityRole="button"
      accessibilityLabel={`${label} ${delta > 0 ? '+' : '-'}`}
      style={[styles.step, { backgroundColor: p.surfaceMuted, opacity: value + delta < min || value + delta > max ? 0.4 : 1 }]}
    >
      <Ionicons name={icon} size={18} color={p.text} />
    </Pressable>
  );
  return (
    <View style={[styles.stepper, { backgroundColor: p.surface, borderColor: p.border }]}>
      <T variant="caption" secondary style={{ fontFamily: fonts.bold, textTransform: 'uppercase', fontSize: 11 }}>
        {label}
      </T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {step(-1, 'remove')}
        <T variant="title" style={{ minWidth: 40, textAlign: 'center' }}>
          {value}
        </T>
        {step(1, 'add')}
      </View>
    </View>
  );
}

/** Repeat one ayah or a range, a set number of times or until stopped. */
function RepeatSheet({
  visible,
  onClose,
  recitation,
  ayahCount,
  current,
}: {
  visible: boolean;
  onClose: () => void;
  recitation: ReturnType<typeof useRecitation>;
  ayahCount: number;
  current: number;
}) {
  const t = useT();
  const p = usePalette();
  const [kind, setKind] = useState<'ayah' | 'range'>('ayah');
  const [from, setFrom] = useState(current);
  const [to, setTo] = useState(Math.min(ayahCount, current + 4));
  const [times, setTimes] = useState(3);
  // Start from where the recitation is whenever the sheet opens.
  const [opened, setOpened] = useState(false);
  if (visible && !opened) {
    setOpened(true);
    const loop = recitation.loop;
    setKind(loop && loop.to !== loop.from ? 'range' : 'ayah');
    setFrom(loop?.from ?? current);
    setTo(loop?.to && loop.to !== loop.from ? loop.to : Math.min(ayahCount, current + 4));
    setTimes(loop ? loop.times : 3);
  }
  if (!visible && opened) setOpened(false);
  const start = () => {
    const end = kind === 'ayah' ? from : Math.max(from, to);
    recitation.setLoop({ from, to: end, times });
    onClose();
  };
  return (
    <Sheet visible={visible} onClose={onClose} title={t('repeat')} subtitle={t('repeatBody')}>
      <Segmented
        value={kind}
        onChange={setKind}
        options={[
          { key: 'ayah', label: t('repeatOne'), icon: 'refresh' },
          { key: 'range', label: t('repeatRange'), icon: 'swap-vertical' },
        ]}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <RangeStepper label={kind === 'ayah' ? t('ayah') : t('hifzFrom')} value={from} min={1} max={ayahCount} onChange={(n) => {
          setFrom(n);
          if (n > to) setTo(n);
        }} />
        {kind === 'range' ? <RangeStepper label={t('hifzTo')} value={Math.max(from, to)} min={from} max={ayahCount} onChange={setTo} /> : null}
      </View>
      <T variant="caption" secondary style={{ fontFamily: fonts.bold, textTransform: 'uppercase', fontSize: 11, marginTop: 4 }}>
        {t('repeatTimes')}
      </T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {REPEAT_TIMES.map((n) => {
          const on = n === times;
          return (
            <Pressable
              key={n}
              onPress={() => setTimes(n)}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[styles.chip, { backgroundColor: on ? p.accent : p.surface, borderColor: on ? p.accent : p.border }]}
            >
              <T variant="label" style={{ fontSize: 14 }} color={on ? '#1A1307' : p.text}>
                {n === 0 ? '∞' : `${n}×`}
              </T>
            </Pressable>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
        {recitation.loop ? (
          <Pressable
            onPress={() => {
              recitation.setLoop(null);
              onClose();
            }}
            accessibilityRole="button"
            style={[styles.wide, { backgroundColor: p.surfaceMuted }]}
          >
            <T variant="label">{t('repeatOff')}</T>
          </Pressable>
        ) : null}
        <Pressable onPress={start} accessibilityRole="button" style={[styles.wide, { backgroundColor: p.accent }]}>
          <Ionicons name="repeat" size={18} color="#1A1307" />
          <T variant="label" color="#1A1307">
            {t('repeatStart')}
          </T>
        </Pressable>
      </View>
    </Sheet>
  );
}

/** Sleep timer & continuous background playback options. */
function SleepSheet({
  visible,
  onClose,
  recitation,
}: {
  visible: boolean;
  onClose: () => void;
  recitation: ReturnType<typeof useRecitation>;
}) {
  const t = useT();
  const p = usePalette();
  const options: { key: SleepChoice; label: string }[] = [
    { key: null, label: t('sleepOff') },
    ...SLEEP_MINUTES.map((m) => ({ key: m as SleepChoice, label: t('sleepMinutes').replace('{n}', String(m)) })),
    { key: 'surah', label: t('sleepEndOfSurah') },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} title={t('sleepTimer')}>
      <T secondary>{t('sleepTimerBody')}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((opt) => {
          const on = recitation.sleepTimer === opt.key;
          return (
            <Pressable
              key={String(opt.key)}
              onPress={() => {
                recitation.setSleepTimer(opt.key);
                onClose();
              }}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              style={[
                styles.chip,
                {
                  backgroundColor: on ? p.accent : p.surface,
                  borderColor: on ? p.accent : p.border,
                },
              ]}
            >
              <T variant="label" color={on ? '#1A1307' : p.text}>
                {opt.label}
              </T>
            </Pressable>
          );
        })}
      </View>
      <Pressable
        onPress={recitation.toggleContinuous}
        accessibilityRole="switch"
        accessibilityState={{ checked: recitation.continuous }}
        style={[styles.sleepRow, { borderTopColor: p.border }]}
      >
        <T variant="body" style={{ flex: 1 }}>
          {t('continuousPlay')}
        </T>
        <Ionicons
          name={recitation.continuous ? 'checkmark-circle' : 'ellipse-outline'}
          size={22}
          color={recitation.continuous ? p.accent : p.textSecondary}
        />
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: spacing.md,
    paddingTop: 8,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  button: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  step: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  stepper: { flex: 1, alignItems: 'center', gap: 8, padding: 12, borderRadius: 16, borderWidth: 1 },
  chip: { minWidth: 52, alignItems: 'center', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1 },
  wide: { flex: 1, flexDirection: 'row', gap: 8, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  sleepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  main: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
