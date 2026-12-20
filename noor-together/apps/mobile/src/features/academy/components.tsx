/** Editorial UI components for the Academy premium experience (Phase 10.3).
 *  Designed to sit alongside the app's home, Our Life and Memories screens: warm editorial
 *  type, path-themed palettes, rich cover artwork and clear personal-theme accents. Every
 *  surface remains derived from the verified light/dark tokens. */
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { AcademyCourseSummaryDto, AcademyPathDto } from '@noor-together/types';
import { Icon, MemoriesSprig, Pill, PressableScale, ProgressBar, Row, Stack, Text } from '@noor-together/ui';
import { AcademyCover, motifForCover } from './art';
import { useAcademyTheme } from './theme';

export function AcademyHero({
  pathKey, eyebrow, title, body, children, coverLabel, personal = false, showCover = true, style,
}: {
  pathKey?: string; eyebrow: string; title: string; body?: string; children?: ReactNode;
  coverLabel?: string; personal?: boolean; showCover?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(pathKey);
  const bg = personal ? a.themeHero : pt.soft;
  const accent = personal ? a.themeInk : pt.accent;
  return (
    <View style={[styles.hero, { backgroundColor: bg, borderColor: pt.accent + (a.dark ? '66' : '33') }, style]}>
      <View pointerEvents="none" style={[styles.heroCircleA, { backgroundColor: pt.secondary, opacity: a.dark ? 0.14 : 0.22 }]} />
      <View pointerEvents="none" style={[styles.heroCircleB, { backgroundColor: pt.accent, opacity: a.dark ? 0.14 : 0.08 }]} />
      <Row align="flex-start" gap={12}>
        <Stack gap={6} style={{ flex: 1 }}>
          <Row gap={6} align="center">
            <MemoriesSprig width={42} height={20} />
            <Text variant="label" style={{ color: accent, flexShrink: 1 }}>{eyebrow.toUpperCase()}</Text>
          </Row>
          <Text variant="editorial" style={{ fontSize: 31, lineHeight: 34, color: a.paper.text }}>{title}</Text>
          {body ? <Text style={{ color: a.paper.textMuted, lineHeight: 22 }}>{body}</Text> : null}
        </Stack>
        {showCover ? (
          <View style={[styles.heroCover, { borderColor: a.dark ? '#FFFFFF22' : '#FFFFFFAA' }]}>
            <AcademyCover compact coverKey={`academy/cover/${pathKey ?? 'foundations'}`} pathKey={pathKey} label={coverLabel ?? title} />
          </View>
        ) : null}
      </Row>
      {children ? <View style={{ marginTop: 14, gap: 10 }}>{children}</View> : null}
    </View>
  );
}

export function EditorialSection({
  title, subtitle, action, children, style,
}: {
  title: string; subtitle?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle>;
}) {
  const a = useAcademyTheme();
  return (
    <Stack gap={12} style={style}>
      <Row align="flex-end" style={{ justifyContent: 'space-between', gap: 10 }}>
        <Stack gap={2} style={{ flex: 1 }}>
          <Row align="center" gap={8}>
            <View style={[styles.sectionRule, { backgroundColor: a.pathTheme('foundations').secondary }]} />
            <Text variant="editorial" style={{ fontSize: 24, lineHeight: 28, color: a.paper.text, flexShrink: 1 }}>{title}</Text>
          </Row>
          {subtitle ? <Text variant="small" style={{ color: a.paper.textMuted }}>{subtitle}</Text> : null}
        </Stack>
        {action}
      </Row>
      {children}
    </Stack>
  );
}

export function StatStrip({ items }: { items: { label: string; value: string; icon?: string }[] }) {
  const a = useAcademyTheme();
  return (
    <Row gap={8} wrap>
      {items.map((item) => (
        <View key={item.label} style={[styles.stat, { backgroundColor: a.dark ? '#FFFFFF10' : '#FFFFFF99', borderColor: a.dark ? '#FFFFFF1F' : '#FFFFFFCC' }]}>
          {item.icon ? <Icon name={item.icon} size={15} color={a.paper.textMuted} /> : null}
          <Text variant="cardTitle" style={{ color: a.paper.text, fontSize: 16 }}>{item.value}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{item.label}</Text>
        </View>
      ))}
    </Row>
  );
}

export function PathCard({ path, onPress, authored = false }: { path: AcademyPathDto; onPress: () => void; authored?: boolean }) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(path.key);
  const published = path.status === 'published';
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Open learning path ${path.title}`} onPress={onPress} scaleTo={0.985}>
      <View style={[styles.pathCard, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <View style={styles.pathCoverWrap}>
          <AcademyCover coverKey={`academy/cover/${path.key}`} pathKey={path.key} label={path.title} height={104} />
        </View>
        <View style={{ padding: 14, gap: 7 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Row gap={6} align="center">
              <View style={[styles.dot, { backgroundColor: pt.accent }]} />
              <Text variant="label" style={{ color: pt.accent }}>{pt.label.toUpperCase()}</Text>
            </Row>
            <Pill
              label={path.sensitive ? 'Private · draft' : published ? 'Published' : authored ? 'Authored · in review' : 'Draft'}
              tone="surfaceMuted"
              icon={published ? 'checkmark-circle-outline' : 'time-outline'}
            />
          </Row>
          <Text variant="editorial" style={{ fontSize: 22, lineHeight: 25, color: a.paper.text }}>{path.title}</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }} numberOfLines={2}>{path.summary}</Text>
          <Row wrap gap={4}>
            {path.topics.slice(0, 3).map((topic) => <Pill key={topic} label={topic} tone="surfaceMuted" />)}
          </Row>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
            <Text variant="caption" style={{ color: a.paper.textMuted }}>{path.courseCount ? `${path.courseCount} course${path.courseCount === 1 ? '' : 's'} available` : authored ? 'Course authored — awaiting review' : 'In development'}</Text>
            <Icon name="arrow-forward-circle-outline" size={22} color={pt.accent} />
          </Row>
        </View>
      </View>
    </PressableScale>
  );
}

export function CourseCard({
  course, onPress, featured = false, compact = false,
}: {
  course: AcademyCourseSummaryDto & { status?: string; enrollmentId?: string | null };
  onPress: () => void; featured?: boolean; compact?: boolean;
}) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(course.pathKey);
  const meta = `${course.lessonCount} lessons · ${course.minutes} min`;
  if (compact) {
    return (
      <PressableScale accessibilityRole="button" accessibilityLabel={`Open course ${course.title}`} onPress={onPress} scaleTo={0.985} style={{ width: 238 }}>
        <View style={[styles.compactCourse, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
          <AcademyCover coverKey={course.coverKey} pathKey={course.pathKey} label={course.title} height={124} />
          <View style={{ padding: 12, gap: 6 }}>
            <Text variant="label" style={{ color: pt.accent }}>{course.pathTitle.toUpperCase()}</Text>
            <Text variant="cardTitle" style={{ color: a.paper.text, fontSize: 17, lineHeight: 22 }} numberOfLines={2}>{course.title}</Text>
            <Text variant="caption" style={{ color: a.paper.textMuted }}>{meta}</Text>
            {course.completedCount > 0 ? <ProgressBar value={course.lessonCount ? course.completedCount / course.lessonCount : 0} label={`${course.percent}% complete`} color={pt.accent} /> : null}
          </View>
        </View>
      </PressableScale>
    );
  }
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Open course ${course.title}`} onPress={onPress} scaleTo={0.985}>
      <View style={[styles.courseCard, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <AcademyCover coverKey={course.coverKey} pathKey={course.pathKey} label={course.title} height={featured ? 162 : 118} />
        <View style={{ padding: featured ? 18 : 14, gap: 8 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="label" style={{ color: pt.accent }}>{course.pathTitle.toUpperCase()}</Text>
            <Pill label={course.tier === 'free' ? 'Free' : 'Plus · future'} tone="surfaceMuted" />
          </Row>
          <Text variant="editorial" style={{ fontSize: featured ? 29 : 23, lineHeight: featured ? 32 : 26, color: a.paper.text }}>{course.title}</Text>
          {featured ? <Text variant="small" style={{ color: a.paper.textMuted }}>{course.description}</Text> : null}
          <Row wrap gap={6} align="center">
            <Pill label={`${course.lessonCount} lessons`} tone="surfaceMuted" icon="book-outline" />
            <Pill label={`${course.minutes} min`} tone="surfaceMuted" icon="time-outline" />
            <Pill label="Self-paced" tone="surfaceMuted" icon="leaf-outline" />
          </Row>
          {course.enrolled || course.completedCount > 0 ? (
            <ProgressBar value={course.lessonCount ? course.completedCount / course.lessonCount : 0} label={`${course.completedCount}/${course.lessonCount} lessons completed`} color={pt.accent} />
          ) : null}
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
            <Text variant="caption" style={{ color: a.paper.textMuted }} numberOfLines={1}>{course.audience}</Text>
            <Row gap={4} align="center"><Text variant="small" weight="semibold" style={{ color: pt.accent }}>{course.completedCount > 0 ? 'Continue' : 'Open course'}</Text><Icon name="arrow-forward-outline" size={15} color={pt.accent} /></Row>
          </Row>
        </View>
      </View>
    </PressableScale>
  );
}

export function FeatureTile({
  title, subtitle, artLabel, artKey, pathKey, onPress, icon,
}: {
  title: string; subtitle?: string; artLabel?: string; artKey?: string; pathKey?: string; onPress: () => void; icon?: string;
}) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(pathKey);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={title} onPress={onPress} scaleTo={0.97} style={{ flex: 1, minWidth: 140 }}>
      <View style={[styles.featureTile, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <AcademyCover coverKey={artKey ?? `academy/${pathKey ?? 'feature'}`} pathKey={pathKey} label={artLabel ?? title} height={92} />
        <View style={{ padding: 11, gap: 4 }}>
          <Row gap={6} align="center">
            {icon ? <View style={[styles.tileIcon, { backgroundColor: pt.soft }]}><Icon name={icon} size={15} color={pt.accent} /></View> : null}
            <Text variant="cardTitle" style={{ color: a.paper.text, flex: 1, fontSize: 15 }} numberOfLines={1}>{title}</Text>
          </Row>
          {subtitle ? <Text variant="caption" style={{ color: a.paper.textMuted }} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
      </View>
    </PressableScale>
  );
}

export function EditorialNotice({ children, pathKey = 'foundations' }: { children: ReactNode; pathKey?: string }) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(pathKey);
  return (
    <View style={[styles.notice, { backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }]}>
      <View style={[styles.noticeRule, { backgroundColor: pt.accent }]} />
      <Text variant="small" style={{ color: a.paper.textMuted, flex: 1 }}>{children}</Text>
    </View>
  );
}

export function ThemeMotifBadge({ pathKey, size = 34 }: { pathKey?: string; size?: number }) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(pathKey);
  const motif = motifForCover(undefined, pathKey);
  return (
    <View style={[styles.motifBadge, { width: size, height: size, borderRadius: size / 2, backgroundColor: pt.soft, borderColor: pt.accent + '44' }]} accessibilityLabel={`${pt.label} theme motif ${motif}`}>
      <Text variant="caption" weight="bold" style={{ color: pt.accent, fontSize: 11 }}>{pt.label.slice(0, 2).toUpperCase()}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, borderWidth: 1, padding: 20, overflow: 'hidden' },
  heroCircleA: { position: 'absolute', width: 170, height: 170, borderRadius: 85, right: -48, top: -64 },
  heroCircleB: { position: 'absolute', width: 130, height: 130, borderRadius: 65, left: -54, bottom: -64 },
  heroCover: { width: 96, height: 64, borderRadius: 14, overflow: 'hidden', borderWidth: 1, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sectionRule: { width: 14, height: 3, borderRadius: 2 },
  stat: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 999, borderWidth: StyleSheet.hairlineWidth * 2 },
  pathCard: { borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  pathCoverWrap: { height: 104, overflow: 'hidden' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  courseCard: { borderRadius: 24, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 2 },
  compactCourse: { borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  featureTile: { borderRadius: 20, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  tileIcon: { width: 24, height: 24, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  notice: { flexDirection: 'row', alignItems: 'stretch', gap: 10, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth * 2, padding: 12 },
  noticeRule: { width: 3, borderRadius: 2 },
  motifBadge: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
