/** Lantern Circles: all circles, and what they never show. */
import { router } from 'expo-router';
import { View } from 'react-native';
import { useT } from '../../../src/store';
import { CIRCLE_TYPE_LABEL, useCircles } from '../../../src/wave/circles';
import { waveScreen } from '../../../src/wave/screen';
import { Empty, Lantern, NavRow, Notice, SectionTitle, Skeleton, WaveButton, WavePage } from '../../../src/wave/ui';

function Circles() {
  const t = useT();
  const { circles, live } = useCircles();
  return (
    <WavePage title={t('waveCircles')} lead={t('waveCircleLead')} identity="dhikr" tag={t('wavePreview')}>
      <Notice>{t('waveCirclePreviewNote')}</Notice>
      {live.state === 'loading' && !circles.length ? (
        <Skeleton />
      ) : circles.length ? (
        <View>
          {circles.map((c, i) => (
            <NavRow
              key={c.id}
              lead={<Lantern state={c.members.some((m) => m.lantern === 'together') ? 'together' : 'available'} size={34} />}
              title={c.name}
              detail={[t(CIRCLE_TYPE_LABEL[c.type]), c.status === 'draft' ? t('waveCircleDraft') : null].filter(Boolean).join(' · ')}
              onPress={() => router.push({ pathname: '/wave/circles/[id]', params: { id: c.id } })}
              last={i === circles.length - 1}
            />
          ))}
        </View>
      ) : (
        <Empty title={t('waveCircleEmpty')} body={t('waveCircleEmptyBody')} />
      )}
      <WaveButton icon="add" label={t('waveCircleNew')} onPress={() => router.push('/wave/circles/new')} />
      <SectionTitle>{t('waveCirclePrivacyTitle')}</SectionTitle>
      <Notice icon="eye-off-outline">{t('waveCirclePrivacyBody')}</Notice>
      <NavRow icon="people-outline" title={t('waveCircleExisting')} detail={t('waveCircleExistingDetail')} onPress={() => router.push('/circles')} last />
    </WavePage>
  );
}

export default waveScreen(Circles, 'lanternCircles');
