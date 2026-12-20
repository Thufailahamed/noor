import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, CodeInput, EmptyState, Screen, Stack, Text } from '@noor-together/ui';
import { router, useCanGoBack } from 'expo-router';
import { useState } from 'react';
import { Celebration, PairingStage } from '../../src/features/pairing';
import { api } from '../../src/lib/api';
import { useAction, useMe, usePairing } from '../../src/lib/hooks';
import { useSession } from '../../src/lib/state';

export default function Join() {
  const canGoBack = useCanGoBack();
  const pairing = usePairing();
  const me = useMe().data;
  const onboarded = Boolean(me?.onboardedAt);
  const pendingCode = useSession((s) => s.pendingCode);
  const [code, setCode] = useState((pendingCode ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 10));
  const invalidate = [['pairing'], ['me']];
  const join = useAction(() => api.couple.join(code), { invalidate, onDone: () => useSession.setState({ pendingCode: null }) });
  const cancel = useAction(api.couple.cancel, { invalidate });
  const incoming = pairing.data?.incoming;
  const paired = pairing.data?.couple?.status === 'paired';
  const partner = pairing.data?.couple?.partner?.displayName ?? incoming?.inviterName ?? null;
  const next = () => (onboarded ? router.replace('/home') : router.push('/onboarding/notifications'));
  const myName = me?.profile.displayName ?? t('common.you');
  return (
    <Screen title={paired ? t('onboarding.join.paired') : t('onboarding.join.title')} subtitle={paired ? undefined : t('onboarding.join.body')}
      onBack={canGoBack ? () => router.back() : undefined} onRefresh={() => void pairing.refetch()}
      footer={<Button label={t(paired ? 'onboarding.invite.enter' : 'common.skip')} variant={paired ? 'primary' : 'tertiary'} onPress={next} />}>
      {paired ? <Celebration /> : null}
      <PairingStage me={myName} myRole={me?.preferences.role} partner={partner} joined={paired} />
      {paired ? null : incoming?.status === 'requested' ? (
        <EmptyState art="waiting" title={t('onboarding.join.waiting', { name: incoming.inviterName ?? t('common.spouse') })} body={t('onboarding.join.waitingBody')}
          secondaryLabel={t('onboarding.join.cancel')} onSecondary={() => cancel.mutate(incoming.id)} compact />
      ) : (
        <Stack gap={space.md}>
          {incoming?.status === 'rejected' ? <Text muted center>{t('onboarding.join.rejected')}</Text> : null}
          {incoming?.status === 'expired' ? <Text muted center>{t('onboarding.join.expired')}</Text> : null}
          <CodeInput label={t('fields.inviteCode')} value={code} onChange={setCode} length={10} numeric={false} groups={5} compact autoFocus={!code} />
          <Button label={t('onboarding.join.submit')} loading={join.isPending} disabled={code.length !== 10} onPress={() => join.mutate(undefined)} />
        </Stack>
      )}
    </Screen>
  );
}
