import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useT } from '../../../../src/store';
import { useCircle } from '../../../../src/wave/circles';
import { useFill } from '../../../../src/wave/hooks';
import { waveScreen } from '../../../../src/wave/screen';
import { remote } from '../../../../src/wave/services';
import { wave } from '../../../../src/wave/tokens';
import { Lantern, Notice, Row, W, WaveIconButton, WavePage } from '../../../../src/wave/ui';

function Members() {
  const t = useT();
  const say = useFill();
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const [failed, setFailed] = useState(false);
  const [removed, setRemoved] = useState<string[]>([]);
  const remove = async (member: string) => {
    const done = (await remote.circles.removeMember(id, member)).ok;
    setFailed(!done);
    if (done) setRemoved((r) => [...r, member]);
  };
  return (
    <WavePage title={t('waveCircleMembers')} lead={circle?.name} fallback="/wave/circles">
      {circle ? (
        <View>
          {circle.members
            .filter((m) => !removed.includes(m.id))
            .map((m) => (
              <Row key={m.id} style={{ paddingVertical: 10 }}>
                <Lantern state={m.lantern} size={30} />
                <View style={{ flex: 1 }}>
                  <W as="card">{m.isMe ? t('waveCircleYou') : m.name}</W>
                  {m.role === 'owner' ? (
                    <W as="support" color={wave.secondary}>
                      {t('waveCircleOwner')}
                    </W>
                  ) : null}
                </View>
                {circle.role === 'owner' && !m.isMe ? <WaveIconButton icon="close" label={say('waveCircleRemove', { name: m.name })} onPress={() => void remove(m.id)} /> : null}
              </Row>
            ))}
          {circle.members.length === 1 ? <Notice icon="people-outline">{t('waveCircleOnlyYou')}</Notice> : null}
          {failed ? <Notice icon="alert-circle-outline">{t('waveFailed')}</Notice> : null}
        </View>
      ) : (
        <Notice>{t('waveCircleNotFound')}</Notice>
      )}
    </WavePage>
  );
}

export default waveScreen(Members, 'lanternCircles');
