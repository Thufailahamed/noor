import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Camera, Scale } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { ProgressComparison } from '@/components/charts/ProgressComparison';

export default function TransformationCompareScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Transformation comparison" subtitle="Sample comparison · no photos uploaded" />
      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
          <AppText variant="cardTitle">Example transformation summary</AppText>
          <Badge label="Sample data" tone="demo" />
        </View>
        <ProgressComparison
          beforeLabel="8 weeks ago"
          afterLabel="Today"
          items={[
            { label: 'Weight', before: '80.0 kg', after: '78.4 kg', delta: '-1.6 kg', trend: 'down', upIsGood: false },
            { label: 'Workouts / week', before: '1', after: '3', delta: '+2', trend: 'up', upIsGood: true },
            { label: 'Avg hydration', before: '1.4 L', after: '2.1 L', delta: '+0.7 L', trend: 'up', upIsGood: true },
            { label: 'Goblet squat', before: '8 kg', after: '12 kg', delta: '+4 kg', trend: 'up', upIsGood: true },
          ]}
        />
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[4] }}>
          These sample values illustrate how comparison will look. They are not your live records or a medical assessment.
        </AppText>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
          Photo comparison
        </AppText>
        <AppText variant="supporting" tone="secondary">
          Progress photos are private by default and are never uploaded or selected. In a future update, comparison will require explicit photo selection on your device.
        </AppText>
      </AppCard>

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="Log weight" icon={Scale} onPress={() => router.push('/progress/weight')} />
        <AppButton label="Progress photos info" icon={Camera} variant="secondary" onPress={() => router.push('/progress/photos')} />
        <AppButton label="Go back" variant="ghost" onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}
