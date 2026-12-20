/** NOOR Academy mobile screens (Phase 10, refined in Phase 10.2).
 *  Theme-aware editorial surfaces (light + dark) layered over the personal Azure/Rose themes.
 *  Private reflections, journals and answers are owner-only; sensitive paths never appear in
 *  shared surfaces. Loading, empty, offline/error and recovery states are explicit. */
import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { space } from '@noor-together/design-tokens';
import type { LessonBlock } from '@noor-together/types';
import { Button, Dialog, EmptyState, ErrorState, Icon, ListRow, Loading, MemoriesSprig, Pill, PressableScale, ProgressBar, Row, Section, Select, Stack, Surface, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { AcademyCover } from './art';
import { AcademyHero, CourseCard, EditorialNotice, EditorialSection, FeatureTile, PathCard, StatStrip, ThemeMotifBadge } from './components';
import { ACADEMY_COLORS, useAcademyTheme } from './theme';

export { ACADEMY_COLORS };

const Card = ({ children, onPress, label, padded = true }: { children: ReactNode; onPress?: () => void; label?: string; padded?: boolean }) => {
  const a = useAcademyTheme();
  return (
    <Surface onPress={onPress} label={label} style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border, padding: padded ? undefined : 0 }}>
      <Stack gap={space.sm}>{children}</Stack>
    </Surface>
  );
};

const Notice = ({ children }: { children: ReactNode }) => {
  const a = useAcademyTheme();
  return (
    <Surface tone="surfaceMuted" style={{ backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }}>
      <Text variant="small" style={{ color: a.paper.textMuted }}>{children}</Text>
    </Surface>
  );
};

const Label = ({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'green' }) => {
  const a = useAcademyTheme();
  return <Text variant="label" style={{ color: tone === 'green' ? a.accentGreen : a.accentGold }}>{children}</Text>;
};

const PATH_BY_COURSE: Record<string, string> = {
  'foundations-of-a-muslim-marriage': 'foundations', 'communicate-with-compassion': 'communication',
  'navigating-disagreements': 'conflict', 'financial-harmony': 'financial-harmony',
  'building-a-peaceful-home': 'peaceful-home', 'preparing-for-marriage': 'preparing',
  'the-newlywed-journey': 'newlywed', 'emotional-intelligence-in-marriage': 'emotional-intelligence',
  'love-affection-appreciation': 'appreciation', 'family-and-in-law-relationships': 'family-inlaws',
  'preparing-for-parenthood': 'parenthood-prep', 'long-distance-marriage': 'long-distance',
  'marriage-during-difficult-times': 'difficult-times', 'career-ambition-and-marriage': 'career-marriage',
  'building-a-lifelong-marriage': 'lifelong',
};
const pathForCourse = (courseKey?: string) => PATH_BY_COURSE[courseKey ?? ''] ?? 'foundations';
const DAILY_THEMES: Record<string, string> = { communication: 'communication', appreciation: 'appreciation', 'financial-harmony': 'financial-harmony', 'family-life': 'family-inlaws', parenting: 'parenthood-prep', 'emotional-wellbeing': 'emotional-intelligence', 'shared-routines': 'newlywed', 'personal-development': 'lifelong', 'islamic-marriage-knowledge': 'faith-together' };

function FilterChip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const a = useAcademyTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={label} onPress={onPress} scaleTo={0.96}
      style={{ borderRadius: 999, borderWidth: 1, borderColor: active ? a.pathTheme('foundations').accent : a.paper.border, backgroundColor: active ? a.pathTheme('foundations').accent : a.paper.paper, paddingHorizontal: 13, minHeight: 34, justifyContent: 'center' }}>
      <Text variant="small" weight={active ? 'bold' : 'medium'} style={{ color: active ? (a.dark ? '#11171C' : '#FAF7EF') : a.paper.textMuted }}>{label}</Text>
    </PressableScale>
  );
}

function QuickLink({ icon, title, subtitle, onPress }: { icon: string; title: string; subtitle: string; onPress: () => void }) {
  const a = useAcademyTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${title}. ${subtitle}`} onPress={onPress} scaleTo={0.97} style={{ width: '48.5%', flexGrow: 1 }}>
      <View style={[quickLinkStyles.tile, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <View style={[quickLinkStyles.icon, { backgroundColor: a.dark ? a.colors.primarySoft : a.pathTheme('foundations').soft }]}>
          <Icon name={icon} size={19} color={a.dark ? a.themeInk : a.pathTheme('foundations').accent} />
        </View>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="cardTitle" style={{ color: a.paper.text, fontSize: 14 }} numberOfLines={1}>{title}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }} numberOfLines={2}>{subtitle}</Text>
        </Stack>
      </View>
    </PressableScale>
  );
}
const quickLinkStyles = StyleSheet.create({
  tile: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2 },
  icon: { width: 36, height: 36, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
});

function LessonRowCard({ index, lesson, pathKey, onPress }: { index: number; lesson: { id: string; title: string; objective: string; minutes: number; completedAt: number | null; saved: boolean }; pathKey?: string; onPress: () => void }) {
  const a = useAcademyTheme();
  const pt = a.pathTheme(pathKey);
  const done = Boolean(lesson.completedAt);
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`${done ? 'Completed: ' : ''}Lesson ${index}: ${lesson.title}`} onPress={onPress} scaleTo={0.985}>
      <View style={[lessonRowStyles.row, { backgroundColor: a.paper.paper, borderColor: done ? pt.accent + '66' : a.paper.border }]}>
        <View style={[lessonRowStyles.index, { backgroundColor: done ? pt.soft : a.paper.paperMuted, borderColor: done ? pt.accent + '44' : a.paper.border }]}>
          {done ? <Icon name="checkmark" size={16} color={pt.accent} /> : <Text variant="caption" weight="bold" style={{ color: a.paper.textMuted }}>{String(index).padStart(2, '0')}</Text>}
        </View>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text weight="semibold" style={{ color: a.paper.text }}>{lesson.title}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }} numberOfLines={2}>{lesson.objective}</Text>
          <Row gap={6} align="center" style={{ marginTop: 2 }}>
            <Icon name="time-outline" size={12} color={a.paper.textMuted} />
            <Text variant="caption" style={{ color: a.paper.textMuted }}>{lesson.minutes} min{done ? ' · Completed' : lesson.saved ? ' · Saved' : ''}</Text>
          </Row>
        </Stack>
        <View style={[lessonRowStyles.arrow, { backgroundColor: pt.soft }]}><Icon name="chevron-forward" size={16} color={pt.accent} /></View>
      </View>
    </PressableScale>
  );
}
const lessonRowStyles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 13, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth * 2 },
  index: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  arrow: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});

function useAcademyQuery<T>(key: string[], fn: () => Promise<T>, enabled = true) {
  return useQuery({ queryKey: ['academy', ...key], queryFn: fn, enabled });
}

// ---- Dashboard ---------------------------------------------------------------------------------------------------
export function AcademyDashboardScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['dashboard'], () => api.academy.dashboard());
  const storiesQ = useAcademyQuery(['stories'], () => api.academy.stories('stories'));
  const prefsQ = useAcademyQuery(['preferences'], () => api.academy.preferences());
  const [showAll, setShowAll] = useState(false);
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const featured = storiesQ.data?.items.find((s) => s.playable);
  const hasActivity = d.totals.completedLessons > 0 || d.totals.enrolledCourses > 0 || d.continueLearning.length > 0 || d.totals.savedLessons > 0;
  const newLearner = !hasActivity && !(prefsQ.data?.interests.length || prefsQ.data?.lifeStage || prefsQ.data?.preferredFormats.length);
  const destinations: [string, string, string][] = [
    ['paths', 'Learning paths', 'map-outline'],
    ['catalog', 'Courses', 'school-outline'],
    ['programs', 'Guided programs', 'calendar-outline'],
    ['scenarios', 'Scenario learning', 'git-branch-outline'],
    ['workshops', 'Couples workshops', 'people-outline'],
    ['library', 'Marriage Library', 'library-outline'],
    ['search', 'Search', 'search-outline'],
    ['onboarding', 'Personalise learning', 'options-outline'],
    ['preferences', 'Learning preferences', 'options-outline'],
    ['certificates', 'Certificates', 'ribbon-outline'],
    ['safety-resources', 'Safety & support (discreet)', 'shield-outline'],
  ];
  const today = d.todaysLesson;
  const todayTheme: Record<string, string> = { communication: 'communication', appreciation: 'appreciation', 'financial-harmony': 'financial-harmony', 'family-life': 'family-inlaws', parenting: 'parenthood-prep', 'emotional-wellbeing': 'emotional-intelligence', 'shared-routines': 'newlywed', 'personal-development': 'lifelong', 'islamic-marriage-knowledge': 'faith-together' };
  const todayPath = today ? (todayTheme[today.category] ?? 'foundations') : 'foundations';
  const recommended = [...d.recommendedCourses];
  if (d.featuredCourse && !recommended.some((c) => c.id === d.featuredCourse!.id)) recommended.unshift(d.featuredCourse);

  return (
    <Stack gap={24}>
      <AcademyHero personal pathKey="foundations" eyebrow="NOOR ACADEMY" title={`Assalamu alaikum, ${d.greetingName}`}
        body={hasActivity ? 'A quiet place to keep growing — your progress is private, unhurried and your own.' : 'Warm, grounded education for Muslim marriage: short courses, guided practice, stories and shared learning — without streaks or scores.'}
        coverLabel="NOOR Academy">
        {hasActivity ? (
          <StatStrip items={[
            { label: 'lessons', value: String(d.totals.completedLessons), icon: 'book-outline' },
            { label: 'courses', value: String(d.totals.enrolledCourses), icon: 'school-outline' },
            { label: 'certificates', value: String(d.totals.certificates), icon: 'ribbon-outline' },
          ]} />
        ) : (
          <Row wrap gap={8}>
            <Button size="sm" label={newLearner ? 'Personalise my learning' : 'Browse courses'} icon={newLearner ? 'options-outline' : 'school-outline'} onPress={() => router.push(newLearner ? '/learn/onboarding' : '/learn/catalog')} />
            <Button size="sm" variant="secondary" label="Explore paths" icon="map-outline" onPress={() => router.push('/learn/paths')} />
          </Row>
        )}
      </AcademyHero>

      {today ? (
        <EditorialSection title="Today’s short lesson" subtitle="A few quiet minutes for one useful idea.">
          <PressableScale accessibilityRole="button" accessibilityLabel={`Open today's lesson: ${today.title}`} onPress={() => router.push('/learn/daily')} scaleTo={0.985}>
            <View style={[todayStyles.card, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
              <View style={todayStyles.cover}><AcademyCover coverKey={`academy/daily/${today.key}`} pathKey={todayPath} label={today.title} height={96} /></View>
              <Stack gap={5} style={{ flex: 1 }}>
                <Text variant="label" style={{ color: a.pathTheme(todayPath).accent }}>{today.category.replaceAll('-', ' ').toUpperCase()} · {today.minutes} MIN</Text>
                <Text variant="editorial" style={{ fontSize: 22, lineHeight: 25, color: a.paper.text }}>{today.title}</Text>
                <Text variant="small" style={{ color: a.paper.textMuted }} numberOfLines={2}>{today.insight}</Text>
              </Stack>
              <Icon name="arrow-forward-circle-outline" size={25} color={a.pathTheme(todayPath).accent} />
            </View>
          </PressableScale>
        </EditorialSection>
      ) : null}

      {d.continueLearning.length ? (
        <EditorialSection title="Continue learning" subtitle="Pick up exactly where you left off.">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}>
            {d.continueLearning.map((l) => (
              <PressableScale key={l.id} accessibilityRole="button" accessibilityLabel={`Continue ${l.title}`} onPress={() => router.push({ pathname: '/learn/lesson', params: { id: l.id } })} scaleTo={0.98} style={{ width: 218 }}>
                <View style={[todayStyles.continueCard, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
                  <Row gap={8} align="center">
                    <ThemeMotifBadge pathKey="foundations" size={32} />
                    <Text variant="label" style={{ color: a.accentGold, flex: 1 }} numberOfLines={1}>{l.courseTitle.toUpperCase()}</Text>
                  </Row>
                  <Text variant="cardTitle" style={{ color: a.paper.text }} numberOfLines={2}>{l.title}</Text>
                  <Row gap={6} align="center"><Icon name="play-circle-outline" size={16} color={a.accentGreen} /><Text variant="caption" style={{ color: a.paper.textMuted }}>Resume at block {l.position + 1}</Text></Row>
                </View>
              </PressableScale>
            ))}
          </ScrollView>
        </EditorialSection>
      ) : null}

      {recommended.length ? (
        <EditorialSection title={newLearner ? 'A good place to begin' : 'Courses for you'} subtitle="From your explicit interests and progress — never private activity."
          action={<Button size="sm" variant="tertiary" label="All courses" trailingIcon="arrow-forward-outline" onPress={() => router.push('/learn/catalog')} />}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingBottom: 4 }}>
            {recommended.slice(0, 6).map((c) => (
              <CourseCard key={c.id} compact course={c} onPress={() => router.push({ pathname: '/learn/course', params: { key: c.id } })} />
            ))}
          </ScrollView>
        </EditorialSection>
      ) : null}

      {featured ? (
        <EditorialSection title="Featured story" subtitle="A short fictional story you shape with your choices."
          action={<Button size="sm" variant="tertiary" label="All stories" trailingIcon="arrow-forward-outline" onPress={() => router.push('/learn/stories')} />}>
          <PressableScale accessibilityRole="button" accessibilityLabel={`Open featured story ${featured.title}`} onPress={() => router.push({ pathname: '/learn/story', params: { key: featured.key } })} scaleTo={0.985}>
            <View style={[todayStyles.storyCard, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
              <AcademyCover coverKey={featured.coverKey} pathKey="newlywed" label={featured.title} height={168} />
              <View style={{ padding: 16, gap: 8 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="label" style={{ color: a.accentGold }}>OUR STORIES · FICTIONAL</Text>
                  <Pill label={`${featured.durationMinutes} min`} tone="surfaceMuted" icon="time-outline" />
                </Row>
                <Text variant="editorial" style={{ fontSize: 27, lineHeight: 30, color: a.paper.text }}>{featured.title}</Text>
                <Text variant="small" style={{ color: a.paper.textMuted }}>{featured.synopsis}</Text>
                <Row gap={5} align="center"><Text variant="caption" style={{ color: a.paper.textMuted }}>{featured.chapters.length} chapters · perspectives, never scores</Text></Row>
              </View>
            </View>
          </PressableScale>
        </EditorialSection>
      ) : null}

      {d.currentProgram ? (
        <EditorialSection title="Your current program">
          <PressableScale accessibilityRole="button" accessibilityLabel={`Open current program ${d.currentProgram.title}`} onPress={() => router.push({ pathname: '/learn/program', params: { id: d.currentProgram!.id } })} scaleTo={0.985}>
            <View style={[todayStyles.program, { backgroundColor: a.pathTheme('lifelong').soft, borderColor: a.pathTheme('lifelong').accent + '44' }]}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label" style={{ color: a.pathTheme('lifelong').accent }}>GUIDED PROGRAM</Text>
                <Icon name="calendar-outline" size={18} color={a.pathTheme('lifelong').accent} />
              </Row>
              <Text variant="editorial" style={{ fontSize: 23, lineHeight: 26, color: a.paper.text }}>{d.currentProgram.title}</Text>
              <ProgressBar value={d.currentProgram.totalDays ? d.currentProgram.currentDay / d.currentProgram.totalDays : 0} label={`Day ${d.currentProgram.currentDay + 1} of ${d.currentProgram.totalDays}`} color={a.pathTheme('lifelong').accent} />
            </View>
          </PressableScale>
        </EditorialSection>
      ) : null}

      <EditorialSection title="Practice & together" subtitle="Short interactive experiences for real life.">
        <Row wrap gap={10}>
          <View style={{ width: '48%', flexGrow: 1 }}><FeatureTile title="Skills Lab" subtitle="15 communication skills" artLabel="Skills Lab" pathKey="emotional-intelligence" icon="school-outline" onPress={() => router.push('/learn/skills')} /></View>
          <View style={{ width: '48%', flexGrow: 1 }}><FeatureTile title="Conversation Sim" subtitle="Fictional dialogue practice" artLabel="Conversation practice" pathKey="communication" icon="chatbubbles-outline" onPress={() => router.push('/learn/simulations')} /></View>
          <View style={{ width: '48%', flexGrow: 1 }}><FeatureTile title="Workshops" subtitle="Guided learning for two" artLabel="Couples workshop" pathKey="newlywed" icon="people-outline" onPress={() => router.push('/learn/workshops')} /></View>
          <View style={{ width: '48%', flexGrow: 1 }}><FeatureTile title="Learning Labs" subtitle="Life, finance & family" artLabel="Learning labs" pathKey="financial-harmony" icon="flask-outline" onPress={() => router.push('/learn/labs')} /></View>
        </Row>
      </EditorialSection>

      <EditorialSection title="Learn Together" subtitle={d.learnTogether.available ? 'Synchronized lessons with only block position shared.' : 'Pair with your spouse to unlock shared lessons. Safety resources stay open to everyone.'}>
        {d.learnTogether.available ? (
          <PressableScale accessibilityRole="button" accessibilityLabel="Open Learn Together" onPress={() => router.push('/learn/shared')} scaleTo={0.985}>
            <View style={[todayStyles.togetherCard, { backgroundColor: a.pathTheme('communication').soft, borderColor: a.pathTheme('communication').accent + '44' }]}>
              <View style={[todayStyles.togetherIcon, { backgroundColor: a.dark ? a.colors.primarySoft : '#FFFFFFAA' }]}><Icon name="people-outline" size={24} color={a.pathTheme('communication').accent} /></View>
              <Stack gap={3} style={{ flex: 1 }}>
                <Text variant="editorial" style={{ fontSize: 22, lineHeight: 25, color: a.paper.text }}>{d.learnTogether.pendingSessionId ? 'Your spouse invited you to learn together' : d.learnTogether.activeSessionId ? 'Continue your shared lesson' : 'Learn a lesson together, in sync'}</Text>
                <Text variant="small" style={{ color: a.paper.textMuted }}>Private reflections and answers are never synchronized.</Text>
              </Stack>
              <Icon name="chevron-forward" size={20} color={a.pathTheme('communication').accent} />
            </View>
          </PressableScale>
        ) : (
          <View style={[todayStyles.togetherCard, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
            <View style={[todayStyles.togetherIcon, { backgroundColor: a.paper.paperMuted }]}><Icon name="lock-closed-outline" size={20} color={a.paper.textMuted} /></View>
            <Text variant="small" style={{ color: a.paper.textMuted, flex: 1 }}>Individual courses, journal, worksheets and safety support work without pairing. When you pair, Learn Together and workshops open here.</Text>
          </View>
        )}
      </EditorialSection>

      <EditorialSection title="Your learning space">
        <Row wrap gap={10}>
          <QuickLink icon="library-outline" title="My learning" subtitle="Progress, saved & offline" onPress={() => router.push('/learn/my-learning')} />
          <QuickLink icon="journal-outline" title="Private journal" subtitle="Only you unless shared" onPress={() => router.push('/learn/journal')} />
          <QuickLink icon="document-text-outline" title="Worksheets" subtitle="Practical couple exercises" onPress={() => router.push('/learn/worksheets')} />
          <QuickLink icon="albums-outline" title="Marriage Library" subtitle="Lessons, notes & sources" onPress={() => router.push('/learn/library')} />
        </Row>
      </EditorialSection>

      <Card>
        <Button size="sm" variant="outline" label={showAll ? 'Hide all destinations' : 'Explore all Academy destinations'} icon={showAll ? 'chevron-up-outline' : 'chevron-down-outline'} onPress={() => setShowAll((v) => !v)} />
        {showAll ? (
          <Row wrap gap={10} style={{ marginTop: 4 }}>
            {destinations.map(([screen, label, icon]) => (
              <PressableScale key={screen} accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(`/learn/${screen}`)} scaleTo={0.97} style={{ width: '48%', flexGrow: 1 }}>
                <View style={[todayStyles.dest, { backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }]}>
                  <Icon name={icon} size={17} color={a.paper.textMuted} />
                  <Text variant="small" weight="semibold" style={{ color: a.paper.text, flex: 1 }} numberOfLines={1}>{label}</Text>
                </View>
              </PressableScale>
            ))}
          </Row>
        ) : null}
      </Card>
      <EditorialNotice>{d.notice}</EditorialNotice>
    </Stack>
  );
}
const todayStyles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2 },
  cover: { width: 88, height: 88, borderRadius: 16, overflow: 'hidden' },
  continueCard: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth * 2, padding: 14, gap: 9, minHeight: 128 },
  storyCard: { borderRadius: 24, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  program: { borderRadius: 22, borderWidth: 1, padding: 16, gap: 10 },
  togetherCard: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22, borderWidth: 1, padding: 14 },
  togetherIcon: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dest: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 11, minHeight: 40 },
});

// ---- Paths / catalog ------------------------------------------------------------------------------------------------
export function AcademyPathsScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['paths'], () => api.academy.paths());
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const published = q.data.items.filter((p) => p.status === 'published');
  const drafts = q.data.items.filter((p) => p.status !== 'published');
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="foundations" eyebrow="LEARNING PATHS" title="Twenty paths, one steady growth" body="From foundations to lifelong companionship. Published paths open immediately; review-gated paths show honestly as authored awaiting review." showCover={false}>
        <StatStrip items={[{ label: 'published paths', value: String(published.length), icon: 'checkmark-circle-outline' }, { label: 'in review', value: String(drafts.length), icon: 'time-outline' }]} />
      </AcademyHero>
      <EditorialNotice>{q.data.notice}</EditorialNotice>
      <EditorialSection title="Published paths" subtitle="Open courses ready to study at your own pace.">
        {published.map((p) => <PathCard key={p.key} path={p} onPress={() => router.push({ pathname: '/learn/path', params: { key: p.key } })} />)}
      </EditorialSection>
      <EditorialSection title="Authored & awaiting review" subtitle="Complete lessons exist for these paths, held back until the right scholarly or professional review is recorded.">
        {drafts.map((p) => <PathCard key={p.key} path={p} authored onPress={() => router.push({ pathname: '/learn/path', params: { key: p.key } })} />)}
      </EditorialSection>
    </Stack>
  );
}

export function AcademyPathScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const a = useAcademyTheme();
  const q = useAcademyQuery(['path', key ?? ''], () => api.academy.path(key!), Boolean(key));
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const path = q.data.path;
  const pt = a.pathTheme(path.key);
  return (
    <Stack gap={20}>
      <AcademyHero pathKey={path.key} eyebrow={path.sensitive ? 'PRIVATE PATH · IN REVIEW' : path.status === 'published' ? 'LEARNING PATH' : 'LEARNING PATH · IN REVIEW'} title={path.title} body={path.summary} coverLabel={path.title}>
        <Row wrap gap={5}>{path.topics.map((t) => <Pill key={t} label={t} tone="surfaceMuted" />)}</Row>
        <Row wrap gap={8} align="center">
          <Pill label={path.status === 'published' ? `${q.data.courses.length} published course${q.data.courses.length === 1 ? '' : 's'}` : 'Course authored · awaiting review'} tone="surface" icon={path.status === 'published' ? 'checkmark-circle-outline' : 'time-outline'} />
          {path.sensitive ? <Pill label="Private by default" tone="surface" icon="lock-closed-outline" /> : null}
        </Row>
      </AcademyHero>
      {q.data.courses.length ? (
        <EditorialSection title="Course in this path" subtitle="A complete, structured learning experience.">
          {q.data.courses.map((c) => <CourseCard key={c.id} featured course={c} onPress={() => router.push({ pathname: '/learn/course', params: { key: c.id } })} />)}
        </EditorialSection>
      ) : (
        <View style={[stylesSheet.reviewCard, { backgroundColor: pt.soft, borderColor: pt.accent + '44' }]}>
          <View style={[stylesSheet.reviewIcon, { backgroundColor: a.dark ? '#FFFFFF12' : '#FFFFFF99' }]}><Icon name="time-outline" size={24} color={pt.accent} /></View>
          <Stack gap={4} style={{ flex: 1 }}>
            <Text variant="editorial" style={{ fontSize: 23, lineHeight: 27, color: a.paper.text }}>Course authored — awaiting qualified review</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>A complete course of structured lessons, checks, reflection and practical activities is prepared for this path. It stays hidden from learners until the required review is recorded, so nothing unreviewed is presented as settled guidance.</Text>
            {path.sensitive ? <Text variant="caption" style={{ color: a.paper.textMuted }}>Safety and support resources are always available without completing any course.</Text> : null}
          </Stack>
        </View>
      )}
      <EditorialNotice pathKey={path.key}>{q.data.notice}</EditorialNotice>
    </Stack>
  );
}
const stylesSheet = StyleSheet.create({
  reviewCard: { flexDirection: 'row', gap: 12, padding: 16, borderRadius: 22, borderWidth: 1, alignItems: 'flex-start' },
  reviewIcon: { width: 44, height: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  catalogRow: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 12, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth * 2 },
  catalogThumb: { width: 110, height: 110, borderRadius: 16, overflow: 'hidden' },
  filterPanel: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2, padding: 14, gap: 12 },
});

export function AcademyCatalogScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['courses'], () => api.academy.courses());
  const [search, setSearch] = useState('');
  const [pathFilter, setPathFilter] = useState('all');
  const [lengthFilter, setLengthFilter] = useState<'all' | 'short' | 'long'>('all');
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const all = q.data.items;
  const paths = Array.from(new Map(all.map((c) => [c.pathKey, c.pathTitle])).entries());
  const needle = search.trim().toLowerCase();
  const filtered = all.filter((c) => {
    if (pathFilter !== 'all' && c.pathKey !== pathFilter) return false;
    if (lengthFilter === 'short' && c.minutes >= 50) return false;
    if (lengthFilter === 'long' && c.minutes < 50) return false;
    if (needle && !`${c.title} ${c.description} ${c.pathTitle} ${c.audience}`.toLowerCase().includes(needle)) return false;
    return true;
  });
  const clearing = pathFilter !== 'all' || lengthFilter !== 'all' || search.trim().length > 0;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey={pathFilter !== 'all' ? pathFilter : 'foundations'} eyebrow="COURSE CATALOG" title="Find your next learning season" body={`${all.length} published courses across ${paths.length} paths — each with original artwork, practical exercises and private reflection.`} coverLabel="Course catalog" showCover={false}>
        <StatStrip items={[{ label: 'published courses', value: String(all.length), icon: 'school-outline' }, { label: 'learning paths', value: String(paths.length), icon: 'map-outline' }]} />
      </AcademyHero>
      <View style={[stylesSheet.filterPanel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <TextField label="Search courses" value={search} onChangeText={setSearch} placeholder="communication, budgeting, kindness…" />
        <Stack gap={6}>
          <Text variant="label" style={{ color: a.accentGold }}>LEARNING PATH</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: 8 }}>
            <FilterChip label="All paths" active={pathFilter === 'all'} onPress={() => setPathFilter('all')} />
            {paths.map(([key, title]) => <FilterChip key={key} label={title} active={pathFilter === key} onPress={() => setPathFilter(key)} />)}
          </ScrollView>
        </Stack>
        <Stack gap={6}>
          <Text variant="label" style={{ color: a.accentGold }}>LENGTH</Text>
          <Row wrap gap={6}>
            {([['all', 'Any length'], ['short', 'Under 50 min'], ['long', '50+ min']] as const).map(([value, label]) => (
              <FilterChip key={value} label={label} active={lengthFilter === value} onPress={() => setLengthFilter(value)} />
            ))}
          </Row>
        </Stack>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{filtered.length} of {all.length} courses{clearing ? ' match' : ''}</Text>
          {clearing ? <Button size="sm" variant="tertiary" label="Clear filters" icon="close-circle-outline" onPress={() => { setSearch(''); setPathFilter('all'); setLengthFilter('all'); }} /> : null}
        </Row>
      </View>

      {filtered.length === 0 ? <EmptyState art="empty" title="No courses match those filters" body="Try a broader search or clear one of the filters." /> : null}
      {filtered.length ? (
        <EditorialSection title={clearing ? 'Best match' : 'Featured course'}>
          <CourseCard featured course={filtered[0]!} onPress={() => router.push({ pathname: '/learn/course', params: { key: filtered[0]!.id } })} />
        </EditorialSection>
      ) : null}
      {filtered.length > 1 ? (
        <EditorialSection title={clearing ? 'More matching courses' : 'All courses'} subtitle="Open a course to see its lessons, practical activities and assessment.">
          {filtered.slice(1).map((c) => {
            const pt = a.pathTheme(c.pathKey);
            return (
              <PressableScale key={c.id} accessibilityRole="button" accessibilityLabel={`Open course ${c.title}`} onPress={() => router.push({ pathname: '/learn/course', params: { key: c.id } })} scaleTo={0.985}>
                <View style={[stylesSheet.catalogRow, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
                  <View style={stylesSheet.catalogThumb}><AcademyCover coverKey={c.coverKey} pathKey={c.pathKey} label={c.title} height={110} /></View>
                  <Stack gap={4} style={{ flex: 1 }}>
                    <Text variant="label" style={{ color: pt.accent }} numberOfLines={1}>{c.pathTitle.toUpperCase()}</Text>
                    <Text variant="editorial" style={{ fontSize: 21, lineHeight: 24, color: a.paper.text }} numberOfLines={2}>{c.title}</Text>
                    <Text variant="caption" style={{ color: a.paper.textMuted }}>{c.lessonCount} lessons · {c.minutes} min{c.completedCount ? ` · ${c.percent}% done` : ''}</Text>
                    <Text variant="caption" style={{ color: a.paper.textMuted }} numberOfLines={2}>{c.description}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={pt.accent} />
                </View>
              </PressableScale>
            );
          })}
        </EditorialSection>
      ) : null}
    </Stack>
  );
}

// ---- Course + assessment ----------------------------------------------------------------------------------------
export function AcademyCourseScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useAcademyQuery(['course', key ?? ''], () => api.academy.course(key!), Boolean(key));
  const [assessmentStarted, setAssessmentStarted] = useState(false);
  const [assessmentBusy, setAssessmentBusy] = useState(false);
  const [mcqs, setMcqs] = useState<{ blockId: string; prompt: string; options: string[] }[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<{ percent: number; passed: boolean; explanations: { blockId: string; explanation: string; correct: boolean }[] } | null>(null);
  const enroll = useAction(async () => api.academy.enroll(key!), { invalidate: [['academy']], onDone: () => toast({ message: 'Enrolled. Your progress is private.', tone: 'success' }) });
  const submitAssessment = useAction(async () => api.academy.assessment(key!, answers), {
    invalidate: [['academy']],
    onDone: (r) => { setResult(r); toast({ message: r.passed ? `Assessment passed (${r.percent}%).` : `Not yet (${r.percent}%) — retries are free.`, tone: r.passed ? 'success' : 'info' }); },
  });
  const cert = useAction(async () => api.academy.certificate(key!, {}), { invalidate: [['academy']], onDone: () => toast({ message: 'Certificate issued — see Certificates.', tone: 'success' }) });
  const registerOffline = useAction(async () => api.academy.registerDownload('course', key!), { invalidate: [['academy']], onDone: () => toast({ message: 'Offline registration saved. Full device caching of lessons is still in development.', tone: 'info' }) });
  const startLearning = useAction(async () => {
    if (!key || !q.data) return null;
    const course = q.data.course;
    if (!course.enrolled) await api.academy.enroll(key);
    const lessons = course.modules.flatMap((m) => m.lessons);
    return (lessons.find((l) => !l.completedAt) ?? lessons[0])?.id ?? null;
  }, { invalidate: [['academy']], onDone: (lessonId) => { if (lessonId) router.push({ pathname: '/learn/lesson', params: { id: lessonId } }); } });

  const startAssessment = async () => {
    if (!q.data || assessmentBusy) return;
    setAssessmentBusy(true);
    try {
      const blocks: { blockId: string; prompt: string; options: string[] }[] = [];
      for (const m of q.data.course.modules) {
        for (const l of m.lessons) {
          const detail = await api.academy.lesson(l.id);
          for (const b of detail.lesson.blocks) if (b.kind === 'multiple_choice') blocks.push({ blockId: b.id, prompt: b.prompt, options: b.options });
        }
      }
      setMcqs(blocks);
      setAssessmentStarted(true);
    } catch (e) {
      toast({ message: errorText(e), tone: 'error' });
    } finally {
      setAssessmentBusy(false);
    }
  };

  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const c = q.data.course;
  const pt = a.pathTheme(c.pathKey);
  const objectives = c.modules.flatMap((m) => m.lessons).slice(0, 5).map((l) => l.objective);
  const totalLessons = c.lessonCount || 1;

  return (
    <Stack gap={22}>
      <View style={[courseStyles.hero, { backgroundColor: pt.soft, borderColor: pt.accent + '44' }]}>
        <View style={courseStyles.heroArt}><AcademyCover coverKey={c.coverKey} pathKey={c.pathKey} label={c.title} height={164} /></View>
        <View style={{ padding: 18, gap: 11 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Row gap={6} align="center"><View style={[courseStyles.dot, { backgroundColor: pt.accent }]} /><Text variant="label" style={{ color: pt.accent }}>{c.pathTitle.toUpperCase()}</Text></Row>
            <Pill label={c.tier === 'free' ? 'Free course' : 'Plus · future'} tone="surface" />
          </Row>
          <Text variant="display" style={{ fontSize: 33, lineHeight: 36, color: a.paper.text }}>{c.title}</Text>
          <Text style={{ color: a.paper.textMuted, lineHeight: 23 }}>{c.description}</Text>
          <Row wrap gap={6}>
            <Pill label={`${c.lessonCount} lessons`} tone="surface" icon="book-outline" />
            <Pill label={`${c.minutes} min`} tone="surface" icon="time-outline" />
            <Pill label="Self-paced" tone="surface" icon="leaf-outline" />
          </Row>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>For: {c.audience} · Editorial education; religious references are paraphrases pending scholarly review.</Text>
          <ProgressBar value={totalLessons ? c.completedCount / totalLessons : 0} label={`${c.completedCount}/${c.lessonCount} lessons completed`} color={pt.accent} />
          <Row wrap gap={8}>
            <Button label={c.percent ? 'Continue learning' : 'Start learning'} icon="play-outline" loading={startLearning.isPending} onPress={() => startLearning.mutate(undefined as never)} />
            {!c.enrolled ? <Button variant="outline" label="Enroll (free)" icon="add-circle-outline" loading={enroll.isPending} onPress={() => enroll.mutate(undefined as never)} /> : <Pill label="Enrolled" tone="surface" icon="checkmark-circle-outline" />}
          </Row>
          <Row wrap gap={6}>
            <Button size="sm" variant="outline" label="Register offline" icon="cloud-download-outline" loading={registerOffline.isPending} onPress={() => registerOffline.mutate(undefined as never)} />
            {c.percent === 100 ? <Button size="sm" variant="secondary" label="Get certificate" icon="ribbon-outline" loading={cert.isPending} onPress={() => cert.mutate(undefined as never)} /> : null}
            {c.action ? <Button size="sm" variant="tertiary" label={`Optional: ${c.action.label}`} trailingIcon="arrow-forward-outline" onPress={() => router.push(c.action!.route as never)} /> : null}
          </Row>
        </View>
      </View>

      {objectives.length ? (
        <EditorialSection title="What you will learn" subtitle="Practical ideas you can carry into ordinary life.">
          <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
            {objectives.map((o, i) => (
              <Row key={o} gap={12} align="flex-start" style={i > 0 ? [courseStyles.objectiveRow, { borderTopColor: a.paper.border }] : undefined}>
                <View style={[courseStyles.num, { backgroundColor: pt.soft }]}><Text variant="caption" weight="bold" style={{ color: pt.accent }}>{String(i + 1).padStart(2, '0')}</Text></View>
                <Text variant="small" style={{ color: a.paper.text, flex: 1, lineHeight: 21 }}>{o}</Text>
              </Row>
            ))}
          </View>
        </EditorialSection>
      ) : null}

      <EditorialSection title="Course journey" subtitle={`${c.modules.length} modules · ${c.lessonCount} lessons · about ${c.minutes} minutes`}>
        {c.modules.map((m, mi) => (
          <View key={m.id} style={{ gap: 10 }}>
            <Row gap={10} align="center">
              <View style={[courseStyles.moduleBadge, { backgroundColor: pt.accent }]}><Text variant="caption" weight="bold" style={{ color: a.dark ? '#11171C' : '#FAF7EF' }}>{mi + 1}</Text></View>
              <Stack gap={1} style={{ flex: 1 }}>
                <Text variant="label" style={{ color: pt.accent }}>MODULE {mi + 1}</Text>
                <Text variant="editorial" style={{ fontSize: 23, lineHeight: 26, color: a.paper.text }}>{m.title}</Text>
              </Stack>
              <Text variant="caption" style={{ color: a.paper.textMuted }}>{m.lessons.length} lessons</Text>
            </Row>
            <Stack gap={8}>
              {m.lessons.map((l, i) => (
                <LessonRowCard key={l.id} index={i + 1} lesson={l} pathKey={c.pathKey} onPress={() => router.push({ pathname: '/learn/lesson', params: { id: l.id } })} />
              ))}
            </Stack>
          </View>
        ))}
      </EditorialSection>

      <EditorialSection title="Course assessment" subtitle="A short factual check of lesson ideas — retries are free and your marriage is never scored.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
          <Row gap={10} align="center">
            <View style={[courseStyles.assessIcon, { backgroundColor: pt.soft }]}><Icon name="help-circle-outline" size={24} color={pt.accent} /></View>
            <Stack gap={1} style={{ flex: 1 }}>
              <Text variant="cardTitle" style={{ color: a.paper.text }}>{c.lessonCount} factual questions</Text>
              <Text variant="caption" style={{ color: a.paper.textMuted }}>70% passes · unlimited retries · no faith or relationship score</Text>
            </Stack>
          </Row>
          {!assessmentStarted ? (
            <Button label={assessmentBusy ? 'Loading questions…' : 'Start assessment'} icon="checkmark-circle-outline" variant="secondary" loading={assessmentBusy} onPress={() => void startAssessment()} />
          ) : (
            <Stack gap={14}>
              <ProgressBar value={mcqs.length ? Object.keys(answers).length / mcqs.length : 0} label={`${Object.keys(answers).length}/${mcqs.length} answered`} color={pt.accent} />
              {mcqs.map((m, i) => (
                <Stack key={m.blockId} gap={6}>
                  <Text weight="semibold" style={{ color: a.paper.text, lineHeight: 21 }}>{i + 1}. {m.prompt}</Text>
                  {m.options.map((o, oi) => {
                    const selected = answers[m.blockId] === oi;
                    return (
                      <Pressable key={oi} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={o} onPress={() => !result && setAnswers((prev) => ({ ...prev, [m.blockId]: oi }))}>
                        <View style={[courseStyles.option, { backgroundColor: selected ? pt.soft : a.paper.paperMuted, borderColor: selected ? pt.accent : a.paper.border }]}>
                          <View style={[courseStyles.radio, { borderColor: selected ? pt.accent : a.paper.borderStrong }]}>{selected ? <View style={[courseStyles.radioDot, { backgroundColor: pt.accent }]} /> : null}</View>
                          <Text variant="small" style={{ color: a.paper.text, flex: 1 }}>{o}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </Stack>
              ))}
              <Button label="Submit assessment" icon="checkmark-circle-outline" loading={submitAssessment.isPending} disabled={Object.keys(answers).length < mcqs.length || Boolean(result)} onPress={() => submitAssessment.mutate(undefined as never)} />
              {result ? (
                <View style={[courseStyles.resultPanel, { backgroundColor: result.passed ? a.paper.selected : a.paper.paperMuted, borderColor: result.passed ? a.paper.selectedBorder : a.paper.border }]}>
                  <Text variant="display" style={{ color: a.paper.text }}>{result.percent}%</Text>
                  <Text weight="semibold" style={{ color: a.paper.text }} accessibilityLiveRegion="polite">{result.passed ? 'Passed — well done.' : 'Keep going — review the notes and retry.'}</Text>
                  {result.explanations.filter((e) => !e.correct).map((e) => <Text key={e.blockId} variant="small" style={{ color: a.paper.textMuted }}>• {e.explanation}</Text>)}
                  {!result.passed ? <Button size="sm" variant="outline" label="Try assessment again" icon="refresh-outline" onPress={() => { setAnswers({}); setResult(null); }} /> : null}
                </View>
              ) : null}
            </Stack>
          )}
        </View>
      </EditorialSection>
      {c.percent === 100 ? (
        <View style={[stylesSheet.reviewCard, { backgroundColor: pt.soft, borderColor: pt.accent + '44' }]}>
          <View style={[stylesSheet.reviewIcon, { backgroundColor: a.dark ? '#FFFFFF12' : '#FFFFFF99' }]}><Icon name="ribbon-outline" size={24} color={pt.accent} /></View>
          <Stack gap={4} style={{ flex: 1 }}>
            <Text variant="editorial" style={{ fontSize: 23, lineHeight: 27, color: a.paper.text }}>Course complete</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>Every lesson is complete. Issue your participation certificate from above; it is not an accredited qualification.</Text>
          </Stack>
        </View>
      ) : null}
      <EditorialNotice pathKey={c.pathKey}>{q.data.notice} Completing this course records education only — it is not an accredited qualification.</EditorialNotice>
    </Stack>
  );
}
const courseStyles = StyleSheet.create({
  hero: { borderRadius: 26, borderWidth: 1, overflow: 'hidden' },
  heroArt: { height: 164, overflow: 'hidden' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  panel: { borderRadius: 22, borderWidth: StyleSheet.hairlineWidth * 2, padding: 16, gap: 14 },
  objectiveRow: { borderTopWidth: StyleSheet.hairlineWidth * 2, paddingTop: 12 },
  num: { width: 32, height: 32, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  moduleBadge: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  assessIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, padding: 12 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  resultPanel: { borderRadius: 18, borderWidth: 1, padding: 14, gap: 6 },
});

// ---- Lesson player -------------------------------------------------------------------------------------------------
type AnswerState = Record<string, unknown>;
type BlockSource = { id: string; title: string; reference: string; detail: string; reviewStatus?: string };

function FlashcardDeck({ cards }: { cards: { front: string; back: string }[] }) {
  const a = useAcademyTheme();
  const [flipped, setFlipped] = useState<Record<number, boolean>>({});
  return (
    <Card>
      <Text variant="cardTitle" style={{ color: a.paper.text }}>Flashcards — tap to reveal</Text>
      {cards.map((c, i) => {
        const shown = Boolean(flipped[i]);
        return (
          <Pressable key={i} onPress={() => setFlipped((f) => ({ ...f, [i]: !f[i] }))} accessibilityRole="button" accessibilityState={{ expanded: shown }} accessibilityLabel={`Flashcard ${c.front}${shown ? `, answer: ${c.back}` : ', tap to reveal answer'}`}>
            <Surface tone="primarySoft" style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
              <Stack gap={4}>
                <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{c.front}</Text>
                {shown ? <Text variant="small" style={{ color: a.paper.textMuted }}>{c.back}</Text> : <Text variant="caption" style={{ color: a.paper.textMuted }}>Tap to reveal</Text>}
              </Stack>
            </Surface>
          </Pressable>
        );
      })}
    </Card>
  );
}

function BlockView({ block, answer, onAnswer, largeText, sources, pathKey }: { block: LessonBlock; answer: unknown; onAnswer: (a: unknown) => void; largeText: boolean; sources: BlockSource[]; pathKey?: string }) {
  const a = useAcademyTheme();
  const size = largeText ? 19 : 16;
  const p = { backgroundColor: a.paper.paper, borderColor: a.paper.border };
  switch (block.kind) {
    case 'illustrated_reading':
      return (
        <View style={[lessonStyles.reading, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
          <AcademyCover coverKey={block.illustrationKey} pathKey={pathKey} label={block.title} height={136} />
          <View style={{ padding: 18, gap: 11 }}>
            <Row gap={7} align="center"><View style={[lessonStyles.readingRule, { backgroundColor: a.pathTheme(pathKey).accent }]} /><Text variant="label" style={{ color: a.pathTheme(pathKey).accent }}>READING</Text></Row>
            <Text variant="editorial" style={{ fontSize: 27, lineHeight: 30, color: a.paper.text }}>{block.title}</Text>
            <Text style={{ fontSize: size + 1, lineHeight: (size + 1) * 1.62, color: a.paper.text }}>{block.body}</Text>
            <Row gap={6} align="flex-start"><Icon name="image-outline" size={13} color={a.paper.textMuted} /><Text variant="caption" style={{ color: a.paper.textMuted, flex: 1 }}>{block.altText}</Text></Row>
          </View>
        </View>
      );
    case 'educational_cards':
      return (
        <Card>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text>
          {block.cards.map((c) => <Stack key={c.heading} gap={2}><Text weight="semibold" style={{ color: a.paper.text }}>{c.heading}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{c.body}</Text></Stack>)}
        </Card>
      );
    case 'multiple_choice': {
      const selected = (answer as { selectedIndex?: number } | undefined)?.selectedIndex;
      return (
        <Card>
          <Label tone="green">KNOWLEDGE CHECK</Label>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.prompt}</Text>
          {block.options.map((o, i) => (
            <Pressable key={i} accessibilityRole="radio" accessibilityState={{ selected: selected === i }} accessibilityLabel={o} onPress={() => onAnswer({ blockId: block.id, kind: 'multiple_choice', selectedIndex: i })}>
              <Surface tone={selected === i ? 'primarySoft' : 'surface'} style={selected === i ? { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder } : p}><Text variant="small" style={{ color: a.paper.text }}>{o}</Text></Surface>
            </Pressable>
          ))}
        </Card>
      );
    }
    case 'true_false': {
      const selected = (answer as { value?: boolean } | undefined)?.value;
      return (
        <Card>
          <Label tone="green">TRUE OR FALSE</Label>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.statement}</Text>
          <Row gap={space.sm}>
            <Button size="sm" variant={selected === true ? 'primary' : 'secondary'} label="True" onPress={() => onAnswer({ blockId: block.id, kind: 'true_false', value: true })} />
            <Button size="sm" variant={selected === false ? 'primary' : 'secondary'} label="False" onPress={() => onAnswer({ blockId: block.id, kind: 'true_false', value: false })} />
          </Row>
        </Card>
      );
    }
    case 'ordering': {
      const order = (answer as { order?: string[] } | undefined)?.order ?? [];
      return (
        <Card>
          <Label tone="green">PUT IN ORDER</Label>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.prompt}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Tap steps in the right order ({order.length}/{block.steps.length} placed). Tap a placed step to remove it.</Text>
          {block.steps.map((s) => {
            const selected = order.includes(s);
            return (
              <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${selected ? `Remove step ${order.indexOf(s) + 1}` : 'Place step'}: ${s}`} onPress={() => onAnswer({ blockId: block.id, kind: 'ordering', order: selected ? order.filter((x) => x !== s) : [...order, s] })}>
                <Surface tone={selected ? 'primarySoft' : 'surface'} style={selected ? { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder } : p}>
                  <Text variant="small" style={{ color: a.paper.text }}>{selected ? `${order.indexOf(s) + 1}. ` : ''}{s}</Text>
                </Surface>
              </Pressable>
            );
          })}
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{block.explanation}</Text>
        </Card>
      );
    }
    case 'matching': {
      const map = ((answer as { mapping?: Record<string, string> } | undefined)?.mapping ?? {}) as Record<string, string>;
      const rights = Array.from(new Set(block.pairs.map((pair) => pair.right)));
      return (
        <Card>
          <Label tone="green">MATCHING</Label>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.prompt}</Text>
          {block.pairs.map((pair) => (
            <Stack key={pair.left} gap={2}>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{pair.left}</Text>
              <Row wrap gap={4}>{rights.map((r) => <Button key={r} size="sm" variant={map[pair.left] === r ? 'primary' : 'outline'} label={r} onPress={() => onAnswer({ blockId: block.id, kind: 'matching', mapping: { ...map, [pair.left]: r } })} />)}</Row>
            </Stack>
          ))}
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{block.explanation}</Text>
        </Card>
      );
    }
    case 'categorize': {
      const assignment = ((answer as { assignment?: Record<string, string> } | undefined)?.assignment ?? {}) as Record<string, string>;
      return (
        <Card>
          <Label tone="green">SORT IT</Label>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.prompt}</Text>
          {block.items.map((item) => (
            <Stack key={item.label} gap={2}>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{item.label}</Text>
              <Row wrap gap={4}>{block.categories.map((cat) => <Button key={cat} size="sm" variant={assignment[item.label] === cat ? 'primary' : 'outline'} label={cat} onPress={() => onAnswer({ blockId: block.id, kind: 'categorize', assignment: { ...assignment, [item.label]: cat } })} />)}</Row>
            </Stack>
          ))}
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{block.explanation}</Text>
        </Card>
      );
    }
    case 'flashcards':
      return <FlashcardDeck cards={block.cards} />;
    case 'reflection_private':
      return (
        <Card>
          <Label>PRIVATE REFLECTION</Label>
          <Text variant="small" style={{ color: a.paper.text }}>{block.prompt}</Text>
          <TextField label="Only you can see this" value={typeof answer === 'string' ? answer : ''} onChangeText={(t) => onAnswer(t)} placeholder={block.placeholder} multiline maxLength={4000} />
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Never shared automatically, never shown to your spouse, never used for recommendations.</Text>
        </Card>
      );
    case 'reflection_shared':
      return <Card><Label tone="green">SHARE IF YOU WISH</Label><Text variant="small" style={{ color: a.paper.text }}>{block.prompt}</Text><Text variant="caption" style={{ color: a.paper.textMuted }}>Share only what you choose, in your own words and time.</Text></Card>;
    case 'guided_conversation':
      return <Card><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text>{block.prompts.map((prompt) => <Text key={prompt} variant="small" style={{ color: a.paper.text }}>• {prompt}</Text>)}<Text variant="caption" style={{ color: a.paper.textMuted }}>Revealing answers to each other is always optional (mutual-reveal mode: {block.revealMode}).</Text></Card>;
    case 'practical_activity':
      return <Card><Label tone="green">TRY IT · {block.minutes} MIN</Label><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text><Text variant="small" style={{ color: a.paper.text }}>{block.body}</Text>{block.actionKey ? <Text variant="caption" style={{ color: a.paper.textMuted }}>After this lesson you can open the related tool if you wish — nothing is created without your confirmation.</Text> : null}</Card>;
    case 'audio':
      return <Card><Icon name="headset-outline" size={26} color={a.accentGreen} /><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{block.src ? 'Audio available — transcript below.' : 'Transcript only — licensed audio recordings are not available yet.'}{block.syntheticNarration ? ' Synthetic narration is disclosed.' : ''}</Text><Text variant="small" style={{ color: a.paper.text }}>{block.transcript}</Text></Card>;
    case 'video':
      return <Card><Icon name="videocam-outline" size={26} color={a.accentGreen} /><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{block.src ? 'Video with captions.' : 'Transcript only — licensed video is not available yet.'}</Text><Text variant="small" style={{ color: a.paper.text }}>{block.transcript}</Text></Card>;
    case 'interactive_diagram':
      return <Card><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text><Text variant="small" style={{ color: a.paper.text }}>{block.body}</Text>{block.points.map((point) => <Stack key={point.label} gap={2}><Text weight="semibold" variant="small" style={{ color: a.paper.text }}>{point.label}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{point.detail}</Text></Stack>)}</Card>;
    case 'timeline':
      return <Card><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text>{block.events.map((e) => <Row key={e.label} gap={space.sm}><Icon name="ellipse" size={12} color={a.accentGold} /><Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{e.label}</Text><Text variant="caption" style={{ color: a.paper.textMuted }}>{e.detail}</Text></Stack></Row>)}</Card>;
    case 'source_card': {
      const source = sources.find((x) => x.id === block.sourceId);
      return <Card><Label>SOURCE</Label><Text variant="cardTitle" style={{ color: a.paper.text }}>{source?.title ?? block.sourceId}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{source?.reference} — {source?.detail}</Text>{source?.reviewStatus ? <Pill label={source.reviewStatus.replaceAll('_', ' ')} tone="surface" /> : null}<Text variant="caption" style={{ color: a.paper.textMuted }}>{block.note}</Text></Card>;
    }
    case 'scenario_question':
      return <Card><Text variant="cardTitle" style={{ color: a.paper.text }}>Scenario practice</Text><Text variant="small" style={{ color: a.paper.text }}>{block.prompt}</Text><Button size="sm" variant="secondary" label="Open the scenario" icon="git-branch-outline" onPress={() => router.push({ pathname: '/learn/scenario', params: { key: block.scenarioKey } })} /></Card>;
    case 'knowledge_check_intro':
      return <Card><Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text><Text variant="small" style={{ color: a.paper.textMuted }}>{block.body}</Text></Card>;
    case 'summary':
      return <Card><Label tone="green">REMEMBER</Label>{block.points.map((point) => <Text key={point} variant="small" style={{ color: a.paper.text }}>• {point}</Text>)}</Card>;
    default:
      return null;
  }
}

export function AcademyLessonScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useAcademyQuery(['lesson', id ?? ''], () => api.academy.lesson(id!), Boolean(id));
  const [index, setIndex] = useState<number | null>(null);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [reflection, setReflection] = useState('');
  const [largeText, setLargeText] = useState(false);
  const [results, setResults] = useState<Record<string, { correct: boolean | null; explanation: string }>>({});
  const [confirmAction, setConfirmAction] = useState(false);
  const [completedNow, setCompletedNow] = useState(false);

  useEffect(() => {
    if (q.data && index === null) {
      const lesson = q.data.lesson;
      setIndex(Math.min(lesson.position || 0, Math.max(0, lesson.blocks.length - 1)));
      setReflection(lesson.reflection ?? '');
      setAnswers((lesson.answers ?? {}) as Record<string, unknown>);
      setCompletedNow(Boolean(lesson.completedAt));
    }
  }, [q.data, index]);

  const save = useAction(async (b: Record<string, unknown>) => {
    await api.academy.saveProgress(id!, b);
    return { completed: b.completed === true };
  }, {
    invalidate: [['academy']],
    onDone: (r) => {
      if (r.completed) { setCompletedNow(true); toast({ message: 'Lesson complete. Saved privately to My learning.', tone: 'success' }); }
    },
  });
  const bookmark = useAction(async () => api.academy.toggleBookmark(id!), { invalidate: [['academy']] });
  const share = useAction(async () => api.academy.createSharedSession(id!), { onDone: () => router.push('/learn/shared') });

  if (q.isLoading || index === null) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const lesson = q.data.lesson;
  const pt = a.pathTheme(lesson.pathKey);
  const blocks = lesson.blocks;
  const block = blocks[Math.min(index, blocks.length - 1)]!;
  const isLast = index === blocks.length - 1;
  const isCompleted = Boolean(lesson.completedAt) || completedNow;

  const collectAnswers = (): unknown[] => blocks.flatMap((b) => {
    const ans = answers[b.id];
    if (ans === undefined) return [];
    if (typeof ans === 'string') return [{ blockId: b.id, kind: 'text', text: ans }];
    return [ans];
  });

  const checkNow = async () => {
    try {
      const res = await api.academy.check(id!, collectAnswers());
      setResults(Object.fromEntries(res.results.map((r) => [r.blockId, r])));
    } catch (e) {
      toast({ message: errorText(e), tone: 'error' });
    }
  };

  const setAnswer = (blockId: string, value: unknown) => setAnswers((prev) => ({ ...prev, [blockId]: value }));
  const summaryBlock = blocks.find((b) => b.kind === 'summary');

  return (
    <Stack gap={18}>
      <View style={[lessonStyles.header, { backgroundColor: pt.soft, borderColor: pt.accent + '44' }]}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Row gap={7} align="center"><ThemeMotifBadge pathKey={lesson.pathKey} size={30} /><Text variant="label" style={{ color: pt.accent, flexShrink: 1 }} numberOfLines={1}>{lesson.courseTitle.toUpperCase()}</Text></Row>
          <Pill label={`${lesson.minutes} min`} tone="surface" icon="time-outline" />
        </Row>
        <Text variant="display" style={{ fontSize: 31, lineHeight: 34, color: a.paper.text }}>{lesson.title}</Text>
        <Text style={{ color: a.paper.textMuted, lineHeight: 21 }}>{lesson.objective}</Text>
        <Row gap={5} align="center">
          {blocks.map((_, i) => <View key={i} style={[lessonStyles.progressDot, { backgroundColor: i <= index ? pt.accent : a.dark ? '#FFFFFF22' : '#FFFFFF88', flex: i === index ? 2.2 : 1 }]} />)}
        </Row>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Block {index + 1} of {blocks.length}</Text>
          <Text variant="caption" weight="semibold" style={{ color: a.paper.textMuted }}>{lesson.pathKey ? pt.label : 'Academy'}</Text>
        </Row>
        <Row wrap gap={6}>
          <Button size="sm" variant="outline" label={lesson.saved ? 'Saved' : 'Save'} icon={lesson.saved ? 'bookmark' : 'bookmark-outline'} onPress={() => bookmark.mutate(undefined as never)} />
          <Button size="sm" variant="outline" label={largeText ? 'Text: large' : 'Text: standard'} icon="text-outline" onPress={() => setLargeText((v) => !v)} />
          <Button size="sm" variant="outline" label="Learn together" icon="people-outline" loading={share.isPending} onPress={() => share.mutate(undefined as never)} />
          {lesson.action ? <Button size="sm" variant="outline" label={lesson.action.label} icon="arrow-forward-outline" onPress={() => setConfirmAction(true)} /> : null}
        </Row>
      </View>

      <BlockView
        block={block}
        answer={block.kind === 'reflection_private' ? reflection : answers[block.id]}
        onAnswer={(value) => {
          if (block.kind === 'reflection_private') setReflection(String(value ?? ''));
          else setAnswer(block.id, value);
        }}
        largeText={largeText}
        sources={lesson.sources}
        pathKey={lesson.pathKey}
      />

      {results[block.id] ? (
        <View style={[lessonStyles.feedback, { backgroundColor: results[block.id]!.correct ? a.paper.selected : a.paper.paperMuted, borderColor: results[block.id]!.correct ? a.paper.selectedBorder : a.paper.border }]}>
          <Icon name={results[block.id]!.correct === null ? 'information-circle-outline' : results[block.id]!.correct ? 'checkmark-circle' : 'refresh-circle-outline'} size={20} color={results[block.id]!.correct ? a.accentGreen : a.accentGold} />
          <Text variant="small" accessibilityLiveRegion="polite" style={{ color: a.paper.text, flex: 1 }}>
            {results[block.id]!.correct === null ? 'Not graded — participation only. ' : results[block.id]!.correct ? 'Correct. ' : 'Not quite. '}{results[block.id]!.explanation}
          </Text>
        </View>
      ) : null}

      <Row wrap gap={10} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Button size="sm" variant="secondary" label="Back" icon="arrow-back-outline" disabled={index === 0} onPress={() => setIndex(Math.max(0, index - 1))} />
        <Row gap={8} align="center">
          {['multiple_choice', 'true_false', 'ordering', 'matching', 'categorize'].includes(block.kind) ? (
            <Button size="sm" variant="outline" label="Check answer" icon="help-circle-outline" onPress={() => void checkNow()} />
          ) : null}
          {!isLast ? (
            <Button size="sm" label="Next" trailingIcon="arrow-forward-outline" onPress={() => { save.mutate({ position: index + 1, reflection: reflection || undefined } as never); setIndex(Math.min(blocks.length - 1, index + 1)); }} />
          ) : (
            <Button size="sm" label={isCompleted ? 'Completed ✓' : 'Mark complete'} icon="checkmark-circle-outline" loading={save.isPending} onPress={() => save.mutate({ completed: true, position: index, reflection: reflection || null, answers: collectAnswers() } as never)} />
          )}
        </Row>
      </Row>

      {block.kind === 'reflection_private' ? (
        <Button size="sm" variant="outline" label="Save reflection privately" icon="lock-closed-outline" loading={save.isPending} onPress={() => save.mutate({ reflection, position: index } as never)} />
      ) : null}

      {isLast && isCompleted ? (
        <View style={[lessonStyles.complete, { backgroundColor: pt.soft, borderColor: pt.accent + '44' }]}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Row gap={7} align="center"><MemoriesSprig width={46} height={22} /><Text variant="label" style={{ color: pt.accent }}>LESSON COMPLETE</Text></Row>
            <Icon name="checkmark-circle" size={28} color={pt.accent} />
          </Row>
          <Text variant="display" style={{ fontSize: 30, lineHeight: 33, color: a.paper.text }}>Take this with you</Text>
          <Text style={{ color: a.paper.textMuted }}>{lesson.objective}</Text>
          {summaryBlock?.kind === 'summary' ? summaryBlock.points.map((point) => (
            <Row key={point} gap={8} align="flex-start"><Icon name="checkmark-circle-outline" size={17} color={pt.accent} /><Text variant="small" style={{ color: a.paper.text, flex: 1 }}>{point}</Text></Row>
          )) : null}
          <Button size="sm" variant="secondary" label="Back to course" icon="arrow-back-outline" onPress={() => router.push({ pathname: '/learn/course', params: { key: lesson.courseId } })} />
        </View>
      ) : null}

      <EditorialNotice pathKey={lesson.pathKey}>{lesson.notice} Review: editorial {lesson.reviewStatus.replaceAll('_', ' ')}; scholarly {lesson.religiousReview.replaceAll('_', ' ')}; professional {lesson.professionalReview.replaceAll('_', ' ')}.</EditorialNotice>
      <Dialog visible={confirmAction} title="Open related tool?" body="Nothing will be created or changed — this only opens the tool so you can decide." confirmLabel="Open" onConfirm={() => { setConfirmAction(false); if (lesson.action) router.push(lesson.action.route as never); }} onClose={() => setConfirmAction(false)} />
    </Stack>
  );
}
const lessonStyles = StyleSheet.create({
  header: { borderRadius: 26, borderWidth: 1, padding: 18, gap: 10 },
  progressDot: { height: 4, borderRadius: 2 },
  reading: { borderRadius: 24, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  readingRule: { width: 18, height: 3, borderRadius: 2 },
  feedback: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', borderRadius: 16, borderWidth: 1, padding: 13 },
  complete: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 10 },
});

// ---- Scenarios -----------------------------------------------------------------------------------------------------
export function AcademyScenariosScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['scenarios'], () => api.academy.scenarios());
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="conflict" eyebrow="SCENARIO PRACTICE" title="See another angle" body="Short fictional situations. Explore responses and perspectives — complex situations rarely have one universal answer, and nothing here diagnoses your marriage." showCover={false} />
      <EditorialSection title={`${q.data.items.length} short scenarios`} subtitle="Tap one to explore a fictional couple’s conversation.">
        {q.data.items.map((s) => (
          <PressableScale key={s.key} accessibilityRole="button" accessibilityLabel={`Open scenario ${s.title}`} onPress={() => router.push({ pathname: '/learn/scenario', params: { key: s.key } })} scaleTo={0.985}>
            <View style={[courseStyles.option, { alignItems: 'flex-start', padding: 14, backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
              <View style={[scenarioStyles.icon, { backgroundColor: a.pathTheme('conflict').soft }]}><Icon name="git-branch-outline" size={20} color={a.pathTheme('conflict').accent} /></View>
              <Stack gap={3} style={{ flex: 1 }}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="editorial" style={{ fontSize: 21, lineHeight: 24, color: a.paper.text, flex: 1 }}>{s.title}</Text>
                  {s.started ? <Pill label="Started" tone="surfaceMuted" /> : null}
                </Row>
                <Text variant="small" style={{ color: a.paper.textMuted }} numberOfLines={2}>{s.context}</Text>
              </Stack>
              <Icon name="chevron-forward" size={17} color={a.paper.textMuted} />
            </View>
          </PressableScale>
        ))}
      </EditorialSection>
    </Stack>
  );
}
const scenarioStyles = StyleSheet.create({ icon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' } });

export function AcademyScenarioScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useAcademyQuery(['scenario', key ?? ''], () => api.academy.scenario(key!), Boolean(key));
  const [nodeId, setNodeId] = useState('n1');
  const [feedback, setFeedback] = useState<{ explanation: string; perspective: string } | null>(null);
  const [reflection, setReflection] = useState('');
  const respond = useAction(async (choiceId: string) => api.academy.scenarioRespond(key!, nodeId, choiceId), {
    onDone: (r) => {
      setFeedback({ explanation: r.explanation, perspective: r.perspective });
      if (r.nextNodeId) setNodeId(r.nextNodeId);
    },
  });
  const journal = useAction(async () => api.academy.createJournal({ title: `Scenario: ${q.data?.scenario.title ?? key}`, body: reflection }), {
    onDone: () => { setReflection(''); toast({ message: 'Reflection saved privately to your journal.', tone: 'success' }); },
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const s = q.data.scenario;
  const node = s.nodes.find((n) => n.id === nodeId) ?? s.nodes[0]!;
  const finished = node.choices.every((c) => !c.nextNodeId);
  return (
    <Stack gap={space.md}>
      <AcademyHero pathKey="conflict" eyebrow="FICTIONAL SCENARIO" title={s.title} body={s.context} coverLabel={s.title}>
        <Stack gap={3}>
          {s.characters.map((c) => <Text key={c.name} variant="caption" style={{ color: a.paper.textMuted }}><Text weight="semibold" style={{ color: a.paper.text }}>{c.name}</Text> — {c.description}</Text>)}
        </Stack>
      </AcademyHero>
      <Card>
        <Label tone="green">{node.speaker.toUpperCase()}</Label>
        <Text variant="editorial" style={{ fontSize: 25, lineHeight: 29, color: a.paper.text }}>{node.dialogue}</Text>
      </Card>
      {feedback ? (
        <Surface style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
          <Stack gap={4}>
            <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{feedback.perspective}</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>{feedback.explanation}</Text>
          </Stack>
        </Surface>
      ) : null}
      <Stack gap={space.sm}>
        {node.choices.map((c) => (
          <Button key={c.id} variant="outline" label={c.label} onPress={() => respond.mutate(c.id)} loading={respond.isPending} />
        ))}
      </Stack>
      {finished && feedback ? (
        <Card>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>Reflect privately (optional)</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{s.reflectionPrompt}</Text>
          <TextField label="Private reflection" value={reflection} onChangeText={setReflection} multiline maxLength={4000} placeholder="Only you will see this." />
          <Button size="sm" label="Save to my journal" icon="journal-outline" disabled={!reflection.trim()} loading={journal.isPending} onPress={() => journal.mutate(undefined as never)} />
        </Card>
      ) : null}
      <EditorialNotice pathKey="conflict">{q.data.notice}</EditorialNotice>
    </Stack>
  );
}

// ---- Programs --------------------------------------------------------------------------------------------------------
export function AcademyProgramsScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['programs'], () => api.academy.programs());
  const enroll = useAction(async (key: string) => api.academy.enrollProgram(key), {
    invalidate: [['academy']],
    onDone: (r) => router.push({ pathname: '/learn/program', params: { id: r.id } }),
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const published = q.data.items.filter((p) => p.status === 'published');
  const drafts = q.data.items.filter((p) => p.status !== 'published');
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="lifelong" eyebrow="GUIDED PROGRAMS" title="Small steps, gentle pacing" body="Structured multi-day journeys with pause, skip and resume — never a punitive streak. Completing a program is an educational record, not a promise of outcomes." showCover={false}>
        <StatStrip items={[{ label: 'published programs', value: String(published.length), icon: 'calendar-outline' }, { label: 'in development', value: String(drafts.length), icon: 'time-outline' }]} />
      </AcademyHero>
      <EditorialSection title="Available programs" subtitle="Start any time; pause or skip a day without penalty.">
        {published.map((p) => {
          const pk = pathForCourse(p.courseKey);
          const pt = a.pathTheme(pk);
          return (
            <View key={p.key} style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, padding: 16, gap: 9 }]}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Row gap={8} align="center"><ThemeMotifBadge pathKey={pk} size={32} /><Text variant="label" style={{ color: pt.accent }}>{pt.label.toUpperCase()}</Text></Row>
                <Pill label={`${p.days} days`} tone="surfaceMuted" icon="calendar-outline" />
              </Row>
              <Text variant="editorial" style={{ fontSize: 24, lineHeight: 27, color: a.paper.text }}>{p.title}</Text>
              <Text variant="small" style={{ color: a.paper.textMuted }}>{p.summary}</Text>
              {p.enrolled && p.enrollmentId ? (
                <Button size="sm" variant="secondary" label={p.enrollmentStatus === 'completed' ? 'Review program' : 'Open my program'} icon="arrow-forward-outline" onPress={() => router.push({ pathname: '/learn/program', params: { id: p.enrollmentId! } })} />
              ) : <Button size="sm" label="Start program" icon="play-outline" loading={enroll.isPending} onPress={() => enroll.mutate(p.key)} />}
            </View>
          );
        })}
      </EditorialSection>
      {drafts.length ? (
        <EditorialSection title="In development" subtitle="Structured outlines awaiting authoring — not placeholder promises.">
          {drafts.map((p) => (
            <View key={p.key} style={[lessonStyles.feedback, { backgroundColor: a.paper.paperMuted, borderColor: a.paper.border, alignItems: 'center' }]}>
              <Icon name="time-outline" size={18} color={a.paper.textMuted} />
              <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold" style={{ color: a.paper.text }}>{p.title}</Text><Text variant="caption" style={{ color: a.paper.textMuted }}>{p.days} days · {p.summary}</Text></Stack>
            </View>
          ))}
        </EditorialSection>
      ) : null}
    </Stack>
  );
}

export function AcademyProgramScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const a = useAcademyTheme();
  const q = useAcademyQuery(['program', id ?? ''], () => api.academy.programEnrollment(id!), Boolean(id));
  const act = useAction(async (action: string) => api.academy.programAction(id!, action), { invalidate: [['academy']] });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const e = q.data;
  return (
    <Stack gap={space.md}>
      <AcademyHero pathKey="lifelong" eyebrow={`GUIDED PROGRAM · ${e.status.replaceAll('_', ' ').toUpperCase()}`} title={e.title} body={`Day ${Math.min(e.currentDay + 1, e.totalDays)} of ${e.totalDays} — go at your own pace, no penalties.`} showCover={false}>
        <ProgressBar value={e.totalDays ? e.currentDay / e.totalDays : 0} label={`${Math.min(100, Math.round(e.totalDays ? (e.currentDay / e.totalDays) * 100 : 0))}%`} color={a.pathTheme('lifelong').accent} />
      </AcademyHero>
      {e.status === 'completed' ? <EmptyState art="learn" title="Program complete" body="Well done for showing up. You can revisit any lesson in My learning." /> : (
        <Card>
          <Label tone="green">TODAY · {e.today.kind.replaceAll('_', ' ').toUpperCase()}</Label>
          {e.today.lesson ? (
            <>
              <Text variant="cardTitle" style={{ color: a.paper.text }}>{e.today.lesson.title}</Text>
              <Text variant="small" style={{ color: a.paper.textMuted }}>{e.today.lesson.objective}</Text>
              <Button size="sm" label="Open today’s lesson" icon="play-outline" onPress={() => router.push({ pathname: '/learn/lesson', params: { id: e.today.lesson!.id } })} />
            </>
          ) : <Text variant="small" style={{ color: a.paper.textMuted }}>{e.today.kind === 'shared_discussion' ? 'A guided conversation with your spouse — use the prompts in this week’s lesson, or simply talk.' : 'A private reflection day. Jot a few lines in your journal.'}</Text>}
        </Card>
      )}
      <Row wrap gap={4}>
        <Button size="sm" label="Complete today" icon="checkmark-circle-outline" disabled={e.status !== 'active'} loading={act.isPending} onPress={() => act.mutate('complete_day')} />
        <Button size="sm" variant="secondary" label="Skip today" icon="arrow-forward-outline" disabled={e.status !== 'active'} onPress={() => act.mutate('skip_day')} />
        {e.status === 'paused' ? <Button size="sm" variant="outline" label="Resume" onPress={() => act.mutate('resume')} /> : <Button size="sm" variant="outline" label="Pause" disabled={e.status !== 'active'} onPress={() => act.mutate('pause')} />}
        <Button size="sm" variant="tertiary" label="All programs" onPress={() => router.push('/learn/programs')} />
      </Row>
      <Text variant="caption" style={{ color: a.paper.textMuted }}>Completed: {e.completedDays.length} · Skipped by choice: {e.skippedDays.length} · No penalties, ever.</Text>
    </Stack>
  );
}

// ---- Daily / library / search --------------------------------------------------------------------------------------
export function AcademyDailyScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['daily'], () => api.academy.daily());
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const l = q.data.lesson;
  const pk = DAILY_THEMES[l.category] ?? 'foundations';
  return (
    <Stack gap={20}>
      <AcademyHero personal pathKey={pk} eyebrow={`TODAY’S SHORT LESSON · ${l.minutes} MIN`} title={l.title} body={l.insight} coverLabel={l.title} />
      <EditorialSection title="A small example" subtitle="One ordinary moment where today’s idea shows up.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
          <Text variant="editorial" style={{ fontSize: 22, lineHeight: 26, color: a.paper.text }}>“{l.example}”</Text>
        </View>
      </EditorialSection>
      <EditorialSection title="Optional practice" subtitle="A tiny experiment, not homework.">
        <View style={[courseStyles.panel, { backgroundColor: a.pathTheme(pk).soft, borderColor: a.pathTheme(pk).accent + '44' }]}>
          <Text style={{ color: a.paper.text, lineHeight: 23 }}>{l.activity}</Text>
        </View>
      </EditorialSection>
      <EditorialNotice pathKey={pk}>Reviewed library content — never generated on the spot. Choose categories in Learning preferences.</EditorialNotice>
    </Stack>
  );
}

export function AcademyLibraryScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['library'], () => api.academy.library());
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="foundations" eyebrow="MARRIAGE LIBRARY" title="Read, reflect and return" body="Published lessons, short daily notes, worksheets and the source registry — gathered in one quiet place." showCover={false}>
        <Button size="sm" variant="secondary" label="Search courses & lessons" icon="search-outline" onPress={() => router.push('/learn/search')} />
      </AcademyHero>
      <EditorialSection title="Lessons" subtitle="Published reading lessons across all courses.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, paddingVertical: 4 }]}>
          {q.data.lessons.slice(0, 40).map((l) => (
            <ListRow key={l.id} icon={l.completedAt ? 'checkmark-circle' : 'document-text-outline'} title={l.title} subtitle={`${l.minutes} min · ${l.objective}`} onPress={() => router.push({ pathname: '/learn/lesson', params: { id: l.id } })} />
          ))}
        </View>
      </EditorialSection>
      <EditorialSection title="Daily lessons" subtitle="A year of small, practical ideas.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, paddingVertical: 4 }]}>
          {q.data.dailyLessons.slice(0, 12).map((d) => <ListRow key={d.key} icon="sunny-outline" title={d.title} subtitle={`${d.category.replaceAll('-', ' ')} · ${d.minutes} min`} onPress={() => router.push('/learn/daily')} />)}
        </View>
      </EditorialSection>
      <EditorialSection title="Worksheets" subtitle="Practical exercises for couples.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, paddingVertical: 4 }]}>
          {q.data.worksheets.map((w) => <ListRow key={w.key} icon="document-text-outline" title={w.title} subtitle={w.summary} onPress={() => router.push('/learn/worksheets')} />)}
        </View>
      </EditorialSection>
      <EditorialSection title="Sources" subtitle="Every religious reference links here. Paraphrases are labelled pending scholarly review.">
        <View style={[courseStyles.panel, { backgroundColor: a.paper.paperMuted, borderColor: a.paper.border, gap: 7 }]}>
          {q.data.sources.map((src) => (
            <Row key={src.id} gap={8} align="flex-start">
              <Icon name="library-outline" size={14} color={a.paper.textMuted} />
              <Text variant="caption" style={{ color: a.paper.textMuted, flex: 1 }}>{src.title} — {src.reference} ({src.review_status.replaceAll('_', ' ')})</Text>
            </Row>
          ))}
        </View>
      </EditorialSection>
    </Stack>
  );
}

export function AcademySearchScreen() {
  const a = useAcademyTheme();
  const [text, setText] = useState('');
  const [submitted, setSubmitted] = useState('');
  const q = useAcademyQuery(['search', submitted], () => api.academy.search(submitted), submitted.length > 1);
  const noResults = Boolean(q.data && !q.data.courses.length && !q.data.lessons.length && !q.data.paths.length);
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="foundations" eyebrow="SEARCH THE ACADEMY" title="Find a lesson or path" body="Search published courses, lessons and learning paths. Your journal and private reflections are never searched." showCover={false} />
      <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <TextField label="Search courses, lessons and paths" value={text} onChangeText={setText} placeholder="communication, budgeting, mercy…" />
        <Row gap={8}>
          <Button label="Search" icon="search-outline" onPress={() => setSubmitted(text.trim())} />
          {submitted ? <Button variant="outline" label="Clear" icon="close-outline" onPress={() => { setText(''); setSubmitted(''); }} /> : null}
        </Row>
      </View>
      {q.isFetching ? <Loading layout="cards" /> : null}
      {q.data ? (
        <Stack gap={20}>
          {!noResults ? (
            <>
              {q.data.courses.length ? <EditorialSection title="Courses"><Stack gap={10}>{q.data.courses.map((c) => <CourseCard key={c.id} course={c} onPress={() => router.push({ pathname: '/learn/course', params: { key: c.id } })} />)}</Stack></EditorialSection> : null}
              {q.data.lessons.length ? <EditorialSection title="Lessons"><View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, paddingVertical: 4 }]}>{q.data.lessons.map((l) => <ListRow key={l.id} icon="document-text-outline" title={l.title} subtitle={l.objective} onPress={() => router.push({ pathname: '/learn/lesson', params: { id: l.id } })} />)}</View></EditorialSection> : null}
              {q.data.paths.length ? <EditorialSection title="Paths">{q.data.paths.map((p) => <PathCard key={p.key} path={p} onPress={() => router.push({ pathname: '/learn/path', params: { key: p.key } })} />)}</EditorialSection> : null}
            </>
          ) : <EmptyState art="empty" title="No published matches" body="Try a broader word, or browse the Marriage Library." />}
        </Stack>
      ) : null}
      <EditorialNotice>Search covers published Academy content only — never your journal or private reflections.</EditorialNotice>
    </Stack>
  );
}

// ---- Journal ---------------------------------------------------------------------------------------------------------
export function AcademyJournalScreen() {
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useAcademyQuery(['journal'], () => api.academy.journal());
  const shared = useAcademyQuery(['journal-shared'], () => api.academy.sharedJournal());
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const create = useAction(async () => api.academy.createJournal({ title: title.trim() || undefined, body: body.trim() }), { invalidate: [['academy']], onDone: () => { setTitle(''); setBody(''); toast({ message: 'Saved privately.', tone: 'success' }); } });
  const shareToggle = useAction(async (e: { id: string; visibility: string }) => api.academy.updateJournal(e.id, { visibility: e.visibility === 'shared' ? 'private' : 'shared' }), { invalidate: [['academy']] });
  const remove = useAction(async (id: string) => api.academy.deleteJournal(id), { invalidate: [['academy']], onDone: () => setConfirmDelete(null) });
  const exportJournal = useAction(async () => api.academy.exportJournal('text'), { onDone: (r) => toast({ message: `Export ready (${r.count ?? 0} entries). Your journal belongs to you.`, tone: 'success' }) });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero personal pathKey="emotional-intelligence" eyebrow="PRIVATE JOURNAL" title="Your private reflections" body="Only you can read your journal. No spouse notification, no recommendations from its content, and exports always remain yours." showCover={false} />
      <EditorialSection title="Write a new entry">
      <View style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border }]}>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>New private entry</Text>
        <TextField label="Title (optional)" value={title} onChangeText={setTitle} maxLength={160} />
        <TextField label="Reflection" value={body} onChangeText={setBody} multiline maxLength={8000} placeholder="What are you learning about yourself and your marriage?" />
        <Button label="Save privately" icon="lock-closed-outline" loading={create.isPending} disabled={!body.trim()} onPress={() => create.mutate(undefined as never)} />
        <Text variant="caption" style={{ color: a.paper.textMuted }}>Private by default. Sharing is per-entry and always your choice. Exports remain yours even if a subscription ends.</Text>
      </View>
      </EditorialSection>
      {shared.data?.items.length ? (
        <EditorialSection title="Shared with you by your spouse" subtitle="Only entries your spouse explicitly shared appear here.">
          {shared.data.items.map((e) => <View key={e.id} style={[lessonStyles.complete, { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }]}><Label tone="green">SHARED ENTRY</Label><Text weight="semibold" style={{ color: a.paper.text }}>{e.title || 'Entry'}</Text><Text variant="small" style={{ color: a.paper.text }}>{e.body}</Text></View>)}
        </EditorialSection>
      ) : null}
      <EditorialSection title="Your entries" subtitle={`${q.data.items.length} private ${q.data.items.length === 1 ? 'entry' : 'entries'}`}>
        {q.data.items.length === 0 ? <EmptyState art="empty" title="No entries yet" body="Write your first private reflection above — only you can see it." /> : q.data.items.map((e) => (
          <View key={e.id} style={[courseStyles.panel, { backgroundColor: a.paper.paper, borderColor: a.paper.border, padding: 15, gap: 8 }]}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="cardTitle" style={{ color: a.paper.text, flex: 1 }}>{e.title || 'Untitled reflection'}</Text>
              <Pill label={e.visibility === 'shared' ? 'Shared' : 'Private'} tone="surface" />
            </Row>
            <Text variant="small" style={{ color: a.paper.text, lineHeight: 22 }}>{e.body}</Text>
            <Row wrap gap={6}>
              <Button size="sm" variant="outline" label={e.visibility === 'shared' ? 'Make private' : 'Share this entry'} icon="people-outline" onPress={() => shareToggle.mutate(e)} />
              <Button size="sm" variant="outline" label="Delete" icon="trash-outline" onPress={() => setConfirmDelete(e.id)} />
            </Row>
          </View>
        ))}
      </EditorialSection>
      <Button variant="secondary" label="Export my journal" icon="download-outline" loading={exportJournal.isPending} onPress={() => exportJournal.mutate(undefined as never)} />
      <Dialog visible={Boolean(confirmDelete)} title="Delete this entry?" body="This removes the entry for you. It cannot be undone." confirmLabel="Delete" destructive onConfirm={() => confirmDelete && remove.mutate(confirmDelete)} onClose={() => setConfirmDelete(null)} />
    </Stack>
  );
}

// ---- Worksheets -------------------------------------------------------------------------------------------------------
export function AcademyWorksheetsScreen() {
  const a = useAcademyTheme();
  const toast = useToast();
  const q = useAcademyQuery(['worksheets'], () => api.academy.worksheets());
  const shared = useAcademyQuery(['worksheets-shared'], () => api.academy.sharedWorksheets());
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, Record<string, string>>>({});
  const [visibilityByKey, setVisibilityByKey] = useState<Record<string, string>>({});
  const save = useAction(async (key: string) => api.academy.saveWorksheet(key, { answers: values[key] ?? {}, visibility: visibilityByKey[key] ?? 'private' }), {
    invalidate: [['academy']],
    onDone: () => toast({ message: 'Worksheet saved.', tone: 'success' }),
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero personal pathKey="lifelong" eyebrow="COUPLES WORKSHEETS" title="Practical exercises for two" body="Worksheets start private. Sharing saves only that worksheet for your current spouse — it can be made private again at any time and nothing is converted into shared records automatically." showCover={false} />
      <Notice>Worksheets start private — expand one to fill it in, or share it explicitly when you are ready.</Notice>
      {shared.data?.items.length ? (
        <Section title="Shared with you by your spouse">
          {shared.data.items.map((item) => (
            <Card key={item.key}>
              <Label tone="green">SHARED WORKSHEET</Label>
              <Text variant="cardTitle" style={{ color: a.paper.text }}>{item.title}</Text>
              {item.fields.map((f) => (
                <Stack key={f.key} gap={2}>
                  <Text variant="caption" style={{ color: a.paper.textMuted }}>{f.label}</Text>
                  <Text variant="small" style={{ color: a.paper.text }}>{String(item.answers[f.key] ?? '—')}</Text>
                </Stack>
              ))}
            </Card>
          ))}
        </Section>
      ) : null}
      {q.data.items.map((w) => {
        const open = openKey === w.key;
        const current = values[w.key] ?? Object.fromEntries(Object.entries((w.response?.answers ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v ?? '')]));
        return (
          <Card key={w.key}>
            <Pressable onPress={() => setOpenKey(open ? null : w.key)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={`Open worksheet ${w.title}`}>
              <Stack gap={4}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Text variant="cardTitle" style={{ color: a.paper.text, flex: 1 }}>{w.title}</Text>
                  {w.response ? <Pill label={w.response.visibility === 'shared' ? 'Shared' : 'Saved privately'} tone="surface" /> : null}
                </Row>
                <Text variant="small" style={{ color: a.paper.textMuted }}>{w.summary}</Text>
              </Stack>
            </Pressable>
            {open ? (
              <Stack gap={space.sm}>
                {w.fields.map((f) => (
                  <TextField key={f.key} label={f.label} hint={f.hint || undefined} value={current[f.key] ?? ''} onChangeText={(t) => setValues((v) => ({ ...v, [w.key]: { ...(v[w.key] ?? current), [f.key]: t } }))} multiline={f.type === 'long_text'} maxLength={4000} />
                ))}
                <Toggle label="Share this worksheet with my spouse" hint="Off by default. Only your current spouse can see it while shared." value={(visibilityByKey[w.key] ?? w.response?.visibility ?? 'private') === 'shared'} onChange={(on) => setVisibilityByKey((v) => ({ ...v, [w.key]: on ? 'shared' : 'private' }))} />
                <Button size="sm" label="Save worksheet" icon="save-outline" loading={save.isPending} onPress={() => save.mutate(w.key)} />
              </Stack>
            ) : null}
          </Card>
        );
      })}
    </Stack>
  );
}

// ---- Learn Together ------------------------------------------------------------------------------------------------------
export function AcademySharedScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const a = useAcademyTheme();
  const toast = useToast();
  const dash = useAcademyQuery(['dashboard'], () => api.academy.dashboard());
  const sessionId = id ?? dash.data?.learnTogether.pendingSessionId ?? dash.data?.learnTogether.activeSessionId ?? undefined;
  const q = useAcademyQuery(['shared-session', sessionId ?? ''], () => api.academy.sharedSession(sessionId!), Boolean(sessionId));
  const lessonQ = useAcademyQuery(['lesson', q.data?.lessonId ?? ''], () => api.academy.lesson(q.data!.lessonId), Boolean(q.data?.lessonId));
  const act = useAction(async (b: Record<string, unknown>) => api.academy.sharedSessionAction(sessionId!, b), { invalidate: [['academy']] });
  const [takeaway, setTakeaway] = useState('');
  if (dash.isLoading && !sessionId) return <Loading layout="cards" />;
  if (!sessionId) {
    return (
      <Stack gap={space.md}>
        <EmptyState art="pairing" title="No shared session yet" body="Open any lesson and tap “Learn together” to invite your spouse. Private reflections and answers are never synchronized." />
        <Button variant="secondary" label="Browse courses" icon="school-outline" onPress={() => router.push('/learn/catalog')} />
      </Stack>
    );
  }
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const s = q.data;
  const block = lessonQ.data?.lesson.blocks[s.currentBlock];
  const isHost = s.isMine;
  const joinedCount = s.participants.filter((p) => p.joined).length;
  const ended = s.status === 'completed' || s.status === 'cancelled';
  return (
    <Stack gap={space.md}>
      <Card>
        <Label tone="green">LEARN TOGETHER · {s.expired ? 'EXPIRED' : s.status.toUpperCase()}</Label>
        <Text variant="headline" style={{ color: a.paper.text }}>{s.lessonTitle}</Text>
        <Text variant="small" style={{ color: a.paper.textMuted }}>Block {s.currentBlock + 1} of {s.blockCount} · revision {s.revision} · {isHost ? 'You invited your spouse' : 'Your spouse invited you'}</Text>
        <Text variant="caption" style={{ color: a.paper.textMuted }}>{joinedCount} of {s.participants.length} joined · Only the shared block position synchronizes — reflections and private answers never do.</Text>
      </Card>
      {s.expired ? (
        <Notice>This shared session expired. You can start a new one from any lesson; your personal progress is untouched.</Notice>
      ) : null}
      {block && !s.expired ? (
        <Card>
          <Label>{block.kind.replaceAll('_', ' ').toUpperCase()}</Label>
          {'title' in block && typeof block.title === 'string' ? <Text variant="cardTitle" style={{ color: a.paper.text }}>{block.title}</Text> : null}
          <Text variant="small" style={{ color: a.paper.textMuted }}>Read this block together, then advance when you are both ready.</Text>
          <Button size="sm" variant="secondary" label="Open lesson to read fully" icon="document-text-outline" onPress={() => router.push({ pathname: '/learn/lesson', params: { id: s.lessonId } })} />
        </Card>
      ) : null}
      {!s.expired && !ended ? (
        <Row wrap gap={4}>
          {s.status === 'invited' && !isHost ? <Button size="sm" label="Accept invitation" icon="checkmark-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'accept', baseRevision: s.revision })} /> : null}
          {s.status === 'invited' && !isHost ? <Button size="sm" variant="outline" label="Decline" icon="close-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'decline', baseRevision: s.revision })} /> : null}
          {s.status === 'invited' && isHost ? <Text variant="small" style={{ color: a.paper.textMuted }}>Waiting for your spouse to accept…</Text> : null}
          {s.status === 'active' ? <Button size="sm" label="Advance together" icon="arrow-forward-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'advance', baseRevision: s.revision, currentBlock: Math.min(s.currentBlock + 1, Math.max(0, s.blockCount - 1)) })} /> : null}
          {s.status === 'active' ? <Button size="sm" variant="secondary" label="Pause" loading={act.isPending} onPress={() => act.mutate({ action: 'pause', baseRevision: s.revision })} /> : null}
          {s.status === 'paused' ? <Button size="sm" label="Resume" loading={act.isPending} onPress={() => act.mutate({ action: 'resume', baseRevision: s.revision })} /> : null}
          <Button size="sm" variant="outline" label="Leave" icon="exit-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'leave', baseRevision: s.revision })} />
        </Row>
      ) : null}
      {(s.status === 'active' || s.status === 'paused') && !s.expired ? (
        <Card>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>Finish together</Text>
          <TextField label="Shared takeaway (optional, visible to both)" value={takeaway} onChangeText={setTakeaway} multiline maxLength={2000} placeholder="One sentence you both want to remember." />
          <Button label="Complete session" icon="checkmark-circle-outline" loading={act.isPending} onPress={() => act.mutate({ action: 'complete', baseRevision: s.revision, currentBlock: s.currentBlock, sharedTakeaway: takeaway.trim() || null })} />
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Only a completed session shares the takeaway you type here. Private lesson reflections remain private.</Text>
        </Card>
      ) : null}
      {s.sharedTakeaway ? <Notice>Shared takeaway: {s.sharedTakeaway}</Notice> : null}
      {s.status === 'cancelled' ? <Notice>This shared session ended. You can start again from any non-sensitive lesson.</Notice> : null}
      <Row wrap gap={4}>
        <Button variant="tertiary" label="Refresh session" icon="refresh-outline" onPress={() => { void q.refetch(); toast({ message: 'Refreshed.', tone: 'info' }); }} />
        <Button variant="tertiary" label="All courses" onPress={() => router.push('/learn/catalog')} />
      </Row>
    </Stack>
  );
}

// ---- My learning / saved / certificates ----------------------------------------------------------------------------------
export function AcademyMyLearningScreen() {
  const a = useAcademyTheme();
  const toast = useToast();
  const dash = useAcademyQuery(['dashboard'], () => api.academy.dashboard());
  const courses = useAcademyQuery(['courses'], () => api.academy.courses());
  const downloads = useAcademyQuery(['downloads'], () => api.academy.downloads());
  const register = useAction(async (lessonId: string) => api.academy.registerDownload('lesson', lessonId), {
    invalidate: [['academy']],
    onDone: () => toast({ message: 'Offline registration saved (metadata only — full lesson caching is still in development).', tone: 'info' }),
  });
  if (dash.isLoading || courses.isLoading) return <Loading layout="cards" />;
  if (dash.isError || !dash.data) return <ErrorState message={errorText(dash.error)} onRetry={() => void dash.refetch()} />;
  const enrolled = (courses.data?.items ?? []).filter((c) => c.enrolled);
  return (
    <Stack gap={20}>
      <AcademyHero personal pathKey="lifelong" eyebrow="MY LEARNING" title="Your learning, kept private" body="Progress is yours alone. Spouses never see each other’s progress, and there are no comparisons or rankings." showCover={false}>
        <StatStrip items={[
          { label: 'lessons completed', value: String(dash.data.totals.completedLessons), icon: 'book-outline' },
          { label: 'saved', value: String(dash.data.totals.savedLessons), icon: 'bookmark-outline' },
          { label: 'journal entries', value: String(dash.data.totals.journalEntries), icon: 'journal-outline' },
          { label: 'certificates', value: String(dash.data.totals.certificates), icon: 'ribbon-outline' },
        ]} />
      </AcademyHero>
      <Section title="Enrolled courses">
        {enrolled.length ? enrolled.map((c) => <ListRow key={c.id} icon="school-outline" title={c.title} subtitle={`${c.completedCount}/${c.lessonCount} lessons`} value={`${c.percent}%`} onPress={() => router.push({ pathname: '/learn/course', params: { key: c.id } })} />) : <Text variant="small" style={{ color: a.paper.textMuted }}>No enrollments yet. Browse courses to begin.</Text>}
      </Section>
      <Section title="Saved lessons">
        {dash.data.savedLessons.length ? dash.data.savedLessons.map((l) => (
          <Row key={l.id} gap={space.sm} style={{ alignItems: 'center' }}>
            <View style={{ flex: 1 }}><ListRow icon="bookmark" title={l.title} subtitle={l.objective} onPress={() => router.push({ pathname: '/learn/lesson', params: { id: l.id } })} /></View>
            <Button size="sm" variant="outline" label="Register offline" icon="cloud-download-outline" onPress={() => register.mutate(l.id)} />
          </Row>
        )) : <Text variant="small" style={{ color: a.paper.textMuted }}>Nothing saved yet — tap Save on any lesson.</Text>}
      </Section>
      <Section title="Offline registrations" subtitle="What you have marked for offline study.">
        <Notice>Offline registrations are saved per account, but full on-device caching of lessons, illustrations and future media is not yet implemented. Registered lessons still need a connection to open.</Notice>
        {downloads.data?.items.length ? downloads.data.items.map((d) => <Text key={d.id} variant="caption" style={{ color: a.paper.textMuted }}>{d.content_type} · {d.content_id} · v{d.version} · {d.status}</Text>) : <Text variant="small" style={{ color: a.paper.textMuted }}>No downloads registered yet.</Text>}
      </Section>
      <Row gap={space.sm}>
        <Button variant="secondary" label="Journal" icon="journal-outline" onPress={() => router.push('/learn/journal')} />
        <Button variant="secondary" label="Certificates" icon="ribbon-outline" onPress={() => router.push('/learn/certificates')} />
      </Row>
    </Stack>
  );
}

export function AcademyCertificatesScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['certificates'], () => api.academy.certificates());
  const [exported, setExported] = useState<{ id: string; content: string } | null>(null);
  const exporter = useAction(async (id: string) => {
    const r = await api.academy.certificateExport(id, 'text');
    return { id, content: r.content ?? '' };
  }, { onDone: (r) => setExported(r) });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="foundations" eyebrow="CERTIFICATES" title="Your learning milestones" body="Certificates are NOOR Together course completion records — not accredited qualifications, professional certifications or religious authority. Your name is never published." coverLabel="Certificates" />
      <Notice>Complete every lesson and pass a course assessment to issue a certificate. Exporting your own record is always available.</Notice>
      {q.data.items.length ? q.data.items.map((c) => (
        <Card key={c.id}>
          <Icon name="ribbon-outline" size={30} color={a.accentGold} />
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{c.courseTitle}</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{c.participantName} · {new Date(c.issuedAt).toLocaleDateString()} · {c.identifier}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>{c.notice}</Text>
          <Button size="sm" variant="outline" label="Export record (text)" icon="download-outline" loading={exporter.isPending} onPress={() => exporter.mutate(c.id)} />
        </Card>
      )) : <EmptyState art="empty" title="No certificates yet" body="Complete every lesson in a course and pass its assessment, then issue your certificate from the course page." />}
      {exported ? (
        <Card>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>Exported record</Text>
          <Text variant="small" style={{ color: a.paper.text }}>{exported.content}</Text>
        </Card>
      ) : null}
    </Stack>
  );
}

// ---- Preferences / safety ---------------------------------------------------------------------------------------------
const LIFE_STAGES = [
  { value: 'preparing', label: 'Preparing for marriage' },
  { value: 'newlywed', label: 'First year of marriage' },
  { value: 'established', label: 'Established marriage' },
  { value: 'parents', label: 'Parenting' },
  { value: 'expecting', label: 'Expecting a baby' },
  { value: 'long_distance', label: 'Long-distance marriage' },
];
const DAILY_CATEGORIES = ['communication', 'appreciation', 'financial-harmony', 'family-life', 'parenting', 'emotional-wellbeing', 'shared-routines', 'personal-development', 'islamic-marriage-knowledge'];
const FORMATS = [['lessons', 'Short lessons'], ['stories', 'Interactive stories'], ['practice', 'Skills practice'], ['labs', 'Simulations']] as const;
const SCHEDULES = [['any', 'Flexible'], ['morning', 'Mornings'], ['evening', 'Evenings'], ['weekend', 'Weekends']] as const;
const MODES = [['either', 'A mix'], ['individual', 'Mostly on my own'], ['shared', 'Mostly together']] as const;

export function AcademyPreferencesScreen() {
  const a = useAcademyTheme();
  const prefs = useAcademyQuery(['preferences'], () => api.academy.preferences());
  const paths = useAcademyQuery(['paths'], () => api.academy.paths());
  const toast = useToast();
  const [interests, setInterests] = useState<string[] | null>(null);
  const [stage, setStage] = useState('');
  const [cats, setCats] = useState<string[] | null>(null);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [schedule, setSchedule] = useState<'any' | 'morning' | 'evening' | 'weekend' | null>(null);
  const [mode, setMode] = useState<'individual' | 'shared' | 'either' | null>(null);
  const [formats, setFormats] = useState<string[] | null>(null);
  const save = useAction(async () => api.academy.updatePreferences({
    interests: interests ?? prefs.data?.interests ?? [],
    lifeStage: stage || prefs.data?.lifeStage || null,
    dailyCategories: cats ?? prefs.data?.dailyCategories ?? [],
    personalizationEnabled: enabled ?? prefs.data?.personalizationEnabled ?? true,
    preferredSchedule: schedule ?? prefs.data?.preferredSchedule ?? 'any',
    preferredMode: mode ?? prefs.data?.preferredMode ?? 'either',
    preferredFormats: formats ?? prefs.data?.preferredFormats ?? [],
  }), { invalidate: [['academy']], onDone: () => toast({ message: 'Preferences saved.', tone: 'success' }) });
  const reset = useAction(async () => api.academy.updatePreferences({ resetPersonalization: true }), {
    invalidate: [['academy']],
    onDone: () => { setInterests([]); setCats([]); setStage(''); setSchedule('any'); setMode('either'); setFormats([]); toast({ message: 'Personalization reset.', tone: 'info' }); },
  });
  const adult = useAction(async () => api.academy.adultConfirm(), { invalidate: [['academy']] });
  if (prefs.isLoading) return <Loading layout="cards" />;
  if (prefs.isError || !prefs.data) return <ErrorState message={errorText(prefs.error)} onRetry={() => void prefs.refetch()} />;
  const currentInterests = interests ?? prefs.data.interests;
  const currentCats = cats ?? prefs.data.dailyCategories;
  const currentEnabled = enabled ?? prefs.data.personalizationEnabled;
  const currentSchedule = schedule ?? prefs.data.preferredSchedule;
  const currentMode = mode ?? prefs.data.preferredMode;
  const currentFormats = formats ?? prefs.data.preferredFormats;
  const toggleIn = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  return (
    <Stack gap={20}>
      <AcademyHero personal pathKey="foundations" eyebrow="LEARNING PREFERENCES" title="Make the Academy yours" body="Choose interests, rhythm and format. Personalisation is deterministic and uses only what you select — never your journal, moods, worship or private activity." showCover={false}>
        <Row wrap gap={6}>
          <Pill label={`${currentInterests.length} interests`} tone="surface" icon="heart-outline" />
          <Pill label={`${currentCats.length} daily categories`} tone="surface" icon="sunny-outline" />
          <Pill label={currentEnabled ? 'Personalisation on' : 'Personalisation off'} tone="surface" icon="options-outline" />
        </Row>
      </AcademyHero>
      <Card>
        <Label>GUIDED SETUP</Label>
        <Text variant="small" style={{ color: a.paper.textMuted }}>Want a short guided version? It is optional and changes nothing you have already saved unless you save it.</Text>
        <Button size="sm" variant="outline" label="Open optional onboarding" icon="options-outline" onPress={() => router.push('/learn/onboarding')} />
      </Card>
      <Card>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>Your interests</Text>
        <Text variant="small" style={{ color: a.paper.textMuted }}>Recommendations use only what you choose here — never your journal, moods, worship or private activity.</Text>
        <Row wrap gap={4}>
          {(paths.data?.items ?? []).filter((p) => !p.sensitive).map((p) => (
            <Button key={p.key} size="sm" variant={currentInterests.includes(p.key) ? 'primary' : 'outline'} label={p.title} onPress={() => setInterests(toggleIn(currentInterests, p.key))} />
          ))}
        </Row>
      </Card>
      <Card>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>Learning rhythm</Text>
        <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Preferred learning format</Text>
        <Row wrap gap={4}>
          {FORMATS.map(([value, label]) => <Button key={value} size="sm" variant={currentFormats.includes(value) ? 'primary' : 'outline'} label={label} onPress={() => setFormats(toggleIn(currentFormats, value))} />)}
        </Row>
        <Select label="Where are you in married life?" value={stage || prefs.data.lifeStage || ''} onChange={setStage} options={[{ value: '', label: 'Prefer not to say' }, ...LIFE_STAGES]} />
        <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Preferred schedule</Text>
        <Row wrap gap={4}>{SCHEDULES.map(([value, label]) => <Button key={value} size="sm" variant={currentSchedule === value ? 'primary' : 'outline'} label={label} onPress={() => setSchedule(value)} />)}</Row>
        <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Learning style</Text>
        <Row wrap gap={4}>{MODES.map(([value, label]) => <Button key={value} size="sm" variant={currentMode === value ? 'primary' : 'outline'} label={label} onPress={() => setMode(value)} />)}</Row>
        <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>Daily lesson categories</Text>
        <Row wrap gap={4}>
          {DAILY_CATEGORIES.map((c) => <Button key={c} size="sm" variant={currentCats.includes(c) ? 'primary' : 'outline'} label={c.replaceAll('-', ' ')} onPress={() => setCats(toggleIn(currentCats, c))} />)}
        </Row>
        <Toggle label="Personalized recommendations" hint="Deterministic, from your choices above. Turn off any time." value={currentEnabled} onChange={setEnabled} />
        <Button label="Save preferences" icon="save-outline" loading={save.isPending} onPress={() => save.mutate(undefined as never)} />
        <Button size="sm" variant="outline" label="Reset personalization" icon="refresh-outline" loading={reset.isPending} onPress={() => reset.mutate(undefined as never)} />
      </Card>
      <Card>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>Adult education</Text>
        <Text variant="small" style={{ color: a.paper.textMuted }}>Marital intimacy education is voluntary, private and adult-only, and remains unpublished until professionally reviewed. Confirming here never shares anything with your spouse.</Text>
        {prefs.data.adultConfirmed ? <Pill label="Confirmed" tone="surface" /> : <Button size="sm" variant="secondary" label="I confirm I am an adult" icon="checkmark-outline" loading={adult.isPending} onPress={() => adult.mutate(undefined as never)} />}
      </Card>
      <Notice>We never infer marital problems, health, pregnancy, abuse, religiosity or finances from your learning.</Notice>
    </Stack>
  );
}

export function AcademySafetyScreen() {
  const a = useAcademyTheme();
  const q = useAcademyQuery(['safety-resources'], () => api.academy.safetyResources());
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={20}>
      <AcademyHero pathKey="safety" eyebrow="PRIVATE & UNTRACKED" title="Safety & support" body={q.data.notice} showCover={false} />
      <EditorialNotice pathKey="safety">Viewing this page notifies nobody and is never tracked. No course completion is required.</EditorialNotice>
      <Card>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>If you are in immediate danger</Text>
        <Text variant="small" style={{ color: a.paper.text }}>{q.data.immediateDanger}</Text>
      </Card>
      {q.data.resources.map((r) => (
        <Card key={r.kind}>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>{r.kind}</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{r.detail}</Text>
        </Card>
      ))}
      <Text variant="caption" style={{ color: a.paper.textMuted }}>{q.data.note}</Text>
    </Stack>
  );
}

export function AcademySavedScreen() {
  return <AcademyMyLearningScreen />;
}
