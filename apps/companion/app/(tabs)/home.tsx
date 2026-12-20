import { countdown } from '@noor/lifestyle';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, useRef, useEffect } from 'react';
import { ActivityRow } from '../../src/companion/activity-row';
import { say, welcome, situationFor, type Situation } from '../../src/companion/dialogue';
import { dayPhase } from '../../src/companion/model';
import { Scene } from '../../src/companion/scene';
import { useCompanion } from '../../src/companion/store';
import { useDay } from '../../src/companion/use-day';
import { fill } from '../../src/i18n-life';
import { LinkRow, SubScreen, FeatureGrid } from '../../src/kit';
import { prayerLabel, useFormatTime, hijriLabel, useHijri, useHijriToday } from '../../src/life';
import { countdownText } from '../../src/life-ui';
import { maybeAutoPrompt } from '../../src/premium-prompt';
import { useStore, useT } from '../../src/store';
import { IconButton, ProgressBar, SectionTitle } from '../../src/ui';

export default function Home() {
  const t = useT();
  const language = useStore((s) => s.language);
  const profile = useCompanion((s) => s.profile);
  const time = useFormatTime();
  const { now, day, next, minutesToNext, activities, done, ayahsReadToday, dailyTarget } = useDay();
  const { memory, salahLog, trip } = useCompanion();
  const ar = language === 'ar';
  const hijri = useHijri();
  const today = useHijriToday(now);
  const date =
    hijriLabel(hijri, today, language) +
    '  ·  ' +
    new Date(day + 'T12:00:00').toLocaleDateString(language, { month: 'short', day: 'numeric' });
  const [feedback, show] = useState<'prayer' | 'done' | 'wave' | null>(null);
  const previous = useRef({ day, done, log: salahLog[day] });
  useEffect(() => {
    const last = previous.current;
    const log = salahLog[day];
    if (day === last.day && done > last.done) {
      const prayer = activities.some(
        (a) => a.type === 'prayer' && log?.[a.prayer] === 'done' && last.log?.[a.prayer] !== 'done',
      );
      show(prayer ? 'prayer' : 'done');
    }
    previous.current = { day, done, log };
  }, [day, done, salahLog, activities]);
  useEffect(() => {
    if (feedback) {
      const id = setTimeout(() => show(null), 5500);
      return () => clearTimeout(id);
    }
  }, [feedback]);
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => maybeAutoPrompt(), 2500);
      return () => clearTimeout(timer);
    }, []),
  );

  const remaining = activities.length - done;
  const situation: Situation =
    feedback === 'wave' ? 'tap' : feedback ? 'done' : situationFor(dayPhase(now.getHours()), minutesToNext, remaining);
  const phase = dayPhase(now.getHours());
  const hour = now.getHours();
  const greeting = ar
    ? hour < 12
      ? 'صباح الخير'
      : 'مساء الخير'
    : hour < 12
      ? 'Good morning'
      : hour < 17
        ? 'Good afternoon'
        : 'Good evening';
  const line =
    feedback === 'prayer'
      ? ar
        ? 'هل نقرأ أذكار ما بعد الصلاة؟'
        : 'Would you like to open the after-prayer adhkar?'
      : situation === 'greet'
        ? welcome({
            day,
            hour,
            hijri: hijri(today),
            language,
            personality: profile.personality,
            name: memory.enabled ? memory.name : undefined,
          })
        : say(situation, profile.personality, language, {
            prayer: next ? t(prayerLabel(next.name, next.day)) : '',
            time: next ? countdownText(now, next.time) : '',
          });
  const block = hour < 12 ? 'morning' : hour < 17 ? 'day' : hour < 21 ? 'evening' : 'bedtime';
  const upcoming = activities
    .filter((a) => !a.done)
    .sort((a, b) => Number(b.block === block) - Number(a.block === block))
    .slice(0, 4);
  const left = next ? countdown(now, next.time) : null;

  return (
    <SubScreen
      tab
      eyebrow={date}
      title={profile.species === 'off' ? greeting : profile.name || 'Lulu'}
      trailing={<IconButton icon="settings-outline" label={t('settings')} onPress={() => router.push('/settings')} />}
    >
      <Scene
        profile={profile}
        line={line}
        height={336}
        mood={feedback === 'wave' ? 'waving' : feedback ? 'celebrating' : 'idle'}
      />
      <FeatureGrid
        items={[
          {
            key: 'talk',
            icon: 'chatbubble-ellipses-outline',
            label: ar ? 'تحدث' : 'Talk',
            onPress: () => router.push('/companion'),
          },
          {
            key: 'play',
            icon: profile.species === 'off' ? 'book-outline' : 'hand-left-outline',
            label: profile.species === 'off' ? t('cReadQuran') : ar ? 'حيّني' : 'Wave',
            onPress: () => (profile.species === 'off' ? router.push('/quran') : show('wave')),
          },
          {
            key: 'world',
            icon: 'color-palette-outline',
            label: ar ? 'تخصيص' : 'Customize',
            onPress: () => router.push('/world'),
          },
        ]}
      />
      {trip ? (
        <LinkRow
          icon="compass-outline"
          title={
            now.getTime() >= trip.end
              ? ar
                ? 'الهدية جاهزة'
                : 'Adventure gift ready'
              : ar
                ? 'الرحلة مستمرة'
                : 'Adventure in progress'
          }
          onPress={() => router.push('/world')}
        />
      ) : null}
      {feedback === 'prayer' ? (
        <LinkRow
          icon="leaf-outline"
          title={ar ? 'أذكار بعد الصلاة' : 'After-prayer adhkar'}
          onPress={() => router.push('/life/adhkar/after-prayer')}
        />
      ) : null}
      {phase === 'night' && situation === 'night' ? (
        <LinkRow icon="moon-outline" title={t('cSleepAdhkar')} onPress={() => router.push('/life/adhkar/sleep')} />
      ) : null}
      <LinkRow
        icon="time-outline"
        title={
          next && left
            ? `${t('cNextPrayer')}: ${t(prayerLabel(next.name, next.day))} ${time(next.time)}`
            : t('cSetPlace')
        }
        detail={next ? `${t('cIn')} ${countdownText(now, next.time)}` : undefined}
        onPress={() => router.push(next ? '/life/prayer' : '/life/settings')}
      />
      {hijri(today).month === 9 ? (
        <LinkRow
          icon="moon-outline"
          title={ar ? 'خطة رمضان' : 'Ramadan planner'}
          onPress={() => router.push('/life/ramadan')}
        />
      ) : null}
      <SectionTitle
        title={t('cTodayJourney')}
        action={fill(t('cOfDone'), { done, total: activities.length })}
        onAction={() => router.push('/journey')}
      />
      <ProgressBar value={activities.length ? done / activities.length : 0} />
      {upcoming.map((a) => (
        <ActivityRow key={a.id} activity={a} day={day} />
      ))}
      {dailyTarget > 0 ? (
        <LinkRow
          icon="book-outline"
          title={t('cQuranToday')}
          detail={`${ayahsReadToday} / ${dailyTarget}`}
          onPress={() => router.push('/quran')}
        />
      ) : null}
      {memory.enabled ? (
        <LinkRow
          icon="timer-outline"
          title={memory.minutes + (ar ? ' دقائق للقراءة' : ' minutes for reading')}
          detail={say('quran', profile.personality, language)}
          onPress={() => router.push('/quran')}
        />
      ) : null}
      <LinkRow
        icon="school-outline"
        title={ar ? 'مراجعة السور' : 'Practise surah names'}
        onPress={() => router.push('/practice')}
      />
      <LinkRow
        icon="footsteps-outline"
        title={ar ? 'أرشدني خلال اليوم' : 'Guide me through today'}
        onPress={() => router.push({ pathname: '/companion', params: { mode: 'guide' } })}
      />
      <LinkRow
        icon="chatbubble-ellipses-outline"
        title={fill(t('cTalk'), { name: profile.name })}
        onPress={() => router.push('/companion')}
      />
      <LinkRow icon="grid-outline" title={t('cAllFeatures')} onPress={() => router.push('/explore')} />
    </SubScreen>
  );
}
