import React from 'react';
import { Camera, LockKeyhole, ShieldCheck } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';

export default function ProgressPhotosScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Progress photos" subtitle="Private by default · never uploaded" />
      <AppCard variant="feature" padding={spacing[6]} style={{ marginBottom: spacing[4] }}>
        <View style={{ width: 64, height: 64, borderRadius: radii.card, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing[4] }}>
          <AppIcon icon={Camera} size={28} color={colors.primaryDark} />
        </View>
        <Badge label="Planned" tone="demo" />
        <AppText variant="section" style={{ marginTop: spacing[3] }}>
          A private visual timeline
        </AppText>
        <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2] }}>
          Progress photos can be a helpful way to notice change beyond the scale. When this feature arrives, photos will be encrypted on-device by default, excluded from analytics and never uploaded.
        </AppText>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        {[
          { icon: LockKeyhole, title: 'Private by default', body: 'No photo is captured, selected, uploaded or analysed.' },
          { icon: ShieldCheck, title: 'You stay in control', body: 'Future sharing will always be explicit, opt-in and revocable.' },
          { icon: Camera, title: 'Comparison preview', body: 'Side-by-side transformation comparison is planned alongside this feature.' },
        ].map((item, index) => (
          <View
            key={item.title}
            style={{
              flexDirection: 'row',
              gap: spacing[3],
              paddingVertical: spacing[3],
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.border,
            }}
          >
            <AppIcon icon={item.icon} size={19} color={colors.primaryDark} />
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="semibold">
                {item.title}
              </AppText>
              <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
                {item.body}
              </AppText>
            </View>
          </View>
        ))}
      </AppCard>

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="View transformation preview" variant="secondary" onPress={() => router.push('/progress/compare')} />
        <AppButton label="Log weight instead" onPress={() => router.push('/progress/weight')} />
        <AppButton label="Go back" variant="ghost" onPress={() => router.back()} />
      </View>
    </AppScreen>
  );
}
