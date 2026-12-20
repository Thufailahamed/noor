import React, { useMemo } from 'react';
import { View } from 'react-native';
import { CalendarDays, RotateCcw } from 'lucide-react-native';
import {
  FASTING_TYPE_OPTIONS,
  RELIGIOUS_DATES_DISCLAIMER,
  formatDateLong,
  type FastingLog,
  type FastingStatus,
} from '@sunnahfit/shared';
import { summarizeFastingLogs } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { useFastingLogs } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

const STATUS_META: Record<FastingStatus, { label: string; tone: BadgeTone }> = {
  fasted: { label: 'Fasted', tone: 'success' },
  not_fasted: { label: 'Rest day — no penalty', tone: 'demo' },
  excused: { label: 'Excused', tone: 'info' },
  planned: { label: 'Planned', tone: 'premium' },
};

export function FastingHistoryScreen() {
  const { spacing } = useTheme();
  const { data: logs, isLoading } = useFastingLogs();
  const summary = useMemo(() => summarizeFastingLogs(logs ?? []), [logs]);
  const sorted = useMemo(() => [...(logs ?? [])].sort((a, b) => b.localDate.localeCompare(a.localDate)), [logs]);

  return (
    <AppScreen>
      <AppHeader back title="Fasting history" subtitle="Local check-ins and rest days" />
      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
          {[
            { label: 'Fasted', value: summary.fasted },
            { label: 'Rest days', value: summary.restDays },
            { label: 'Excused', value: summary.excused },
            { label: 'Planned', value: summary.planned },
          ].map((item) => (
            <View key={item.label} style={{ width: '47%', flexGrow: 1 }}>
              <AppText variant="section" color="#F7F4EA">
                {item.value}
              </AppText>
              <AppText variant="caption" color="#9AB2A7">
                {item.label}
              </AppText>
            </View>
          ))}
        </View>
        <AppText variant="caption" color="#9AB2A7" style={{ marginTop: spacing[3] }}>
          Rest days are never penalised. This summary is private and never ranked publicly.
        </AppText>
      </AppCard>

      {isLoading ? (
        <LoadingSpinner label="Loading fasting history…" />
      ) : sorted.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No fasting check-ins yet"
          body="Your locally saved fasting check-ins will appear here."
          actionLabel="Open fasting hub"
          onAction={() => undefined}
        />
      ) : (
        <View style={{ gap: spacing[2] }}>
          {sorted.map((log: FastingLog) => {
            const meta = STATUS_META[log.status];
            const typeLabel = FASTING_TYPE_OPTIONS.find((option) => option.value === log.fastingType)?.label ?? log.fastingType;
            return (
              <AppCard key={log.id} variant="default" padding={spacing[4]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                  {log.status === 'not_fasted' ? (
                    <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: '#F0F4F1', alignItems: 'center', justifyContent: 'center' }}>
                      <RotateCcw size={16} color="#607069" />
                    </View>
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" weight="semibold">
                      {formatDateLong(log.localDate)}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {typeLabel}
                      {log.suhoorLogged ? ' · Suhoor logged' : ''}
                      {log.iftarLogged ? ' · Iftar logged' : ''}
                    </AppText>
                  </View>
                  <Badge label={meta.label} tone={meta.tone} />
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
      <AppText variant="caption" tone="muted" style={{ marginTop: spacing[4], marginBottom: spacing[6] }}>
        {RELIGIOUS_DATES_DISCLAIMER}
      </AppText>
    </AppScreen>
  );
}
