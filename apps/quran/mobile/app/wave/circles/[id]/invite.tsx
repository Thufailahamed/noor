import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useT } from '../../../../src/store';
import { useCircle } from '../../../../src/wave/circles';
import { waveScreen } from '../../../../src/wave/screen';
import { remote, type FailureReason } from '../../../../src/wave/services';
import type { CircleInvitation } from '../../../../src/wave/types';
import { Notice, W, WaveButton, WavePage } from '../../../../src/wave/ui';

function Invite() {
  const t = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const circle = useCircle(id);
  const [invitation, setInvitation] = useState<CircleInvitation | null>(null);
  const [reason, setReason] = useState<FailureReason | null>(null);
  // A circle kept only on this device has nothing anyone else could join.
  const closed = circle?.status !== 'live' || reason === 'unavailable';
  const make = async () => {
    const result = await remote.invitations.create(id);
    if (result.ok) setInvitation(result.data);
    setReason(result.ok ? null : result.reason);
  };
  return (
    <WavePage title={t('waveCircleInvite')} lead={circle?.name} fallback="/wave/circles">
      {circle ? (
        <>
          <W>{t('waveCircleInviteLead')}</W>
          {invitation ? (
            <W as="title" selectable accessibilityLabel={`${t('waveCircleInviteCode')} ${invitation.code}`}>
              {invitation.code}
            </W>
          ) : (
            <WaveButton label={t('waveCircleInviteMake')} disabled={closed} onPress={() => void make()} />
          )}
          {closed ? <Notice>{t('waveCirclePreviewNote')}</Notice> : reason ? <Notice icon="alert-circle-outline">{t(reason === 'offline' ? 'waveOffline' : 'waveFailed')}</Notice> : null}
        </>
      ) : (
        <Notice>{t('waveCircleNotFound')}</Notice>
      )}
    </WavePage>
  );
}

export default waveScreen(Invite, 'lanternCircles');
