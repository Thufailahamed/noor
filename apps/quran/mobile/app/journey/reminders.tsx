import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import { spacing } from '@noor/design-system';
import { SALAH } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { Chips, LinkRow, Note, TimeStepper, Toggle, useDirection } from '../../src/kit';
import { askPermission, permissionState, rescheduleReminders, type PermissionState } from '../../src/reminders';
import { useStore, useT, type ReminderSettings } from '../../src/store';
import { Button, Card, T, usePalette } from '../../src/ui';

const WEEKDAYS_EN = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const WEEKDAYS_AR = ['أحد', 'اثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];

export default withJourneyTheme(Reminders);

function Reminders() {
  const t = useT();
  const p = usePalette();
  const { align, row } = useDirection();
  const reminders = useStore((s) => s.reminders);
  const adhanOn = useStore((s) => SALAH.filter((n) => s.adhan.prayers[n].style !== 'off').length);
  const place = useStore((s) => s.place);
  const language = useStore((s) => s.language);
  const update = useStore((s) => s.update);
  const [permission, setPermission] = useState<PermissionState | null>(null);

  const refresh = useCallback(() => {
    void permissionState().then(setPermission);
  }, []);
  useEffect(() => {
    refresh();
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  /** Saves the change, asking for permission the first time something is turned on. */
  const change = async (next: ReminderSettings, turningOn: boolean) => {
    update({ reminders: next });
    if (turningOn) {
      const state = await askPermission();
      setPermission(state);
    }
    void rescheduleReminders();
  };

  const reading = reminders.reading;
  const setReading = (patch: Partial<ReminderSettings['reading']>, on = false) =>
    change({ ...reminders, reading: { ...reading, ...patch } }, on);
  const days = language === 'ar' ? WEEKDAYS_AR : WEEKDAYS_EN;

  return (
    <JourneyPage
      illustration="notifications"
      eyebrow={t('remindersSubtitle')}
      title={t('reminders')}
      fallback="/journey"
    >
      {permission === 'denied' ? (
        <Card style={{ gap: spacing.sm }}>
          <T style={{ textAlign: align }}>{t('remindersDenied')}</T>
          <Button label={t('remindersOpenSettings')} onPress={() => void Linking.openSettings()} />
        </Card>
      ) : null}

      <JourneyCard>
        <Toggle
          icon="book-outline"
          label={t('remindersReading')}
          body={t('remindersReadingBody')}
          value={reading.enabled}
          onChange={(v) => setReading({ enabled: v }, v)}
        />
        {reading.enabled ? (
          <>
            <T variant="label" style={{ textAlign: align }}>
              {t('remindersTime')}
            </T>
            <TimeStepper
              label={t('remindersTime')}
              value={reading.time}
              onChange={(time) => setReading({ time })}
            />
            <Toggle
              label={t('remindersSecond')}
              value={reading.second !== null}
              onChange={(v) => setReading({ second: v ? '06:30' : null })}
            />
            {reading.second !== null ? (
              <TimeStepper
                label={t('remindersSecond')}
                value={reading.second}
                onChange={(second) => setReading({ second })}
              />
            ) : null}
            <T variant="label" style={{ textAlign: align }}>
              {t('remindersDays')}
            </T>
            <View style={{ flexDirection: row, gap: 6 }}>
              {days.map((label, day) => {
                const on = reading.days.includes(day);
                return (
                  <View key={day} style={{ flex: 1 }}>
                    <Chips
                      options={[{ key: day, label }]}
                      value={on ? day : null}
                      onChange={() => {
                        const next = on ? reading.days.filter((d) => d !== day) : [...reading.days, day].sort();
                        if (next.length > 0) setReading({ days: next });
                      }}
                    />
                  </View>
                );
              })}
            </View>
            <Toggle
              label={t('remindersSkip')}
              value={reading.skipWhenDone}
              onChange={(v) => setReading({ skipWhenDone: v })}
            />
          </>
        ) : null}
      </JourneyCard>

      <JourneyCard title={t('remindersPrayer')}>
        {!place ? (
          <Card onPress={() => router.push('/life/settings')} style={{ gap: 4 }}>
            <T style={{ textAlign: align }}>{t('remindersNeedPlace')}</T>
            <T variant="caption" color={p.accent} style={{ textAlign: align }}>
              {t('prayerSetLocation')}
            </T>
          </Card>
        ) : null}
        <LinkRow
          icon="volume-high-outline"
          title={t('adhanTitle')}
          detail={adhanOn > 0 ? fill(t('adhanSummary'), { n: adhanOn }) : t('remindersSummaryOff')}
          onPress={() => router.push('/life/alerts')}
        />
      </JourneyCard>

      <JourneyCard title={t('remindersRamadan')}>
        <Toggle
          icon="moon-outline"
          label={t('remindersSuhoor')}
          value={reminders.suhoor}
          disabled={!place}
          onChange={(v) => change({ ...reminders, suhoor: v }, v)}
        />
        <Toggle
          icon="restaurant-outline"
          label={t('remindersIftar')}
          value={reminders.iftar}
          disabled={!place}
          onChange={(v) => change({ ...reminders, iftar: v }, v)}
        />
      </JourneyCard>

      <JourneyCard>
        <Toggle
          icon="sunny-outline"
          label={t('remindersAdhkar')}
          body={t('remindersAdhkarBody')}
          value={reminders.adhkar}
          disabled={!place}
          onChange={(v) => change({ ...reminders, adhkar: v }, v)}
        />
        <Toggle
          icon="calendar-outline"
          label={t('remindersFasting')}
          body={t('remindersFastingBody')}
          value={reminders.fasting}
          onChange={(v) => change({ ...reminders, fasting: v }, v)}
        />
      </JourneyCard>

      <Note icon="notifications-outline">{t('remindersLocalNote')}</Note>
    </JourneyPage>
  );
}
