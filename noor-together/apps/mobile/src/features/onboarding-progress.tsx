import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Row, Text, useTheme } from '@noor-together/ui';
import { View } from 'react-native';

export const onboardingSteps = 4;
/** Step indicator for account setup: profile, you, your space, reminders. */
export function OnboardingProgress({ step }: { step: number }) {
  const { colors } = useTheme();
  return (
    <Row gap={space.sm} accessible accessibilityRole="progressbar" accessibilityLabel={t('onboarding.stepOf', { current: step, total: onboardingSteps })}
      accessibilityValue={{ min: 1, max: onboardingSteps, now: step }}>
      <Row gap={4} style={{ flex: 1 }}>
        {Array.from({ length: onboardingSteps }, (_, i) => (
          <View key={i} style={{ flex: i === step - 1 ? 2 : 1, height: 6, borderRadius: radius.pill, backgroundColor: i < step ? colors.primary : colors.border }} />
        ))}
      </Row>
      <Text variant="caption" weight="bold" color={colors.primaryText}>{t('onboarding.stepOf', { current: step, total: onboardingSteps })}</Text>
    </Row>
  );
}
