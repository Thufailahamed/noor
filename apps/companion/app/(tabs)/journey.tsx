import { ROUTINES } from '../../src/companion/model';
import { useStore } from '../../src/store';
import { Toggle } from '../../src/kit';
import Ionicons from '@expo/vector-icons/Ionicons';
import { SALAH } from '@noor/lifestyle';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { ActivityRow } from '../../src/companion/activity-row';
import { useCompanion } from '../../src/companion/store';
import { useDay } from '../../src/companion/use-day';
import { BLOCKS, type Block } from '../../src/daily/journey';
import { consistency } from '../../src/habits/engine';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { Chips, LinkRow, Note, SectionCard, SubScreen, useDirection } from '../../src/kit';
import { prayerLabel } from '../../src/life';
import { EXTRA_PRAYERS, summary, type PrayerStatus, type TrackedPrayer } from '../../src/salah/tracker';
import { useT } from '../../src/store';
import { SectionTitle, T } from '../../src/ui';

const BLOCK_LABEL: Record<Block, StringKey> = {
  morning: 'cMorning',
  day: 'cDay',
  evening: 'cEvening',
  bedtime: 'cBedtime',
};
const EXTRA_LABEL: Record<(typeof EXTRA_PRAYERS)[number], StringKey> = {
  witr: 'cWitr',
  duha: 'cDuha',
  tahajjud: 'cTahajjud',
  sunnah: 'cSunnahPrayer',
  taraweeh: 'cTaraweeh',
};
const STATUS_LABEL: Record<PrayerStatus | 'none', StringKey> = {
  done: 'cPrayed',
  exempt: 'cExempt',
  skip: 'cSkip',
  none: 'cNotRecorded',
};
const STATUSES = ['none', 'done', 'exempt', 'skip'] as const;

export default function Journey() {
  const t = useT();
  const { row } = useDirection();
  const { day, activities } = useDay();
  const ar = useStore((s) => s.language) === 'ar';
  const { profile, setProfile, habits, habitLog, salahLog, logSalah } = useCompanion();
  const [range, setRange] = useState<7 | 30>(7);
  const [editing, setEditing] = useState<TrackedPrayer | null>(null);

  const prayers = summary(salahLog, day, range);
  const done = consistency(habits, habitLog, day, range);

  const salahRow = (name: TrackedPrayer, label: string) => {
    const status = salahLog[day]?.[name] ?? 'none';
    return (
      <View key={name} style={{ gap: 6 }}>
        <View style={{ flexDirection: row, justifyContent: 'space-between', alignItems: 'center', minHeight: 40 }}>
          <T variant="label">{label}</T>
          <T
            variant="caption"
            secondary
            accessibilityRole="button"
            accessibilityLabel={`${label}: ${t(STATUS_LABEL[status])}`}
            onPress={() => setEditing(editing === name ? null : name)}
            style={{ padding: 10 }}
          >
            {t(STATUS_LABEL[status])} <Ionicons name="chevron-down" size={12} />
          </T>
        </View>
        {editing === name ? (
          <Chips
            options={STATUSES.map((s) => ({ key: s, label: t(STATUS_LABEL[s]) }))}
            value={status}
            onChange={(s) => {
              logSalah(day, name, s === 'none' ? null : s);
              setEditing(null);
            }}
          />
        ) : null}
      </View>
    );
  };

  return (
    <SubScreen tab title={t('tabJourneyMain')}>
      <SectionCard title={ar ? 'روتيني' : 'My routine'}>
        <Chips
          options={ROUTINES.map((key, i) => ({
            key,
            label: (ar
              ? ['متوازن', 'خفيف', 'القرآن', 'الصلاة', 'التعلّم', 'مسلم جديد', 'رمضان', 'مخصص']
              : ['Balanced', 'Minimal', 'Quran', 'Salah', 'Learning', 'New Muslim', 'Ramadan', 'Custom'])[i]!,
          }))}
          value={profile.routine ?? 'balanced'}
          onChange={(routine) => setProfile({ routine })}
        />
        {profile.routine === 'custom'
          ? (
              [
                'morningAdhkar',
                'readQuran',
                'reviewHifz',
                'kahf',
                'learnDua',
                'eveningAdhkar',
                'reflect',
                'sleepAdhkar',
              ] as const
            ).map((key, i) => (
              <Toggle
                key={key}
                label={t(
                  (
                    [
                      'cMorningAdhkar',
                      'cReadQuran',
                      'cReviewHifz',
                      'cKahf',
                      'cLearnDua',
                      'cEveningAdhkar',
                      'cReflections',
                      'cSleepAdhkar',
                    ] as const
                  )[i]!,
                )}
                value={!!profile.custom?.includes(key)}
                onChange={(v) =>
                  setProfile({
                    custom: v ? [...(profile.custom ?? []), key] : profile.custom?.filter((k) => k !== key),
                  })
                }
              />
            ))
          : null}
        {profile.routine === 'ramadan' ? (
          <LinkRow icon="moon-outline" title={ar ? 'رمضان' : 'Ramadan'} onPress={() => router.push('/life/ramadan')} />
        ) : null}
      </SectionCard>
      {BLOCKS.filter((block) => activities.some((a) => a.block === block)).map((block) => (
        <View key={block} style={{ gap: 8 }}>
          <SectionTitle title={t(BLOCK_LABEL[block])} />
          {activities
            .filter((a) => a.block === block)
            .map((a) => (
              <ActivityRow key={a.id} activity={a} day={day} />
            ))}
        </View>
      ))}
      <LinkRow icon="add-circle-outline" title={t('cManageHabits')} onPress={() => router.push('/habits')} />

      <SectionCard title={t('cSalahToday')}>
        {SALAH.map((name) => salahRow(name, t(prayerLabel(name, day))))}
        <SectionTitle title={t('cExtraPrayers')} />
        {EXTRA_PRAYERS.map((name) => salahRow(name, t(EXTRA_LABEL[name])))}
        <Note icon="lock-closed-outline">{t('cPrivate')}</Note>
      </SectionCard>

      <SectionCard title={t('cConsistency')}>
        <Chips
          options={[
            { key: 7, label: t('cWeek') },
            { key: 30, label: t('cMonth') },
          ]}
          value={range}
          onChange={setRange}
        />
        <T variant="title">{fill(t('cPrayersRecorded'), { n: prayers.done })}</T>
        <T variant="title">{fill(t('cHabitsDone'), { done: done.done, total: done.due })}</T>
        <Note>{t('cAppProgressNote')}</Note>
      </SectionCard>

      <LinkRow icon="book-outline" title={t('cQuranJourney')} onPress={() => router.push('/journey/quran')} />
      <LinkRow icon="moon-outline" title={t('cPrayerTools')} onPress={() => router.push('/life')} />
      <LinkRow icon="restaurant-outline" title={t('cFasting')} onPress={() => router.push('/life/fasting')} />
      <LinkRow icon="create-outline" title={t('cReflections')} onPress={() => router.push('/journey/reflections')} />
      <LinkRow icon="stats-chart-outline" title={t('cProgress')} onPress={() => router.push('/progress')} />
    </SubScreen>
  );
}
