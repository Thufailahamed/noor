import { Icon3D } from '../../src/icon-3d';
import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, spacing } from '@noor/design-system';
import type { MilestoneProgress } from '@noor/quran-content';
import { View } from 'react-native';
import { MILESTONE_TEXT, fill } from '../../src/i18n-life';
import { formatDay, useMilestones } from '../../src/journey';
import { Note, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { ProgressRing } from '../../src/progress-ui';
import type { StringKey } from '../../src/i18n';
import { useStore, useT } from '../../src/store';
import { Card, ProgressBar, T, goldBackground, usePalette } from '../../src/ui';

const GROUPS: { id: MilestoneProgress['group']; title: StringKey }[] = [
  { id: 'reading', title: 'journeyReading' },
  { id: 'khatam', title: 'khatam' },
  { id: 'listening', title: 'journeyListening' },
  { id: 'streak', title: 'streaks' },
  { id: 'reflection', title: 'reflections' },
  { id: 'hifz', title: 'hifz' },
];

export default withJourneyTheme(Milestones);

function Milestones() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const today = useToday();
  const language = useStore((s) => s.language);
  const { list, milestonesAt } = useMilestones(today);
  const reached = list.filter((m) => m.achieved).length;

  return (
    <JourneyPage
      illustration="ribbon"
      eyebrow={t('milestonesSubtitle')}
      title={t('milestones')}
      fallback="/journey"
    >
      <Card style={{ flexDirection: row, alignItems: 'center', gap: spacing.md }}>
        <Icon3D color={p.accent} icon="ribbon" size={60} />
        <View style={{ flex: 1, gap: 8 }}>
          <T variant="title" style={{ textAlign: align }}>
            {fill(t('milestonesCount'), { n: reached, total: list.length })}
          </T>
          <ProgressBar height={7} value={reached / Math.max(1, list.length)} />
        </View>
      </Card>
      {GROUPS.map((group) => {
        const items = list.filter((m) => m.group === group.id);
        if (items.length === 0) return null;
        return (
          <JourneyCard key={group.id} title={t(group.title)}>
            {items.map((m) => {
              const text = MILESTONE_TEXT[m.id]?.[language] ?? [m.id, ''];
              const at = milestonesAt[m.id];
              return (
                <View
                  key={m.id}
                  style={{
                    flexDirection: row,
                    alignItems: 'center',
                    gap: spacing.md,
                  }}
                  accessible
                  accessibilityLabel={`${text[0]}. ${text[1]}`}
                >
                  {m.achieved ? (
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 22,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundImage: goldBackground,
                      }}
                    >
                      <Ionicons name="star" size={20} color="#1A1307" />
                    </View>
                  ) : (
                    <ProgressRing
                      progress={m.current / m.target}
                      size={44}
                      stroke={5}
                      trackColor={p.surfaceMuted}
                      fillColor={p.accent}
                    >
                      <T variant="caption" style={{ fontSize: 10, fontFamily: fonts.bold }}>
                        {Math.floor((m.current / m.target) * 100)}%
                      </T>
                    </ProgressRing>
                  )}
                  <View style={{ flex: 1, gap: 1 }}>
                    <T
                      variant="label"
                      style={{
                        textAlign: align,
                        opacity: m.achieved ? 1 : 0.85,
                      }}
                    >
                      {text[0]}
                    </T>
                    <T variant="caption" secondary style={{ textAlign: align }}>
                      {text[1]}
                    </T>
                    {m.achieved && at ? (
                      <T variant="caption" color={p.accent} style={{ textAlign: align, fontFamily: fonts.bold }}>
                        {fill(t('milestoneReachedOn'), {
                          date: formatDay(at, language, {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          }),
                        })}
                      </T>
                    ) : !m.achieved ? (
                      <T variant="caption" color={p.primary} style={{ textAlign: align, fontFamily: fonts.bold }}>
                        {m.current.toLocaleString()} / {m.target.toLocaleString()}
                      </T>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </JourneyCard>
        );
      })}
      <Note icon="sparkles-outline">{t('streaksBody')}</Note>
    </JourneyPage>
  );
}
