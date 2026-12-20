import { t } from '@noor-together/localization';
import { PermissionPrompt, Screen, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { OnboardingProgress } from '../../src/features/onboarding-progress';
import { useAction } from '../../src/lib/hooks';
import { enablePush } from '../../src/lib/push';

export default function NotificationPermission() {
  const toast = useToast();
  const next = () => router.push('/onboarding/style');
  const enable = useAction(enablePush, {
    onDone: (result) => {
      if (result === 'denied') toast({ message: t('onboarding.notifications.denied') });
      next();
    },
  });
  return (
    <Screen header={<OnboardingProgress step={4} />} onBack={() => router.back()}>
      <PermissionPrompt title={t('onboarding.notifications.title')} body={`${t('onboarding.notifications.promptBody')} ${t('onboarding.notifications.body')}`}
        allowLabel={t('onboarding.notifications.allow')} laterLabel={t('onboarding.notifications.later')} loading={enable.isPending}
        onAllow={() => enable.mutate(undefined)} onLater={next} />
    </Screen>
  );
}
