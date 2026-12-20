/** One wave: what it is, when it opens, how long to stay, and what stays private. */
import { useLocalSearchParams, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import type { StringKey } from '../../../src/i18n';
import { useNow } from '../../../src/life';
import { useT } from '../../../src/store';
import { useOpenContent } from '../../../src/wave/actions';
import { waveById } from '../../../src/wave/catalog';
import { useAvailabilityText, useFill, useNumber, useScheduler, useSessionView } from '../../../src/wave/hooks';
import { Presence, useBegin, useReminder } from '../../../src/wave/parts';
import { isPublicWave } from '@noor/validation';
import { defaultVisibility, usePresenceAvailable, type Visibility } from '../../../src/wave/presence';
import { VisibilityChoice } from '../../../src/wave/presence/components';
import { canJoin } from '../../../src/wave/schedule';
import { waveScreen } from '../../../src/wave/screen';
import { isRunning } from '../../../src/wave/session';
import { wave as tokens } from '../../../src/wave/tokens';
import type { DurationOption, WaveDefinition, WaveSchedule } from '../../../src/wave/types';
import { Choices, NavRow, Notice, NotificationsBlocked, SectionTitle, SettingRow, W, WaveButton, WavePage } from '../../../src/wave/ui';

const WHEN: Record<WaveSchedule['kind'], StringKey> = {
  always: 'waveWhenAlways',
  salah: 'waveWhenSalah',
  'after-salah': 'waveWhenAfterSalah',
  'fajr-to-sunrise': 'waveWhenFajr',
  'asr-to-maghrib': 'waveWhenEvening',
  friday: 'waveWhenFriday',
  night: 'waveWhenNight',
  hijri: 'waveWhenSeason',
};
const whenKey = (s: WaveSchedule): StringKey => (s.kind === 'night' && s.part === 'last-third' ? 'waveWhenLastThird' : WHEN[s.kind]);

function Details() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const found = waveById(id);
  if (!found)
    return (
      <WavePage title={t('waveWaves')} fallback="/wave/waves">
        <Notice action={<WaveButton kind="secondary" label={t('waveSeeWaves')} onPress={() => router.replace('/wave/waves')} />}>{t('waveNotFound')}</Notice>
      </WavePage>
    );
  return <WaveDetails key={found.id} wave={found} />;
}

function WaveDetails({ wave: w }: { wave: WaveDefinition }) {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const now = useNow(1000);
  const availability = useScheduler().availability(w, now);
  const when = useAvailabilityText()(availability, now, true);
  const [minutes, setMinutes] = useState<DurationOption>(w.defaultDuration);
  const [visibility, setVisibility] = useState<Visibility>(defaultVisibility);
  const presenceOpen = usePresenceAvailable();
  const publicOffered = presenceOpen && isPublicWave(w.id);
  const reminder = useReminder(w.id);
  const open = useOpenContent();
  const { begin, dialog } = useBegin();
  const { session, view } = useSessionView(5000);
  const here = session?.waveId === w.id && view && isRunning(view.status);
  const joinable = canJoin(availability);

  const footer = here ? (
    <WaveButton label={t('waveReturn')} onPress={() => router.push('/wave/session')} />
  ) : joinable ? (
    <WaveButton
      label={t(publicOffered && visibility !== 'private' ? 'presenceBeginPublicly' : publicOffered ? 'presenceBeginPrivately' : 'waveJoin')}
      onPress={() => begin(w, minutes, undefined, publicOffered ? visibility : 'private')}
    />
  ) : w.remindBefore !== null ? (
    <WaveButton icon={reminder.on ? 'notifications' : 'notifications-outline'} label={t(reminder.on ? 'waveReminderOn' : 'waveRemind')} onPress={reminder.toggle} />
  ) : (
    <W as="support" center color={tokens.secondary}>
      {when}
    </W>
  );

  return (
    <WavePage title={t(w.name)} lead={t(w.summary)} identity={w.identity} fallback="/wave/waves" footer={footer}>
      <W>{t(w.about)}</W>

      <View style={{ gap: 6 }}>
        <SectionTitle>{t('waveWhen')}</SectionTitle>
        <W as="card" accessibilityLiveRegion="none">
          {when}
        </W>
        <W as="support" color={tokens.secondary}>
          {t(whenKey(w.schedule))}
        </W>
        {w.schedule.kind === 'always' ? null : (
          <W as="support" color={tokens.muted}>
            {t('waveWhenNote')}
          </W>
        )}
        {availability.state === 'needs-place' ? <WaveButton kind="secondary" label={t('waveChoosePlace')} onPress={() => router.push('/life/settings')} style={{ marginTop: 6 }} /> : null}
        {w.remindBefore !== null && joinable ? <SettingRow title={t('waveRemind')} value={reminder.on} onChange={reminder.toggle} last /> : null}
        {reminder.blocked ? <NotificationsBlocked /> : null}
      </View>

      <View style={{ gap: 10 }}>
        <SectionTitle>{t('waveLength')}</SectionTitle>
        {w.durations.length > 1 ? (
          <>
            <Choices
              label={t('waveLength')}
              value={minutes ?? 0}
              onChange={(m) => setMinutes(m === 0 ? null : (m as DurationOption))}
              options={w.durations.map((d) => ({
                key: d ?? 0,
                label: d === null ? t('waveOpenEnded') : number(d),
                spoken: d === null ? t('waveOpenEndedLong') : say('waveMinutesLong', { count: number(d) }),
              }))}
            />
            <W as="support" color={tokens.muted}>
              {t('waveLengthNote')}
            </W>
          </>
        ) : (
          <W as="support" color={tokens.secondary}>
            {t('waveLengthOpenOnly')}
          </W>
        )}
      </View>

      <View>
        <SectionTitle>{t(publicOffered ? 'presenceHowTitle' : 'wavePrivacy')}</SectionTitle>
        {publicOffered ? (
          <View style={{ marginTop: 8 }}>
            <VisibilityChoice wave={w.id} value={visibility} onChange={setVisibility} />
          </View>
        ) : (
          <View style={{ gap: 6, marginTop: 8 }}>
            <W as="card">{t('wavePrivateSession')}</W>
            <W as="support" color={tokens.secondary}>
              {t('wavePrivateSessionBody')}
            </W>
          </View>
        )}
      </View>

      <View style={{ gap: 6 }}>
        <SectionTitle>{t('wavePresence')}</SectionTitle>
        <Presence waveId={w.id} />
      </View>

      <View>
        <SectionTitle>{t('waveWith')}</SectionTitle>
        {w.content.kind === 'none' ? null : <NavRow icon="open-outline" title={t(w.contentLabel)} onPress={() => open(w)} />}
        <Notice icon="moon-outline">{t('waveScreenFreeBody')}</Notice>
      </View>
      {dialog}
    </WavePage>
  );
}

export default waveScreen(Details, 'worshipWaves');
