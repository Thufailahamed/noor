/** Pairing: create and share a code, accept a request, and celebrate. Security lives on the server; nothing here changes it. */
import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import type { CreatedInvitation } from '@noor-together/types';
import { Button, ErrorState, Illustration, Loading, Row, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { router, useCanGoBack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Share, View } from 'react-native';
import { Celebration, CodeDisplay, PairingStage, QrCode } from '../../src/features/pairing';
import { api, errorText } from '../../src/lib/api';
import { useAction, useMe, usePairing } from '../../src/lib/hooks';

export default function Invite() {
  const canGoBack = useCanGoBack();
  const pairing = usePairing();
  const me = useMe().data;
  const { colors, feedback } = useTheme();
  const onboarded = Boolean(me?.onboardedAt);
  // The code is shown once, from the create response. The server keeps only its hash.
  const [created, setCreated] = useState<CreatedInvitation | null>(null);
  const [showQr, setShowQr] = useState(false);
  const invalidate = [['pairing'], ['me']];
  const invite = useAction(async () => {
    if (!pairing.data?.couple) await api.couple.create(null);
    return api.couple.invite();
  }, { invalidate, onDone: setCreated });
  const accept = useAction(api.couple.accept, { invalidate });
  const reject = useAction(api.couple.reject, { invalidate });
  const revoke = useAction(api.couple.revoke, { invalidate, onDone: () => setCreated(null) });

  const data = pairing.data;
  const open = data?.outgoing;
  const paired = data?.couple?.status === 'paired';
  const partnerName = data?.couple?.partner?.displayName ?? (open?.status === 'requested' ? open.requester?.displayName ?? null : null);
  const celebrated = useRef(false);
  useEffect(() => {
    if (paired && !celebrated.current) { celebrated.current = true; feedback.success(); }
  }, [paired, feedback]);
  const next = () => (onboarded ? router.replace('/home') : router.push('/onboarding/notifications'));
  const myName = me?.profile.displayName ?? t('common.you');

  return (
    <Screen title={paired ? t('onboarding.invite.paired') : t('onboarding.invite.title')} subtitle={paired ? t('onboarding.invite.pairedBody', { name: partnerName ?? t('common.spouse') }) : t('onboarding.invite.body')}
      onBack={canGoBack ? () => router.back() : undefined} onRefresh={() => void pairing.refetch()}
      footer={<Button label={t(paired ? 'onboarding.invite.enter' : 'onboarding.invite.later')} variant={paired ? 'primary' : 'tertiary'} onPress={next} />}>
      {pairing.isLoading ? <Loading /> : pairing.isError ? <ErrorState message={errorText(pairing.error)} onRetry={() => void pairing.refetch()} /> : (
        <>
          {paired ? <Celebration /> : null}
          <PairingStage me={myName} myRole={me?.preferences.role} partner={partnerName} joined={paired} />
          {paired ? null : open?.status === 'requested' ? (
            <Stack gap={space.sm} style={{ padding: space.lg, borderRadius: 24, backgroundColor: colors.primarySoft }}>
              <Text variant="heading" center>{t('onboarding.invite.request', { name: open.requester?.displayName ?? open.requester?.email ?? '' })}</Text>
              {open.requester?.email ? <Text variant="small" muted center>{open.requester.email}</Text> : null}
              <Text variant="small" muted center>{t('onboarding.invite.requestNote')}</Text>
              <Button label={t('onboarding.invite.accept')} icon="heart" loading={accept.isPending} onPress={() => accept.mutate(open.id)} />
              <Button label={t('onboarding.invite.reject')} variant="tertiary" loading={reject.isPending} onPress={() => reject.mutate(open.id)} />
            </Stack>
          ) : created && open?.id === created.id ? (
            <Stack gap={space.md}>
              <CodeDisplay code={created.code} />
              <Row gap={space.xs} style={{ justifyContent: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.reward }} />
                <Text variant="small" muted>{t('onboarding.invite.waiting')}</Text>
              </Row>
              <Button label={t('onboarding.invite.share')} icon="share-outline" onPress={() => void Share.share({ message: t('onboarding.invite.shareText', { link: created.link, code: created.code }) })} />
              <Button label={t(showQr ? 'pairing.hideQr' : 'pairing.showQr')} variant="secondary" icon="qr-code-outline" onPress={() => setShowQr(!showQr)} />
              {showQr ? <QrCode value={created.link} /> : null}
              <Text variant="caption" muted center>{t('onboarding.invite.expiry')}</Text>
              <Button label={t('onboarding.invite.revoke')} variant="tertiary" loading={revoke.isPending} onPress={() => revoke.mutate(open.id)} />
            </Stack>
          ) : (
            <Stack gap={space.sm}>
              {open ? (
                <Stack gap={space.xs} style={{ alignItems: 'center' }}>
                  <Illustration name="waiting" width={140} />
                  <Text muted center>{t('onboarding.invite.openNoCode')}</Text>
                </Stack>
              ) : null}
              <Button label={t(open ? 'onboarding.invite.newCode' : 'onboarding.invite.generate')} icon="sparkles-outline" loading={invite.isPending} onPress={() => invite.mutate(undefined)} />
              {open ? <Button label={t('onboarding.invite.revoke')} variant="tertiary" loading={revoke.isPending} onPress={() => revoke.mutate(open.id)} /> : null}
            </Stack>
          )}
        </>
      )}
    </Screen>
  );
}
