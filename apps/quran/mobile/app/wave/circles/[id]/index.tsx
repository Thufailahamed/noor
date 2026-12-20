/** One circle: its lanterns and its choices. */
import { spacing } from '@noor/design-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useT } from '../../../../src/store';
import { CIRCLE_TYPE_LABEL, useCircle } from '../../../../src/wave/circles';
import { useWaveDirection } from '../../../../src/wave/hooks';
import { waveScreen } from '../../../../src/wave/screen';
import { remote } from '../../../../src/wave/services';
import { useWave } from '../../../../src/wave/store';
import { wave } from '../../../../src/wave/tokens';
import type { LanternCircle } from '../../../../src/wave/types';
import { Confirm, Lantern, LANTERN_LABEL, NavRow, Notice, SectionTitle, W, WaveButton, WavePage } from '../../../../src/wave/ui';

function Circle() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  if (!circle)
    return (
      <WavePage title={t('waveCircles')} fallback="/wave/circles">
        <Notice>{t('waveCircleNotFound')}</Notice>
      </WavePage>
    );
  return <CircleDetails circle={circle} />;
}

function CircleDetails({ circle: c }: { circle: LanternCircle }) {
  const t = useT();
  const { row } = useWaveDirection();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const owner = c.role === 'owner';
  const remove = async () => {
    setAsking(false);
    if (c.status === 'draft') useWave.getState().deleteCircle(c.id);
    else if (!(await remote.circles.leave(c.id)).ok) return setFailed(true);
    if (router.canGoBack()) router.back();
    else router.replace('/wave/circles');
  };
  const to = (page: 'members' | 'invite' | 'preferences') => () => router.push({ pathname: `/wave/circles/[id]/${page}`, params: { id: c.id } });
  return (
    <WavePage title={c.name} lead={c.intention || t(CIRCLE_TYPE_LABEL[c.type])} identity="dhikr" tag={c.status === 'draft' ? t('waveCircleDraft') : t(CIRCLE_TYPE_LABEL[c.type])} fallback="/wave/circles">
      <View style={{ flexDirection: row, flexWrap: 'wrap', gap: spacing.lg, justifyContent: 'center', paddingVertical: spacing.sm }}>
        {c.members.map((m) => (
          <View key={m.id} accessible accessibilityLabel={`${m.isMe ? t('waveCircleYou') : m.name}, ${t(LANTERN_LABEL[m.lantern])}`} style={{ alignItems: 'center', width: 92, gap: 4 }}>
            <Lantern state={m.lantern} />
            <W as="support" center numberOfLines={2}>
              {m.isMe ? t('waveCircleYou') : m.name}
            </W>
            <W as="meta" center color={wave.secondary}>
              {t(LANTERN_LABEL[m.lantern])}
            </W>
          </View>
        ))}
      </View>
      {c.members.length === 1 ? <Notice icon="people-outline">{t('waveCircleOnlyYou')}</Notice> : null}
      <View>
        <NavRow icon="person-add-outline" title={t('waveCircleInvite')} tag={c.status === 'draft' ? t('waveNotYet') : undefined} onPress={to('invite')} />
        <NavRow icon="people-outline" title={t('waveCircleManage')} onPress={to('members')} />
        <NavRow icon="options-outline" title={t('waveCirclePrefs')} onPress={to('preferences')} last />
      </View>
      <SectionTitle>{t('waveCirclePrivacyTitle')}</SectionTitle>
      <Notice icon="eye-off-outline">{t('waveCirclePrivacyBody')}</Notice>
      {failed ? <Notice icon="alert-circle-outline">{t('waveFailed')}</Notice> : null}
      <WaveButton kind="secondary" danger label={t(owner ? 'waveCircleDelete' : 'waveCircleLeave')} onPress={() => setAsking(true)} />
      <Confirm
        visible={asking}
        danger
        title={t(owner ? 'waveCircleDeleteTitle' : 'waveCircleLeaveTitle')}
        body={t(owner ? 'waveCircleDeleteBody' : 'waveCircleLeaveBody')}
        confirm={t(owner ? 'waveCircleDelete' : 'waveCircleLeave')}
        onClose={() => setAsking(false)}
        onConfirm={() => void remove()}
      />
    </WavePage>
  );
}

export default waveScreen(Circle, 'lanternCircles');
