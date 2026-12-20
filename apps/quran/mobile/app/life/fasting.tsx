import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  addDays,
  fastingStatus,
  makeDay,
  parseDay,
  summariseFasts,
  weekday,
  type FastKind,
  type FastStatus,
} from '@noor/lifestyle';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Chips, DARK_INK, Note, Stepper, useDirection } from '../../src/kit';
import { hijriLabel, useHijri, useToday } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { Button, Card, T, goldBackground, usePalette } from '../../src/ui';

const WEEK_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEK_AR = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const KIND_LABEL: Record<FastKind, StringKey> = {
  ramadan: 'fastingRamadan',
  qada: 'fastingQada',
  voluntary: 'fastingVoluntary',
  vow: 'fastingVow',
};

export default withJourneyTheme(Fasting);

function Fasting() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const today = useToday();
  const convert = useHijri();
  const fasts = useStore((s) => s.fasts);
  const carried = useStore((s) => s.qadaCarried);
  const language = useStore((s) => s.language);
  const setFast = useStore((s) => s.setFast);
  const update = useStore((s) => s.update);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [selected, setSelected] = useState(today);
  const summary = useMemo(() => summariseFasts(fasts, today, carried), [fasts, today, carried]);
  const n = (v: number) => v.toLocaleString(language === 'ar' ? 'ar-EG' : 'en', { useGrouping: v >= 10_000 });

  const { year, month: m } = parseDay(`${month}-01`);
  const first = makeDay(year, m, 1);
  const length = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array.from({ length: weekday(first) }, () => null),
    ...Array.from({ length }, (_, i) => addDays(first, i)),
  ];
  while (cells.length % 7) cells.push(null);
  const shift = (delta: number) => {
    const d = new Date(Date.UTC(year, m - 1 + delta, 1));
    setMonth(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  };

  const selHijri = convert(selected);
  const selStatus = fastingStatus(selected, selHijri);
  const entry = fasts[selected];
  const future = selected > today;
  const kinds: FastKind[] = selStatus.ramadan ? ['ramadan'] : ['voluntary', 'qada', 'vow'];
  const log = (kind: FastKind, status: FastStatus = 'fasted') => setFast(selected, { kind, status });

  const upcoming = useMemo(() => {
    const out: { day: string; reasons: string[] }[] = [];
    for (let i = 1; i <= 30 && out.length < 6; i++) {
      const day = addDays(today, i);
      const status = fastingStatus(day, convert(day));
      if (status.recommended.length)
        out.push({
          day,
          reasons: status.recommended.map((r) => t(`fastingReason_${r}` as StringKey)),
        });
    }
    return out;
  }, [today, convert, t]);

  const stat = (label: string, value: number, strong = false) => (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T
        style={{
          fontFamily: fonts.extrabold,
          fontSize: strong ? 28 : 20,
          lineHeight: strong ? 32 : 24,
          color: strong ? p.accent : p.text,
        }}
      >
        {n(value)}
      </T>
      <T variant="caption" secondary style={{ textAlign: 'center', fontSize: 11 }} numberOfLines={2}>
        {label}
      </T>
    </View>
  );

  return (
    <JourneyPage illustration="restaurant" eyebrow={t('fastingSubtitle')} title={t('fasting')} fallback="/life">
      <Card style={{ gap: spacing.md }}>
        <View style={{ flexDirection: row }}>
          {stat(t('fastingOwed'), summary.qadaOwed, true)}
          {stat(t('fastingThisYear'), summary.fastedThisYear)}
        </View>
        <View style={{ flexDirection: row }}>
          {stat(`${t('fastingRamadan')} · ${t('fastingFasted')}`, summary.ramadanFasted)}
          {stat(`${t('fastingRamadan')} · ${t('fastingMissed')}`, summary.ramadanMissed)}
          {stat(t('fastingQada'), summary.qadaDone)}
          {stat(t('fastingVoluntary'), summary.voluntary)}
        </View>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <View
          style={{
            flexDirection: row,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Pressable
            onPress={() => shift(-1)}
            accessibilityRole="button"
            accessibilityLabel="←"
            hitSlop={10}
            style={{ padding: 6 }}
          >
            <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={22} color={p.accent} />
          </Pressable>
          <Pressable
            onPress={() => {
              setMonth(today.slice(0, 7));
              setSelected(today);
            }}
            accessibilityRole="button"
          >
            <T variant="title">{formatDay(first, language, { month: 'long', year: 'numeric' })}</T>
          </Pressable>
          <Pressable
            onPress={() => shift(1)}
            accessibilityRole="button"
            accessibilityLabel="→"
            hitSlop={10}
            style={{ padding: 6 }}
          >
            <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={22} color={p.accent} />
          </Pressable>
        </View>
        <View style={{ flexDirection: row }}>
          {(language === 'ar' ? WEEK_AR : WEEK_EN).map((d, i) => (
            <T key={i} variant="caption" secondary style={{ flex: 1, textAlign: 'center', fontSize: 11 }}>
              {d}
            </T>
          ))}
        </View>
        {Array.from({ length: cells.length / 7 }, (_, w) => (
          <View key={w} style={{ flexDirection: row, gap: 4 }}>
            {cells.slice(w * 7, w * 7 + 7).map((day, i) => {
              if (!day) return <View key={i} style={{ flex: 1 }} />;
              const e = fasts[day];
              const fasted = e && !(e.kind === 'ramadan' && e.status === 'missed');
              const missed = e?.kind === 'ramadan' && e.status === 'missed';
              const status = fastingStatus(day, convert(day));
              const sel = day === selected;
              return (
                <Pressable
                  key={day}
                  onPress={() => setSelected(day)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sel }}
                  accessibilityLabel={`${formatDay(day, language, { weekday: 'long', day: 'numeric', month: 'long' })}${e ? `, ${t(KIND_LABEL[e.kind])} ${t(missed ? 'fastingMissed' : 'fastingFasted')}` : ''}`}
                  style={[
                    styles.cell,
                    fasted
                      ? { backgroundImage: goldBackground }
                      : missed
                        ? {
                            backgroundColor: p.surfaceMuted,
                            borderWidth: 1,
                            borderColor: p.textSecondary,
                            borderStyle: 'dashed',
                          }
                        : null,
                    sel && { borderWidth: 2, borderColor: p.accent },
                  ]}
                >
                  <T
                    style={{
                      fontFamily: day === today ? fonts.extrabold : fonts.medium,
                      color: fasted ? DARK_INK : status.forbidden || day > today ? p.textSecondary : p.text,
                      textDecorationLine: day === today && !fasted ? 'underline' : 'none',
                    }}
                  >
                    {n(Number(day.slice(8)))}
                  </T>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor:
                          status.recommended.length && !fasted
                            ? p.primary
                            : status.ramadan && !e
                              ? p.accent
                              : 'transparent',
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        ))}
      </Card>

      <JourneyCard
        title={fill(t('fastingLogFor'), {
          date: formatDay(selected, language, {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
          }),
        })}
      >
        <T variant="caption" secondary style={{ textAlign: align }}>
          {hijriLabel(convert, selected, language)}
        </T>
        {selStatus.forbidden ? (
          <T style={{ textAlign: align }}>{t('fastingForbidden')}</T>
        ) : future ? (
          selStatus.recommended.length ? (
            <T color={p.primary} style={{ textAlign: align }}>
              {fill(t('fastingRecommended'), {
                reasons: selStatus.recommended.map((r) => t(`fastingReason_${r}` as StringKey)).join(', '),
              })}
            </T>
          ) : null
        ) : (
          <>
            {selStatus.recommended.length ? (
              <T variant="caption" color={p.primary} style={{ textAlign: align, fontFamily: fonts.bold }}>
                {fill(t('fastingRecommended'), {
                  reasons: selStatus.recommended.map((r) => t(`fastingReason_${r}` as StringKey)).join(', '),
                })}
              </T>
            ) : null}
            {selStatus.ramadan ? (
              <Chips<FastStatus>
                options={[
                  { key: 'fasted', label: t('fastingFasted') },
                  { key: 'missed', label: t('fastingMissed') },
                ]}
                value={entry?.kind === 'ramadan' ? entry.status : null}
                onChange={(status) => log('ramadan', status)}
              />
            ) : (
              <Chips<FastKind>
                options={kinds.map((k) => ({
                  key: k,
                  label: t(KIND_LABEL[k]),
                }))}
                value={entry && entry.kind !== 'ramadan' ? entry.kind : null}
                onChange={(kind) => log(kind)}
              />
            )}
            {entry ? <Button quiet label={t('fastingClear')} onPress={() => setFast(selected, null)} /> : null}
          </>
        )}
      </JourneyCard>

      <JourneyCard title={t('fastingCarried')}>
        <T variant="caption" secondary style={{ textAlign: align }}>
          {t('fastingCarriedBody')}
        </T>
        <View style={{ alignItems: 'center' }}>
          <Stepper
            label={t('fastingCarried')}
            value={carried}
            min={0}
            max={360}
            format={(v) => `${n(v)} ${t('daysUnit')}`}
            onChange={(qadaCarried) => update({ qadaCarried })}
          />
        </View>
      </JourneyCard>

      {upcoming.length ? (
        <JourneyCard title={t('fastingUpcoming')}>
          {upcoming.map((u) => (
            <Pressable
              key={u.day}
              onPress={() => {
                setMonth(u.day.slice(0, 7));
                setSelected(u.day);
              }}
              accessibilityRole="button"
              style={{
                flexDirection: row,
                justifyContent: 'space-between',
                gap: spacing.sm,
              }}
            >
              <T variant="label">
                {formatDay(u.day, language, {
                  weekday: 'short',
                  day: 'numeric',
                  month: 'short',
                })}
              </T>
              <T variant="caption" secondary style={{ flex: 1, textAlign: rtl ? 'left' : 'right' }}>
                {u.reasons.join(', ')}
              </T>
            </Pressable>
          ))}
        </JourneyCard>
      ) : null}
      <Note>{t('fastingNote')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  cell: {
    flex: 1,
    aspectRatio: 1,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  dot: { width: 4, height: 4, borderRadius: 2 },
});
