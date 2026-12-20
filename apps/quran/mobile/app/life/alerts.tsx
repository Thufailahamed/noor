import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
/** Adhan and prayer alerts: how each prayer is announced, reminders before it, sounds, and what is coming up. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  ALERT_STYLES,
  BEFORE_MINUTES,
  JUMUAH_MINUTES,
  SALAH,
  type AlertStyle,
  type PlannedPrayerAlert,
  type Salah,
} from '@noor/lifestyle';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Image, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ADHAN_SOUNDS } from '../../src/adhan-sounds';
import { prayerArt } from '../../src/life-ui';
import { PRAYER_ARABIC, useAlertSound } from '../../src/adhan-ui';
import { fill } from '../../src/i18n-life';
import { formatDay } from '../../src/journey';
import { Chips, Note, Toggle, useDirection } from '../../src/kit';
import { PRAYER_LABEL, placeDay, prayerLabel, useFormatTime, useNow, usePrayerDay } from '../../src/life';
import {
  askPermission,
  permissionState,
  rescheduleReminders,
  testPrayerAlert,
  upcomingPrayerAlerts,
  type PermissionState,
} from '../../src/reminders';
import { useStore, useT, type AdhanSettings, type AdhanSoundId } from '../../src/store';
import type { StringKey } from '../../src/i18n';
import { Button, Card, T, softShadow, usePalette, type IconName } from '../../src/ui';
import { QURAN_FONT } from '@noor/quran-content';

const STYLE_META: Record<AlertStyle, { label: StringKey; body: StringKey; icon: IconName }> = {
  off: { label: 'alertOff', body: 'alertOffBody', icon: 'notifications-off-outline' },
  silent: { label: 'alertSilent', body: 'alertSilentBody', icon: 'phone-portrait-outline' },
  notify: { label: 'alertNotify', body: 'alertNotifyBody', icon: 'notifications-outline' },
  adhan: { label: 'alertAdhan', body: 'alertAdhanBody', icon: 'volume-high-outline' },
};

export default withJourneyTheme(Alerts);

function Alerts() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const adhan = useStore((s) => s.adhan);
  const place = useStore((s) => s.place);
  const language = useStore((s) => s.language);
  const update = useStore((s) => s.update);
  const now = useNow(60_000);
  const today = placeDay(place, now);
  const times = usePrayerDay(today);
  const format = useFormatTime();
  const sound = useAlertSound();
  const [permission, setPermission] = useState<PermissionState | null>(null);
  const [open, setOpen] = useState<Salah | null>(null);
  const [testNote, setTestNote] = useState<string | null>(null);
  /** Which list (adhan or Fajr) started the preview, so only that row shows Stop. */
  const [previewList, setPreviewList] = useState<'sound' | 'fajrSound'>('sound');

  const refresh = useCallback(() => void permissionState().then(setPermission), []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  /** Saves the change, asking for permission when something is turned on. */
  const change = async (next: AdhanSettings, turningOn: boolean) => {
    update({ adhan: next });
    if (turningOn) setPermission(await askPermission());
    void rescheduleReminders();
  };
  const setPrayer = (name: Salah, patch: Partial<AdhanSettings['prayers'][Salah]>) => {
    const before = adhan.prayers[name];
    const after = { ...before, ...patch };
    const turningOn =
      (before.style === 'off' && after.style !== 'off') || (before.before === 0 && after.before > 0);
    void change({ ...adhan, prayers: { ...adhan.prayers, [name]: after } }, turningOn);
  };
  const setAll = (style: AlertStyle) =>
    void change(
      {
        ...adhan,
        prayers: Object.fromEntries(
          SALAH.map((n) => [n, { ...adhan.prayers[n], style }]),
        ) as AdhanSettings['prayers'],
      },
      style !== 'off',
    );

  // Reads the store directly; this screen re-renders on any change to the settings or the minute.
  const upcoming = upcomingPrayerAlerts(now).slice(0, 6);
  const on = SALAH.filter((n) => adhan.prayers[n].style !== 'off').length;

  const test = async () => {
    const next = upcoming.find((a) => a.kind === 'adhan');
    const name: Salah = next && next.prayer !== 'sunrise' ? next.prayer : 'dhuhr';
    const chosen = adhan.prayers[name].style;
    const ok = await testPrayerAlert(name, chosen === 'off' ? 'adhan' : chosen);
    setTestNote(ok ? t('adhanTestSent') : t('adhanTestFailed'));
    if (!ok) refresh();
  };

  const whenLabel = (a: PlannedPrayerAlert) => {
    const day =
      placeDay(place, a.at) === today
        ? t('today')
        : formatDay(placeDay(place, a.at), language, { weekday: 'long' });
    return `${day} · ${format(a.at)}`;
  };
  const kindLabel = (a: PlannedPrayerAlert) => {
    const name = a.prayer === 'sunrise' ? t('sunrise') : t(prayerLabel(a.prayer, a.day));
    if (a.kind === 'before') return `${name} · ${fill(t('minutesShort'), { n: a.minutes ?? 0 })}`;
    if (a.kind === 'jumuah') return `${t('adhanKindJumuah')} · ${fill(t('minutesShort'), { n: a.minutes ?? 0 })}`;
    return name;
  };

  return (
    <JourneyPage
      illustration="notifications"
      eyebrow={t('adhanSubtitle')}
      title={t('adhanTitle')}
      fallback="/life/prayer"
    >
      {permission === 'denied' ? (
        <Card style={{ gap: spacing.sm, borderColor: '#B3261E55' }}>
          <View style={{ flexDirection: row, gap: 10, alignItems: 'center' }}>
            <Ionicons name="notifications-off" size={20} color="#B3261E" />
            <T style={{ flex: 1, textAlign: align }}>{t('adhanNoPermission')}</T>
          </View>
          <Button label={t('remindersOpenSettings')} onPress={() => void Linking.openSettings()} />
        </Card>
      ) : permission === 'undetermined' && on > 0 ? (
        <Card style={{ gap: spacing.sm }}>
          <T style={{ textAlign: align }}>{t('adhanNoPermission')}</T>
          <Button label={t('adhanAllow')} onPress={() => void askPermission().then(setPermission)} />
        </Card>
      ) : null}

      {!place ? (
        <Card onPress={() => router.push('/life/settings')} style={{ gap: 4 }}>
          <T style={{ textAlign: align }}>{t('adhanNeedPlace')}</T>
          <T variant="caption" color={p.accent} style={{ textAlign: align, fontFamily: fonts.bold }}>
            {t('prayerSetLocation')}
          </T>
        </Card>
      ) : null}

      {/* Summary and quick setup */}
      <View
        style={[
          styles.summary,
          {
            backgroundColor: p.heroFrom,
            backgroundImage: 'linear-gradient(110deg,#14544D,#082C32)',
            boxShadow: softShadow(p),
          },
        ]}
      >
        <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
            {t('adhanQuickSetup')}
          </T>
          <T variant="title" color={p.onHero}>
            {fill(t('adhanSummary'), { n: on })}
          </T>
        </View>
        <View style={{ flexDirection: row, gap: 9 }}>
          <Pressable
            onPress={() => setAll('adhan')}
            accessibilityRole="button"
            style={[styles.quickBtn, { backgroundColor: p.accentSoft }]}
          >
            <Ionicons name="volume-high" size={15} color={p.heroFrom} />
            <T
              variant="caption"
              color={p.heroFrom}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontFamily: fonts.bold, textAlign: 'center', flex: 1 }}
            >
              {t('adhanAllOn')}
            </T>
          </Pressable>
          <Pressable
            onPress={() => setAll('off')}
            accessibilityRole="button"
            style={[styles.quickBtn, { backgroundColor: 'rgba(255,255,255,0.12)' }]}
          >
            <Ionicons name="volume-mute" size={15} color={p.onHero} />
            <T
              variant="caption"
              color={p.onHero}
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{ fontFamily: fonts.bold, textAlign: 'center', flex: 1 }}
            >
              {t('adhanAllOff')}
            </T>
          </Pressable>
        </View>
      </View>

      {/* Each prayer */}
      <JourneyCard title={t('adhanPerPrayer')}>
        <T variant="caption" secondary style={{ textAlign: align, marginTop: -6 }}>
          {t('adhanPerPrayerBody')}
        </T>
        {SALAH.map((name) => {
          const choice = adhan.prayers[name];
          const meta = STYLE_META[choice.style];
          const expanded = open === name;
          return (
            <View
              key={name}
              style={[
                styles.prayer,
                {
                  borderColor: expanded ? `${p.accent}88` : p.border,
                  backgroundColor: expanded ? `${p.accent}0A` : p.surface,
                },
              ]}
            >
              <Pressable
                onPress={() => setOpen(expanded ? null : name)}
                accessibilityRole="button"
                accessibilityState={{ expanded }}
                accessibilityLabel={`${t(PRAYER_LABEL[name])}, ${t(meta.label)}`}
                style={[styles.prayerHead, { flexDirection: row }]}
              >
                <View
                  style={[
                    styles.prayerIcon,
                    { backgroundColor: choice.style === 'off' ? p.surfaceMuted : `${p.primary}14` },
                  ]}
                >
                  <Image accessible={false} source={prayerArt[name]} style={{ width: 32, height: 32 }} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: row, alignItems: 'baseline', gap: 8 }}>
                    <T variant="label">{t(PRAYER_LABEL[name])}</T>
                    <T style={{ fontFamily: QURAN_FONT.family, fontSize: 15, lineHeight: 26, color: p.accent }}>
                      {PRAYER_ARABIC[name]}
                    </T>
                  </View>
                  <T variant="caption" secondary>
                    {times ? format(times[name]) : '—'}
                    {choice.before > 0
                      ? ` · ${t('beforeLabel')} ${fill(t('minutesShort'), { n: choice.before })}`
                      : ''}
                  </T>
                </View>
                <View
                  style={[
                    styles.stylePill,
                    { backgroundColor: choice.style === 'off' ? p.surfaceMuted : `${p.accent}22` },
                  ]}
                >
                  <Ionicons
                    name={meta.icon}
                    size={14}
                    color={choice.style === 'off' ? p.textSecondary : p.accent}
                  />
                  <T
                    variant="caption"
                    color={choice.style === 'off' ? p.textSecondary : p.accent}
                    style={{ fontFamily: fonts.bold }}
                  >
                    {t(meta.label)}
                  </T>
                </View>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={p.textSecondary} />
              </Pressable>

              {expanded ? (
                <View style={{ gap: spacing.sm, paddingTop: 4 }}>
                  <View style={[styles.styleGrid, { flexDirection: row }]}>
                    {ALERT_STYLES.map((style) => {
                      const selected = choice.style === style;
                      const m = STYLE_META[style];
                      return (
                        <Pressable
                          key={style}
                          onPress={() => setPrayer(name, { style })}
                          accessibilityRole="radio"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${t(m.label)}, ${t(m.body)}`}
                          style={({ pressed }) => [
                            styles.styleOption,
                            selected
                              ? { backgroundColor: p.primary, borderColor: p.primary }
                              : { backgroundColor: p.surface, borderColor: p.border },
                            pressed && { opacity: 0.85 },
                          ]}
                        >
                          <Ionicons name={m.icon} size={18} color={selected ? p.onPrimary : p.accent} />
                          <T
                            variant="caption"
                            color={selected ? p.onPrimary : p.text}
                            style={{ fontFamily: fonts.bold, fontSize: 12 }}
                          >
                            {t(m.label)}
                          </T>
                        </Pressable>
                      );
                    })}
                  </View>
                  <T variant="caption" secondary style={{ textAlign: align }}>
                    {t(meta.body)}
                  </T>
                  <T variant="label" style={{ textAlign: align, marginTop: 4 }}>
                    {t('beforeLabel')}
                  </T>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                    <Chips
                      style={{ flexWrap: 'nowrap' }}
                      options={BEFORE_MINUTES.map((n) => ({
                        key: n,
                        label: n === 0 ? t('beforeOff') : fill(t('minutesShort'), { n }),
                      }))}
                      value={choice.before}
                      onChange={(before) => setPrayer(name, { before })}
                    />
                  </ScrollView>
                </View>
              ) : null}
            </View>
          );
        })}
      </JourneyCard>

      {/* Sounds */}
      <JourneyCard title={t('adhanSounds')}>
        {(
          [
            ['adhanSound', 'sound'],
            ['adhanFajrSound', 'fajrSound'],
          ] as const
        ).map(([label, key]) => (
          <View key={key} style={{ gap: 8 }}>
            <T variant="label" style={{ textAlign: align }}>
              {t(label)}
            </T>
            {ADHAN_SOUNDS.map((s) => {
              const selected = adhan[key] === s.id;
              const playing = sound.playing === s.id && previewList === key;
              return (
                <Pressable
                  key={s.id}
                  onPress={() => void change({ ...adhan, [key]: s.id as AdhanSoundId }, false)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  style={[
                    styles.soundRow,
                    {
                      flexDirection: row,
                      borderColor: selected ? p.accent : p.border,
                      backgroundColor: selected ? `${p.accent}12` : p.surface,
                    },
                  ]}
                >
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? p.accent : p.textSecondary}
                  />
                  <T variant="label" style={{ flex: 1, textAlign: align }}>
                    {t(s.label)}
                  </T>
                  {s.asset ? (
                    <Pressable
                      onPress={() => {
                        if (playing) return sound.stop();
                        setPreviewList(key);
                        sound.play(s.id);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${playing ? t('soundStop') : t('soundPreview')} ${t(s.label)}`}
                      hitSlop={8}
                      style={[styles.playBtn, { backgroundColor: playing ? p.accent : p.surfaceMuted }]}
                    >
                      <Ionicons
                        name={playing ? 'stop' : 'play'}
                        size={14}
                        color={playing ? p.onPrimary : p.accent}
                      />
                    </Pressable>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
        <Note icon="musical-notes-outline">{t('soundsNote')}</Note>
      </JourneyCard>

      {/* More alerts */}
      <JourneyCard title={t('adhanMore')}>
        <Toggle
          icon="sunny-outline"
          label={t('adhanSunrise')}
          body={t('adhanSunriseBody')}
          value={adhan.sunrise}
          disabled={!place}
          onChange={(v) => void change({ ...adhan, sunrise: v }, v)}
        />
        <Toggle
          icon="people-outline"
          label={t('adhanJumuah')}
          body={t('adhanJumuahBody')}
          value={adhan.jumuah.enabled}
          disabled={!place}
          onChange={(v) => void change({ ...adhan, jumuah: { ...adhan.jumuah, enabled: v } }, v)}
        />
        {adhan.jumuah.enabled ? (
          <Chips
            options={JUMUAH_MINUTES.map((n) => ({ key: n, label: fill(t('minutesShort'), { n }) }))}
            value={adhan.jumuah.before}
            onChange={(before) => void change({ ...adhan, jumuah: { ...adhan.jumuah, before } }, false)}
          />
        ) : null}
        <Toggle
          icon="phone-portrait-outline"
          label={t('adhanInApp')}
          body={t('adhanInAppBody')}
          value={adhan.inApp}
          onChange={(v) => void change({ ...adhan, inApp: v }, false)}
        />
      </JourneyCard>

      {/* Coming up */}
      <JourneyCard title={t('adhanUpcoming')}>
        {upcoming.length === 0 ? (
          <T secondary style={{ textAlign: align }}>
            {t('adhanUpcomingNone')}
          </T>
        ) : (
          upcoming.map((a, i) => (
            <View
              key={`${a.kind}-${a.prayer}-${a.at.getTime()}`}
              style={[
                styles.upcoming,
                { flexDirection: row },
                i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: p.border },
              ]}
            >
              <View
                style={[
                  styles.upIcon,
                  { backgroundColor: a.kind === 'adhan' ? `${p.primary}14` : `${p.accent}1A` },
                ]}
              >
                <Ionicons
                  name={
                    a.kind === 'before'
                      ? 'alarm-outline'
                      : a.kind === 'jumuah'
                        ? 'people-outline'
                        : STYLE_META[a.style].icon
                  }
                  size={16}
                  color={a.kind === 'adhan' ? p.primary : p.accent}
                />
              </View>
              <View style={{ flex: 1 }}>
                <T variant="label" style={{ textAlign: align }}>
                  {kindLabel(a)}
                </T>
                <T variant="caption" secondary style={{ textAlign: align }}>
                  {a.kind === 'before' ? t('adhanKindBefore') : t(STYLE_META[a.style].label)}
                </T>
              </View>
              <T variant="caption" style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>
                {whenLabel(a)}
              </T>
            </View>
          ))
        )}
        <Button tone="gold" icon="paper-plane-outline" label={t('adhanTest')} onPress={() => void test()} />
        <T variant="caption" secondary style={{ textAlign: 'center' }}>
          {testNote ?? t('adhanTestBody')}
        </T>
      </JourneyCard>

      <Note icon="phone-portrait-outline">{t('adhanLocalNote')}</Note>
    </JourneyPage>
  );
}

const styles = StyleSheet.create({
  summary: { gap: 13, padding: spacing.md, borderRadius: radius.xl },
  quickBtn: {
    flex: 1,
    justifyContent: 'center',
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  prayer: { borderWidth: 1, borderRadius: 18, padding: 12 },
  prayerHead: { alignItems: 'center', gap: 10 },
  prayerIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  stylePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  styleGrid: { gap: 6 },
  styleOption: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 10, borderRadius: 14, borderWidth: 1 },
  soundRow: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  playBtn: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  upcoming: { alignItems: 'center', gap: 10, paddingVertical: 8 },
  upIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
