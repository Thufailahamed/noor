import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Award, Trophy } from 'lucide-react-native';
import { formatDateMedium } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { usePersonalRecords } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

export default function PersonalRecordsScreen() {
  const router = useRouter();
  const { colors, spacing, isDark } = useTheme();
  const { data: records, isLoading } = usePersonalRecords();
  const weightRecords = (records ?? []).filter((record) => record.recordType === 'max_weight');
  const repRecords = (records ?? []).filter((record) => record.recordType === 'max_reps');

  return (
    <AppScreen>
      <AppHeader back title="Personal records" subtitle="Your best completed sets, stored locally" />
      {isLoading ? (
        <LoadingSpinner label="Loading records…" />
      ) : (records ?? []).length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="No personal records yet"
          body="Complete weighted sets to start tracking strength records."
          actionLabel="Start a workout"
          onAction={() => router.replace('/fitness')}
        />
      ) : (
        <View style={{ gap: spacing[4] }}>
          {weightRecords.length > 0 ? (
            <View>
              <AppText variant="section" style={{ marginBottom: spacing[3] }}>
                Heaviest sets
              </AppText>
              <View style={{ gap: spacing[2] }}>
                {weightRecords.map((record) => (
                  <AppCard key={record.id} variant="default" padding={spacing[4]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: isDark ? '#2B2416' : '#FBF1D9', alignItems: 'center', justifyContent: 'center' }}>
                        <AppIcon icon={Trophy} size={20} color={colors.gold} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText variant="body" weight="semibold">
                          {record.exerciseName}
                        </AppText>
                        <AppText variant="caption" tone="secondary">
                          {formatDateMedium(record.achievedAt.slice(0, 10))}
                        </AppText>
                      </View>
                      <Badge label={`${record.value} kg`} tone="premium" />
                    </View>
                  </AppCard>
                ))}
              </View>
            </View>
          ) : null}
          {repRecords.length > 0 ? (
            <View>
              <AppText variant="section" style={{ marginBottom: spacing[3] }}>
                Best rep sets
              </AppText>
              <View style={{ gap: spacing[2] }}>
                {repRecords.slice(0, 8).map((record) => (
                  <AppCard key={record.id} variant="default" padding={spacing[4]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                      <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                        <AppIcon icon={Award} size={20} color={colors.primaryDark} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <AppText variant="body" weight="semibold">
                          {record.exerciseName}
                        </AppText>
                        <AppText variant="caption" tone="secondary">
                          {formatDateMedium(record.achievedAt.slice(0, 10))}
                        </AppText>
                      </View>
                      <Badge label={`${record.value} reps`} tone="primary" />
                    </View>
                  </AppCard>
                ))}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </AppScreen>
  );
}
