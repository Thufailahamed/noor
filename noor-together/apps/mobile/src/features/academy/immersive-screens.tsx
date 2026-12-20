/** Immersive Academy screens (Phase 10.1 refined in 10.2): Our Stories, Conversation
 *  Simulator, Relationship Skills Lab and Labs. Server-progress is owner-scoped; local
 *  checkpoints are saved immediately with retry feedback. Motion respects system + app
 *  reduced-motion settings. All 44pt+ interactions are tap-based (no gesture-only tasks). */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { space } from '@noor-together/design-tokens';
import {
  advanceStory, availableChoices, createStorySession, exerciseRouteFor, storyNodeOf,
  type AcademyCharacter, type CharacterExpression, type StorySession,
} from '@noor-together/academy';
import { Button, EmptyState, ErrorState, Icon, Loading, Pill, ProgressBar, Row, Section, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { AcademyCover } from './art';
import { AcademyHero, EditorialSection } from './components';
import { AnimatedCharacter, StorySceneBackground, usePrefersReducedMotion } from './animated';
import { useAcademyTheme } from './theme';

function useCard() {
  const a = useAcademyTheme();
  return useCallback(({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) => (
    <Surface onPress={onPress} label={label} style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
      <Stack gap={space.sm}>{children}</Stack>
    </Surface>
  ), [a.paper]);
}

function useNotice() {
  const a = useAcademyTheme();
  return useCallback(({ children }: { children: ReactNode }) => (
    <Surface tone="surfaceMuted" style={{ backgroundColor: a.paper.paperMuted, borderColor: a.paper.border }}>
      <Text variant="small" style={{ color: a.paper.textMuted }}>{children}</Text>
    </Surface>
  ), [a.paper]);
}

// ---- Stories / simulations lists ---------------------------------------------------------------------------------------
function StoryList({ kind }: { kind: 'stories' | 'simulations' }) {
  const a = useAcademyTheme();
  const Card = useCard();
  const Notice = useNotice();
  const q = useQuery({ queryKey: ['academy', kind], queryFn: () => api.academy.stories(kind) });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const items = [...q.data.items].sort((x, y) => Number(y.playable) - Number(x.playable));
  return (
    <Stack gap={20}>
      <AcademyHero pathKey={kind === 'stories' ? 'newlywed' : 'communication'} eyebrow={kind === 'stories' ? 'OUR STORIES' : 'CONVERSATION SIMULATOR'} title={kind === 'stories' ? 'Stories that open a conversation' : 'Practise a kinder reply'} body={q.data.notice} showCover={false} />
      <EditorialSection title={kind === 'stories' ? `${items.length} stories & previews` : `${items.length} practice conversations`} subtitle="Tap a playable story to continue; private progress is saved step by step.">
      {items.map((s) => {
        const open = s.playable
          ? () => router.push({ pathname: kind === 'stories' ? '/learn/story' : '/learn/simulation', params: { key: s.key } })
          : undefined;
        return (
          <Card key={s.key} onPress={open} label={s.playable ? `Open ${s.title}` : `${s.title}, in development`}>
            <AcademyCover coverKey={s.coverKey} pathKey={kind === 'stories' ? 'story' : 'communication'} label={s.title} height={140} />
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" style={{ color: s.playable ? a.accentGreen : a.paper.textMuted }}>
                {s.playable ? (s.started ? 'IN PROGRESS · RESUME' : 'PLAYABLE NOW') : 'IN DEVELOPMENT'}
              </Text>
              <Pill label={`${s.durationMinutes} min · ${s.chapters.length} chapter${s.chapters.length === 1 ? '' : 's'}`} tone="surface" />
            </Row>
            <Text variant="headline">{s.title}</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>{s.synopsis}</Text>
            <Text variant="caption" style={{ color: a.paper.textMuted }}>{s.characterKeys.join(' · ')}{s.started ? ' · Checkpoint saved privately' : ''}</Text>
          </Card>
        );
      })}
      </EditorialSection>
    </Stack>
  );
}

export function StoriesScreen() { return <StoryList kind="stories" />; }
export function SimulationsScreen() { return <StoryList kind="simulations" />; }

// ---- Story player -------------------------------------------------------------------------------------------------------
export function StoryPlayerScreen({ kind = 'story' }: { kind?: 'story' | 'simulation' }) {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const toast = useToast();
  const a = useAcademyTheme();
  const systemReduced = usePrefersReducedMotion();
  const reducedMotion = systemReduced || a.reduceMotion;
  const Card = useCard();
  const Notice = useNotice();
  const q = useQuery({
    queryKey: ['academy', kind, 'detail', key ?? ''],
    queryFn: () => (kind === 'simulation' ? api.academy.simulation(key!) : api.academy.story(key!)),
    enabled: Boolean(key),
  });
  const [session, setSession] = useState<StorySession | null>(null);
  const [feedback, setFeedback] = useState<{ explanation: string; perspective: string; decisionKind: string } | null>(null);
  const [transcript, setTranscript] = useState(false);
  const [autoPlay, setAutoPlay] = useState(false);
  const [paused, setPaused] = useState(false);
  const [textScale, setTextScale] = useState(0);
  const [reflection, setReflection] = useState('');
  const [saveProblem, setSaveProblem] = useState(false);
  const [savedNode, setSavedNode] = useState<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<StorySession | null>(null);
  const retryCount = useRef(0);

  const story = q.data?.story;

  const saveCheckpoint = useCallback((s: StorySession) => {
    if (!s) return;
    latest.current = s;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      const payload = {
        nodeId: s.nodeId, variables: s.variables, history: s.history,
        completedChapters: s.completedChapters, takenChoices: s.takenChoices, finished: s.finished,
      };
      void api.academy.saveStoryProgress(s.storyKey, payload).then(() => {
        retryCount.current = 0;
        setSaveProblem(false);
        setSavedNode(s.nodeId);
      }).catch(() => {
        setSaveProblem(true);
        retryCount.current += 1;
        if (retryCount.current <= 3) {
          retryTimer.current = setTimeout(() => { if (latest.current) saveCheckpoint(latest.current); }, 1500 * retryCount.current);
        }
      });
    }, 180);
  }, []);

  useEffect(() => () => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    if (retryTimer.current) clearTimeout(retryTimer.current);
  }, []);

  useEffect(() => {
    if (story && !session) {
      const restored = story.progress;
      const initial = restored ?? createStorySession(story as never);
      setSession(initial);
      latest.current = initial;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story]);

  const step = useCallback((choiceId?: string) => {
    if (!story || !session) return;
    try {
      const r = advanceStory(story as never, session, choiceId);
      setSession(r.session);
      setSavedNode(null);
      if (r.explanation) setFeedback(r.explanation);
      else setFeedback(null);
      saveCheckpoint(r.session);
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : 'Could not continue the story.', tone: 'error' });
    }
  }, [story, session, saveCheckpoint, toast]);

  const node = story && session ? storyNodeOf(story as never, session.nodeId) : undefined;
  const choices = useMemo(() => (story && session ? availableChoices(story as never, session) : []), [story, session]);
  const isDecision = Boolean(node && (node.kind === 'decision' || (choices.length > 0 && node.kind !== 'story_end')));
  const envQ = useQuery({ queryKey: ['academy', 'environments'], queryFn: () => api.academy.environments() });
  const environment = envQ.data?.items.find((e) => e.key === node?.environmentKey) ?? envQ.data?.items.find((e) => e.key === story?.environmentKey);

  useEffect(() => {
    if (!autoPlay || paused || isDecision || !node || node.kind === 'story_end' || node.kind === 'reflection') return;
    const t = setTimeout(() => step(), 4200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPlay, paused, session?.nodeId, isDecision]);

  const journal = useAction(async (body: string) => api.academy.createJournal({ title: `Story reflection — ${story?.title ?? ''}`, body }), {
    onDone: () => { setReflection(''); toast({ message: 'Reflection saved privately to your journal.', tone: 'success' }); },
  });

  if (q.isLoading || (story && !session)) return <Loading layout="cards" />;
  if (q.isError || !story || !session || !node) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;

  const expr = (node.expression as CharacterExpression | undefined) ?? 'neutral';
  const speakerChar = story.characters.find((c) => c.key === node.characterKey)
    ?? story.characters.find((c) => c.name.toLowerCase() === (node.speaker ?? '').toLowerCase());
  const otherChar = story.characters.find((c) => c.key !== speakerChar?.key);
  const fontSize = [16, 18, 21][textScale]!;
  const chapterIndex = Math.max(0, story.chapters.findIndex((c) => c.id === node.chapterId));
  const exerciseRoute = exerciseRouteFor(node.exerciseRef);
  const completedCount = session.completedChapters.length;
  const totalChapters = story.chapters.length;

  return (
    <Stack gap={space.md}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <Text variant="label" style={{ color: a.accentGold }}>{story.title.toUpperCase()}</Text>
        <Pill label={`Chapter ${chapterIndex + 1} of ${totalChapters}`} tone="surface" />
      </Row>

      <StorySceneBackground environment={environment} camera={(node.camera as never) ?? 'center'} reducedMotion={reducedMotion}>
        <Row style={{ justifyContent: 'space-between', paddingHorizontal: 18, marginTop: -132 }}>
          <AnimatedCharacter character={otherChar as AcademyCharacter | undefined} expression="neutral" pose="sitting" listening={node.kind === 'dialogue' && speakerChar?.key !== otherChar?.key} dimmed={Boolean(speakerChar && otherChar && speakerChar.key !== otherChar.key)} reducedMotion={reducedMotion} size={144} />
          <AnimatedCharacter character={(speakerChar ?? otherChar) as AcademyCharacter | undefined} expression={expr} pose="sitting" speaking={node.kind === 'dialogue'} reducedMotion={reducedMotion} size={166} />
        </Row>
      </StorySceneBackground>

      <ProgressBar value={totalChapters ? (completedCount + (node.kind === 'chapter_end' ? 1 : 0)) / totalChapters : 0} label={`${completedCount}/${totalChapters} chapters completed`} color={a.accentGreen} />

      <Card>
        {node.speaker ? <Text variant="label" style={{ color: a.accentGreen }}>{node.speaker.toUpperCase()}</Text> : null}
        {node.text ? <Text style={{ fontSize, lineHeight: fontSize * 1.55, color: a.paper.text }}>{node.text}</Text> : null}
        {node.kind === 'exercise' && exerciseRoute ? (
          <Button size="sm" variant="secondary" label={exerciseRoute === '/learn/labs' ? 'Open the Labs' : 'Open the related Skills Lab practice'} icon="school-outline"
            onPress={() => (exerciseRoute === '/learn/labs' ? router.push('/learn/labs') : router.push({ pathname: '/learn/skill', params: { key: node.exerciseRef ?? '' } }))} />
        ) : null}
        {feedback ? (
          <Surface tone="primarySoft" style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
            <Stack gap={4}>
              <Text variant="small" weight="bold" style={{ color: a.paper.emerald }}>{feedback.perspective} · {feedback.decisionKind.replaceAll('_', ' ')}</Text>
              <Text variant="small" style={{ color: a.paper.text }}>{feedback.explanation}</Text>
            </Stack>
          </Surface>
        ) : null}
      </Card>

      {isDecision ? (
        <Stack gap={space.sm}>
          {choices.map((c, i) => (
            <Button key={c.id} variant="outline" label={`${i + 1}. ${c.label}`} icon="git-branch-outline" onPress={() => step(c.id)} />
          ))}
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Perspectives, not scores — replay to explore other branches freely.</Text>
        </Stack>
      ) : null}

      {node.kind === 'reflection' ? (
        <Card>
          <Text variant="cardTitle">Reflect privately (optional)</Text>
          <TextField label="Only you will see this" value={reflection} onChangeText={setReflection} multiline maxLength={4000} placeholder="What did this moment bring up for you?" />
          <Row gap={space.sm}>
            <Button size="sm" label="Save to journal" icon="journal-outline" disabled={!reflection.trim()} loading={journal.isPending} onPress={() => journal.mutate(reflection)} />
            <Button size="sm" variant="secondary" label="Continue" trailingIcon="arrow-forward-outline" onPress={() => step()} />
          </Row>
        </Card>
      ) : null}

      {node.kind === 'story_end' ? (
        <Card>
          <Text variant="headline">Story complete</Text>
          <Text variant="small" style={{ color: a.paper.textMuted }}>{story.objectives.join(' · ')}</Text>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Chapters completed: {completedCount}/{totalChapters} · Choices taken: {session.takenChoices.length}. Replay anytime — branches you did not take stay available.</Text>
          <Row wrap gap={space.sm}>
            <Button size="sm" variant="secondary" label="Replay from the start" icon="refresh-outline" onPress={() => {
              const fresh = createStorySession(story as never);
              setSession(fresh); setFeedback(null); saveCheckpoint(fresh);
            }} />
            <Button size="sm" variant="outline" label={kind === 'simulation' ? 'More practice' : 'More stories'} icon="library-outline" onPress={() => router.push(kind === 'simulation' ? '/learn/simulations' : '/learn/stories')} />
          </Row>
        </Card>
      ) : null}

      {!isDecision && node.kind !== 'reflection' && node.kind !== 'story_end' ? (
        <Row gap={space.sm}>
          <Button label={paused && autoPlay ? 'Resume' : 'Continue'} trailingIcon="arrow-forward-outline" onPress={() => { setPaused(false); step(); }} />
          <Button size="sm" variant="outline" label={autoPlay && !paused ? 'Pause auto' : 'Auto-play'} icon={autoPlay && !paused ? 'pause-outline' : 'play-outline'} onPress={() => { if (autoPlay && !paused) setPaused(true); else { setAutoPlay(true); setPaused(false); } }} />
        </Row>
      ) : null}

      {saveProblem ? (
        <Notice>Checkpoint could not save yet — it will retry automatically. Your place on this screen is safe.{savedNode ? ` Saved at ${savedNode}.` : ''}</Notice>
      ) : null}

      <Card>
        <Row wrap gap={4}>
          <Button size="sm" variant="outline" label={`Text size ${['S', 'M', 'L'][textScale]}`} icon="text-outline" onPress={() => setTextScale((textScale + 1) % 3)} />
          <Button size="sm" variant="outline" label={transcript ? 'Hide transcript' : 'Transcript'} icon="reader-outline" onPress={() => setTranscript((v) => !v)} />
          <Button size="sm" variant="outline" label="All stories" icon="library-outline" onPress={() => router.push(kind === 'simulation' ? '/learn/simulations' : '/learn/stories')} />
        </Row>
        <Text variant="caption" style={{ color: a.paper.textMuted }}>{reducedMotion ? 'Reduced motion is on — characters hold still and the camera does not move.' : 'Motion: breathing, blinking, speaking and gentle camera framing. Advance at your pace.'}</Text>
        {transcript ? (
          <Stack gap={4}>
            {story.nodes.filter((n) => n.text).map((n) => (
              <Text key={n.id} variant="caption" style={{ color: n.id === node.id ? a.paper.text : a.paper.textMuted }} weight={n.id === node.id ? 'bold' : undefined}>
                {n.speaker ? `${n.speaker}: ` : ''}{n.text}
              </Text>
            ))}
          </Stack>
        ) : null}
      </Card>
      <Notice>{story.notice}</Notice>
    </Stack>
  );
}

export function SimulationPlayerScreen() {
  return <StoryPlayerScreen kind="simulation" />;
}

// ---- Skills Lab ----------------------------------------------------------------------------------------------------------
export function SkillsScreen() {
  const a = useAcademyTheme();
  const Notice = useNotice();
  const q = useQuery({ queryKey: ['academy', 'skills'], queryFn: () => api.academy.skills() });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  return (
    <Stack gap={space.md}>
      <Notice>{q.data.notice} Fictional examples only — drafts are never sent to your spouse automatically.</Notice>
      <Section title="Fifteen communication skills">
        {q.data.items.map((s) => (
          <Surface key={s.key} onPress={() => router.push({ pathname: '/learn/skill', params: { key: s.key } })} label={`Open skill ${s.title}`} style={{ backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
            <Row gap={space.sm} style={{ alignItems: 'center' }}>
              <Icon name={s.attempted ? 'checkmark-circle' : 'school-outline'} size={22} color={s.attempted ? a.accentGreen : a.accentGold} />
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold" style={{ color: a.paper.text }}>{s.title}{s.attempted ? ' · practised' : ''}</Text>
                <Text variant="small" style={{ color: a.paper.textMuted }} numberOfLines={2}>{s.explanation}</Text>
              </Stack>
              <Icon name="chevron-forward-outline" size={18} color={a.paper.textMuted} />
            </Row>
          </Surface>
        ))}
      </Section>
    </Stack>
  );
}

export function SkillScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const a = useAcademyTheme();
  const Card = useCard();
  const q = useQuery({ queryKey: ['academy', 'skill', key ?? ''], queryFn: () => api.academy.skill(key!), enabled: Boolean(key) });
  const [single, setSingle] = useState<string | null>(null);
  const [multi, setMulti] = useState<string[]>([]);
  const [order, setOrder] = useState<string[]>([]);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [result, setResult] = useState<{ correct: boolean | null; explanation: string } | null>(null);
  const attempt = useAction(async (answer: Record<string, unknown>) => api.academy.skillAttempt(key!, answer), { onDone: (r) => setResult(r) });

  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const skill = q.data.skill;
  const kind = skill.exerciseKind;

  const canSubmit = result !== null ? true : kind === 'arrange_conversation'
    ? Boolean(skill.steps && order.length === skill.steps.length)
    : kind === 'recognize_assumptions'
      ? multi.length > 0
      : kind === 'appreciation_builder'
        ? Boolean(skill.fields?.every((f) => (fields[f.key] ?? '').trim().length > 1))
        : Boolean(single);

  const submit = () => {
    if (!canSubmit) return;
    if (kind === 'arrange_conversation') return attempt.mutate({ kind: 'ordering', order });
    if (kind === 'recognize_assumptions') return attempt.mutate({ kind: 'multi', optionIds: multi });
    if (kind === 'appreciation_builder') return attempt.mutate({ kind: 'builder', fields });
    return attempt.mutate({ kind: 'single', optionId: single ?? '' });
  };
  const reset = () => { setSingle(null); setMulti([]); setOrder([]); setFields({}); setResult(null); };

  return (
    <Stack gap={space.md}>
      <Card>
        <Text variant="label" style={{ color: a.accentGold }}>SKILLS LAB</Text>
        <Text variant="headline" style={{ color: a.paper.text }}>{skill.title}</Text>
        <Text variant="small" style={{ color: a.paper.textMuted }}>{skill.explanation}</Text>
        <Surface tone="surfaceMuted" style={{ backgroundColor: a.paper.paperMuted }}>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Example: {skill.example}</Text>
        </Surface>
      </Card>
      <Card>
        <Text variant="cardTitle" style={{ color: a.paper.text }}>{skill.prompt}</Text>
        {skill.stimulus?.map((line, i) => <Text key={`${i}-${line}`} variant="small" style={{ color: a.paper.textMuted }}>{line}</Text>)}
        {kind === 'arrange_conversation' && skill.steps ? (
          <Stack gap={space.sm}>
            <Text variant="caption" style={{ color: a.paper.textMuted }}>Tap the steps in a constructive order ({order.length}/{skill.steps.length} placed). Tap a placed step to remove it.</Text>
            {skill.steps.map((s) => {
              const selected = order.includes(s);
              return (
                <Pressable key={s} accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={`${selected ? `Remove step ${order.indexOf(s) + 1}` : 'Place step'}: ${s}`} onPress={() => { setResult(null); setOrder((o) => (o.includes(s) ? o.filter((x) => x !== s) : [...o, s])); }}>
                  <Surface tone={selected ? 'primarySoft' : 'surface'} style={selected ? { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder } : { backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
                    <Text variant="small" style={{ color: a.paper.text }}>{selected ? `${order.indexOf(s) + 1}. ` : ''}{s}</Text>
                  </Surface>
                </Pressable>
              );
            })}
          </Stack>
        ) : null}
        {kind === 'appreciation_builder' && skill.fields ? (
          <Stack gap={space.sm}>
            {skill.fields.map((f) => (
              <TextField key={f.key} label={f.label} value={fields[f.key] ?? ''} onChangeText={(t) => { setResult(null); setFields((prev) => ({ ...prev, [f.key]: t })); }} placeholder={f.placeholder} multiline maxLength={1000} />
            ))}
            <Text variant="caption" style={{ color: a.paper.textMuted }}>Your draft stays on this screen — it is never sent to your spouse automatically.</Text>
          </Stack>
        ) : null}
        {skill.options && kind !== 'arrange_conversation' && kind !== 'appreciation_builder' ? (
          <Stack gap={space.sm}>
            {skill.options.map((o) => {
              const selected = kind === 'recognize_assumptions' ? multi.includes(o.id) : single === o.id;
              const select = () => {
                setResult(null);
                if (kind === 'recognize_assumptions') setMulti((m) => (m.includes(o.id) ? m.filter((x) => x !== o.id) : [...m, o.id]));
                else setSingle(o.id);
              };
              return (
                <Pressable key={o.id} accessibilityRole={kind === 'recognize_assumptions' ? 'checkbox' : 'radio'} accessibilityState={{ selected, checked: selected }} accessibilityLabel={o.text} onPress={select}>
                  <Surface tone={selected ? 'primarySoft' : 'surface'} style={selected ? { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder } : { backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
                    <Text variant="small" style={{ color: a.paper.text }}>{o.text}</Text>
                  </Surface>
                </Pressable>
              );
            })}
          </Stack>
        ) : null}
        <Button label={result ? 'Try again' : 'Check my answer'} icon={result ? 'refresh-outline' : 'checkmark-circle-outline'} disabled={!canSubmit} loading={attempt.isPending} onPress={result ? reset : submit} />
        {result ? (
          <Surface tone={result.correct ? 'primarySoft' : 'surfaceMuted'} style={{ backgroundColor: result.correct ? a.paper.selected : a.paper.paperMuted }}>
            <Stack gap={4}>
              <Text variant="small" weight="bold" accessibilityLiveRegion="polite" style={{ color: a.paper.text }}>{result.correct === null ? 'Explored' : result.correct ? 'Constructive choice' : 'Worth another look'}</Text>
              <Text variant="small" style={{ color: a.paper.text }}>{result.explanation}</Text>
            </Stack>
          </Surface>
        ) : null}
      </Card>
      <Card>
        <Text variant="label" style={{ color: a.accentGreen }}>REAL-LIFE PRACTICE (OPTIONAL)</Text>
        <Text variant="small" style={{ color: a.paper.text }}>{skill.activity}</Text>
      </Card>
    </Stack>
  );
}

// ---- Labs ---------------------------------------------------------------------------------------------------------------
export function LabsScreen() {
  const a = useAcademyTheme();
  const Card = useCard();
  const Notice = useNotice();
  const toast = useToast();
  const meta = useQuery({ queryKey: ['academy', 'life-sim-meta'], queryFn: () => api.academy.lifeSimMeta() });
  const families = useQuery({ queryKey: ['academy', 'family-decisions'], queryFn: () => api.academy.familyDecisions() });
  const [choices, setChoices] = useState<number[]>([0, 0, 0, 0]);
  const [simWeeks, setSimWeeks] = useState<{ week: number; savingsMinor: number; togetherHours: number; soloHours: number; taskBacklog: number; note: string }[] | null>(null);
  const [familyChoice, setFamilyChoice] = useState<Record<string, string>>({});
  const [familyResult, setFamilyResult] = useState<Record<string, unknown> | null>(null);
  const [income, setIncome] = useState('4000');
  const [housing, setHousing] = useState('1200');
  const [food, setFood] = useState('900');
  const [savingAlloc, setSavingAlloc] = useState('600');
  const [essentials, setEssentials] = useState('2600');
  const [current, setCurrent] = useState('800');
  const [monthly, setMonthly] = useState('250');
  const [price, setPrice] = useState('1500');
  const [financeOut, setFinanceOut] = useState<string | null>(null);

  const runSim = useAction(async () => api.academy.lifeSimRun(choices), { onDone: (r) => setSimWeeks(r.weeks) });
  const evaluate = useAction(async (key: string) => api.academy.evaluateFamilyDecision(key, familyChoice[key] ?? ''), { onDone: (r) => setFamilyResult(r as unknown as Record<string, unknown>) });
  const calc = useAction(async (b: Record<string, unknown>) => api.academy.financeCalc(b), {
    onDone: (r) => setFinanceOut(`${r.kind.replaceAll('_', ' ')}: ${JSON.stringify(r.result)}`),
  });
  const minor = (v: string) => Math.max(0, Math.round((Number(v.replace(/,/g, '')) || 0) * 100));

  if (meta.isLoading || families.isLoading) return <Loading layout="cards" />;
  if (meta.isError || families.isError) return <ErrorState message="The labs could not load. Check your connection and retry." onRetry={() => { void meta.refetch(); void families.refetch(); }} />;

  return (
    <Stack gap={space.lg}>
      <Notice>All labs use fictional households and labelled assumptions. Outcomes are resources and trade-offs — never scores for any real marriage. Nothing here reads your real finances unless you explicitly open Our Life tools.</Notice>

      <Section title="Marriage Life Simulator" subtitle="Four fictional weeks. Choose each week, then run the deterministic simulation.">
        <Card>
          {meta.data!.weeks.map((w, wi) => (
            <Stack key={w.key} gap={4}>
              <Text variant="small" weight="semibold" style={{ color: a.paper.text }}>{w.title}</Text>
              <Row wrap gap={4}>
                {w.options.map((o, oi) => (
                  <Button key={oi} size="sm" variant={choices[wi] === oi ? 'primary' : 'outline'} label={o.label} onPress={() => setChoices((c) => c.map((x, i) => (i === wi ? oi : x)))} />
                ))}
              </Row>
            </Stack>
          ))}
          <Button label="Run simulation" icon="play-outline" loading={runSim.isPending} onPress={() => runSim.mutate(undefined as never)} />
          {simWeeks ? (
            <Stack gap={4}>
              {simWeeks.map((w) => (
                <Text key={w.week} variant="small" style={{ color: a.paper.text }}>Week {w.week}: saved {w.savingsMinor / 100} · together {w.togetherHours}h · solo {w.soloHours}h · backlog {w.taskBacklog}</Text>
              ))}
              <Text variant="caption" style={{ color: a.paper.textMuted }}>Trade-offs, not verdicts: more saving can mean fewer shared hours; rest can mean a bigger backlog for a week.</Text>
            </Stack>
          ) : null}
        </Card>
      </Section>

      <Section title="Financial Harmony Lab" subtitle="Exact integer arithmetic on figures you enter. Education only — not advice.">
        <Card>
          <Text variant="cardTitle" style={{ color: a.paper.text }}>Monthly budget allocation</Text>
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Income" value={income} onChangeText={setIncome} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><TextField label="Housing" value={housing} onChangeText={setHousing} keyboardType="decimal-pad" /></View>
          </Row>
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><TextField label="Food" value={food} onChangeText={setFood} keyboardType="decimal-pad" /></View>
            <View style={{ flex: 1 }}><TextField label="Saving" value={savingAlloc} onChangeText={setSavingAlloc} keyboardType="decimal-pad" /></View>
          </Row>
          <Button size="sm" variant="secondary" label="Check allocation" icon="calculator-outline" loading={calc.isPending} onPress={() => calc.mutate({ kind: 'budget', incomeMinor: minor(income), allocations: { housing: minor(housing), food: minor(food), saving: minor(savingAlloc) } })} />
          <Row wrap gap={4}>
            <Button size="sm" variant="outline" label="Emergency fund plan" onPress={() => calc.mutate({ kind: 'emergency', monthlyEssentialsMinor: minor(essentials), currentMinor: minor(current), monthlyMinor: minor(monthly) })} />
            <Button size="sm" variant="outline" label="Purchase savings plan" onPress={() => calc.mutate({ kind: 'purchase', priceMinor: minor(price), currentMinor: minor(current), monthlyMinor: minor(monthly) })} />
            <Button size="sm" variant="outline" label="Housing ratio" onPress={() => calc.mutate({ kind: 'housing', incomeMinor: minor(income), housingMinor: minor(housing) })} />
            <Button size="sm" variant="outline" label="Debt payoff (fictional)" onPress={() => calc.mutate({ kind: 'debt', extraMonthlyMinor: minor(monthly), strategy: 'avalanche', debts: [{ id: 'card', balanceMinor: 500_00, aprPercent: 24, minPaymentMinor: 50_00 }, { id: 'loan', balanceMinor: 300_00, aprPercent: 6, minPaymentMinor: 50_00 }] })} />
          </Row>
          <Text variant="caption" style={{ color: a.paper.textMuted }}>Fictional assumptions — essentials {essentials}/month, current savings {current}, monthly saving {monthly}, target purchase {price}. General education only.</Text>
          {financeOut ? <Text variant="small" style={{ color: a.paper.text }} accessibilityLiveRegion="polite">{financeOut}</Text> : null}
          <Button size="sm" variant="tertiary" label="About Our Life budget tools" icon="arrow-forward-outline" onPress={() => toast({ message: 'Opening Our Life finances is a separate, explicit step from its own tab.', tone: 'info' })} />
        </Card>
      </Section>

      <Section title="Family Decision Lab" subtitle="Fictional decisions with several reasonable answers.">
        {families.data!.items.map((d) => (
          <Card key={d.key}>
            <Text variant="cardTitle" style={{ color: a.paper.text }}>{d.title}</Text>
            <Text variant="small" style={{ color: a.paper.textMuted }}>{d.context}</Text>
            {d.options.map((o) => {
              const selected = familyChoice[d.key] === o.id;
              return (
                <Pressable key={o.id} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={`${o.label}, ${o.moneyMinor / 100} units, ${o.timeHours} hours`} onPress={() => setFamilyChoice((c) => ({ ...c, [d.key]: o.id }))}>
                  <Surface tone={selected ? 'primarySoft' : 'surface'} style={selected ? { backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder } : { backgroundColor: a.paper.paper, borderColor: a.paper.border }}>
                    <Text variant="small" style={{ color: a.paper.text }}>{o.label} — {o.moneyMinor / 100} units · {o.timeHours}h</Text>
                  </Surface>
                </Pressable>
              );
            })}
            <Button size="sm" variant="secondary" label="See trade-offs" icon="git-branch-outline" loading={evaluate.isPending} disabled={!familyChoice[d.key]} onPress={() => evaluate.mutate(d.key)} />
          </Card>
        ))}
        {familyResult ? (
          <Surface tone="primarySoft" style={{ backgroundColor: a.paper.selected, borderColor: a.paper.selectedBorder }}>
            <Stack gap={4}>
              <Text variant="small" weight="bold" style={{ color: a.paper.text }} accessibilityLiveRegion="polite">Chosen: {String((familyResult.chosen as { label?: string })?.label ?? '')}</Text>
              <Text variant="small" style={{ color: a.paper.text }}>Benefits: {(((familyResult.chosen as { benefits?: string[] })?.benefits) ?? []).join('; ')}</Text>
              <Text variant="small" style={{ color: a.paper.text }}>Trade-offs: {(((familyResult.chosen as { tradeoffs?: string[] })?.tradeoffs) ?? []).join('; ')}</Text>
              <Text variant="caption" style={{ color: a.paper.textMuted }}>{String(familyResult.note ?? '')}</Text>
            </Stack>
          </Surface>
        ) : null}
      </Section>
      <EmptyState art="learn" title="Fictional practice" body="These labs never read your real finances or predict your marriage. Use them to rehearse ideas, then decide together." />
    </Stack>
  );
}
