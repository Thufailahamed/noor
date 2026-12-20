import { t } from '@noor-together/localization';
import { Loading, Screen } from '@noor-together/ui';
import { router } from 'expo-router';
import { OnboardingProgress } from '../../src/features/onboarding-progress';
import { ProfileForm } from '../../src/features/profile-form';
import { useMe } from '../../src/lib/hooks';

export default function ProfileSetup() {
  const me = useMe().data;
  return (
    <Screen header={<OnboardingProgress step={1} />} title={t('onboarding.profile.title')} subtitle={t('onboarding.profile.body')}>
      {me ? <ProfileForm me={me} compact submitLabel={t('common.continue')} onSaved={() => router.push('/onboarding/identity')} /> : <Loading layout="list" />}
    </Screen>
  );
}
