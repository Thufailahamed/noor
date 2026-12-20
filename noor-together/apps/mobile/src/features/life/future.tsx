/** Our Dreams, shared life goals, future life roadmap and the expanded Date Planner. */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Icon, Pill, ProgressBar, Row, Screen, Segmented, Select, Stack, Surface, Text, TextField, useTheme, useToast, OurLifeArt } from '@noor-together/ui';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, moneyInputMinor, shortDay, todayIso, useLifeColors } from './shared';

const HORIZONS = ['next_month', 'three_months', 'next_year', 'three_years', 'five_years', 'ten_years', 'custom'] as const;
const HORIZON_LABELS: Record<string, string> = { next_month: 'Next month', three_months: 'Next 3 months', next_year: 'Next year', three_years: '3 years', five_years: '5 years', ten_years: '10 years', custom: 'Custom period' };
const GOAL_HORIZONS: Array<{ value: 'short_term' | 'medium_term' | 'long_term'; label: string }> = [{ value: 'short_term', label: 'Short term' }, { value: 'medium_term', label: 'Medium term' }, { value: 'long_term', label: 'Long term' }];

export function LifeGoalsScreen() {
  const toast = useToast();
  const c = useLifeColors('dream');
  const [scopeFilter, setScopeFilter] = useState<'all' | 'shared' | 'personal'>('all');
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [horizon, setHorizon] = useState<'short_term' | 'medium_term' | 'long_term'>('medium_term'); const [targetDate, setTargetDate] = useState(''); const [scope, setScope] = useState<'shared' | 'personal'>('shared'); const [milestones, setMilestones] = useState(''); const [checklist, setChecklist] = useState('');
  const goals = useQuery({ queryKey: ['life', 'goals'], queryFn: () => api.life.future.goals({}) });
  const savings = useQuery({ queryKey: ['life', 'savings-goals'], queryFn: api.life.finances.savingsGoals });
  const create = useAction(async () => api.life.future.createGoal({ title: title.trim(), description: description.trim() || null, horizon, scope, visibility: scope === 'shared' ? 'shared' : 'private', targetDate: targetDate.trim() || null, milestones: milestones.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => ({ title: t })), checklist: checklist.split('\n').map((x) => x.trim()).filter(Boolean) }), { invalidate: [['life']], onDone: () => { setTitle(''); setDescription(''); setTargetDate(''); setMilestones(''); setChecklist(''); toast({ message: 'Goal saved.', tone: 'success' }); } });
  const toggleMilestone = useAction(async ({ goalId, milestoneId, done }: { goalId: string; milestoneId: string; done: boolean }) => api.life.future.updateMilestone(goalId, milestoneId, { done }), { invalidate: [['life']] });
  const toggleChecklist = useAction(async ({ goalId, itemId, done }: { goalId: string; itemId: string; done: boolean }) => api.life.future.updateChecklist(goalId, itemId, { done }), { invalidate: [['life']] });
  const addUpdate = useAction(async ({ goalId, body, progress }: { goalId: string; body: string; progress?: number }) => api.life.future.postUpdate(goalId, { body, progress }), { invalidate: [['life']] });
  const [updateFor, setUpdateFor] = useState<string | null>(null); const [updateText, setUpdateText] = useState(''); const [updateProgress, setUpdateProgress] = useState('');
  if (goals.isLoading) return <LifeLoading />;
  if (goals.isError || !goals.data) return <LifeError message={errorText(goals.error)} onRetry={() => void goals.refetch()} />;
  const items = goals.data.items.filter((g) => scopeFilter === 'all' || g.scope === scopeFilter);
  return (
    <Screen title="Shared Life Goals" subtitle="Goals you share, and personal hopes that stay yours." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="dream" eyebrow="WHAT WE HOPE FOR" title="Life goals" body="Short, medium and long-term goals with milestones and checklists. You never need identical aspirations — pausing, changing or abandoning a goal has no penalty." art="dream" variant={0} />
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Our Dreams board" icon="images-outline" onPress={() => router.push('/future/dreams')} /><Button size="sm" variant="secondary" label="Future roadmap" icon="map-outline" onPress={() => router.push('/future/roadmap')} /></Row>
        <Segmented value={scopeFilter} onChange={setScopeFilter} label="Goal filter" options={[{ value: 'all', label: 'All' }, { value: 'shared', label: 'Shared' }, { value: 'personal', label: 'Personal' }]} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add a goal</Text>
            <TextField label="Goal" value={title} onChangeText={setTitle} placeholder="Save for a home, learn a language together…" />
            <TextField label="Why it matters (optional)" value={description} onChangeText={setDescription} multiline />
            <Row gap={space.sm}><View style={{ flex: 1 }}><Select label="Horizon" value={horizon} onChange={setHorizon} options={GOAL_HORIZONS} /></View><View style={{ flex: 1 }}><TextField label="Target date (optional)" value={targetDate} onChangeText={setTargetDate} placeholder="2028-06-01" /></View></Row>
            <Segmented value={scope} onChange={setScope} label="Goal ownership" options={[{ value: 'shared', label: 'Shared goal', icon: 'people-outline' }, { value: 'personal', label: 'Personal / private', icon: 'lock-closed-outline' }]} />
            <TextField label="Milestones (one per line)" value={milestones} onChangeText={setMilestones} multiline placeholder={'Save the deposit\nVisit three neighbourhoods'} />
            <TextField label="Checklist (one per line, optional)" value={checklist} onChangeText={setChecklist} multiline />
            <Button label="Save goal" icon="flag-outline" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Our goals">
          {items.length === 0 ? <LifeNotice>No goals in this view yet.</LifeNotice> : items.map((g) => {
            const linked = g.relatedSavingsGoalId ? savings.data?.items.find((s) => s.id === g.relatedSavingsGoalId) : null;
            return (
              <LifeCard key={g.id}>
                <Stack gap={space.sm}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Stack gap={2} style={{ flex: 1 }}><Row wrap gap={4}><PrivacyPill visibility={g.visibility} mine={g.mine} /><Pill label={HORIZON_LABELS[g.horizon.replace('short_term', 'next_month').replace('medium_term', 'next_year').replace('long_term', 'ten_years')] ?? g.horizon.replaceAll('_', ' ')} tone="primarySoft" /><Pill label={g.status} tone={g.status === 'done' ? 'successSoft' : 'surfaceMuted'} /></Row><Text variant="cardTitle">{g.title}</Text>{g.description ? <Text variant="small" muted>{g.description}</Text> : null}{g.targetDate ? <Text variant="caption" muted>Target {formatDate(g.targetDate)}</Text> : null}{linked ? <Text variant="caption" color={c.pal.primary}>Linked savings: {linked.name}</Text> : null}</Stack>
                    <Text variant="headline" color={c.pal.primary}>{g.progress}%</Text>
                  </Row>
                  <ProgressBar value={g.progress / 100} label={`${g.title} progress`} color={c.pal.primary} />
                  {g.milestones.length ? g.milestones.map((m) => (
                    <Pressable key={m.id} accessibilityRole="checkbox" accessibilityState={{ checked: Boolean(m.doneAt) }} accessibilityLabel={`Milestone ${m.title}`} onPress={() => toggleMilestone.mutate({ goalId: g.id, milestoneId: m.id, done: !m.doneAt })} style={styles.rowCheck}>
                      <View style={[styles.check, { borderColor: m.doneAt ? c.pal.primary : c.line, backgroundColor: m.doneAt ? c.pal.primary : 'transparent' }]}>{m.doneAt ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}</View>
                      <Text variant="small" style={{ flex: 1, textDecorationLine: m.doneAt ? 'line-through' : 'none' }} color={m.doneAt ? c.muted : undefined}>{m.title}{m.dueDate ? ` · ${shortDay(m.dueDate)}` : ''}</Text>
                    </Pressable>
                  )) : null}
                  {g.checklist.map((item) => (
                    <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} onPress={() => toggleChecklist.mutate({ goalId: g.id, itemId: item.id, done: !item.done })} style={styles.rowCheck}>
                      <View style={[styles.check, { borderColor: item.done ? c.pal.accent : c.line, backgroundColor: item.done ? c.pal.accent : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}</View>
                      <Text variant="small" style={{ flex: 1, textDecorationLine: item.done ? 'line-through' : 'none' }} color={item.done ? c.muted : undefined}>{item.title}</Text>
                    </Pressable>
                  ))}
                  {g.updates.slice(0, 3).map((u) => <Text key={u.id} variant="caption" muted>• {u.body}{u.progress !== null ? ` (${u.progress}%)` : ''} · {shortDay(new Date(u.createdAt).toISOString().slice(0, 10))}</Text>)}
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label="Progress update" icon="create-outline" onPress={() => setUpdateFor(updateFor === g.id ? null : g.id)} />
                    <Button size="sm" variant="tertiary" label={g.status === 'paused' ? 'Resume' : 'Pause'} onPress={async () => { await api.life.future.updateGoal(g.id, { status: g.status === 'paused' ? 'active' : 'paused' }); await goals.refetch(); }} />
                  </Row>
                  {updateFor === g.id ? (
                    <Surface tone="surfaceMuted">
                      <Stack gap={space.xs}>
                        <TextField label="Update" value={updateText} onChangeText={setUpdateText} placeholder="What changed?" />
                        <TextField label="Progress % (optional)" value={updateProgress} onChangeText={setUpdateProgress} keyboardType="number-pad" />
                        <Button size="sm" label="Post update" loading={addUpdate.isPending} disabled={!updateText.trim()} onPress={() => { addUpdate.mutate({ goalId: g.id, body: updateText.trim(), progress: updateProgress.trim() ? Math.max(0, Math.min(100, Number(updateProgress))) : undefined }, { onSuccess: () => { setUpdateText(''); setUpdateProgress(''); setUpdateFor(null); } }); }} />
                      </Stack>
                    </Surface>
                  ) : null}
                </Stack>
              </LifeCard>
            );
          })}
        </LifeSection>
        <LifeNotice>There is no marriage score and no penalty for pausing or changing a goal. Personal goals remain private unless you choose to share them.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeRoadmapScreen() {
  const c = useLifeColors('dream');
  const [title, setTitle] = useState(''); const [horizon, setHorizon] = useState<typeof HORIZONS[number]>('next_year'); const [targetOn, setTargetOn] = useState(''); const [description, setDescription] = useState('');
  const roadmap = useQuery({ queryKey: ['life', 'roadmap'], queryFn: () => api.life.future.roadmap() });
  const create = useAction(async () => api.life.future.createRoadmap({ title: title.trim(), description: description.trim() || null, horizon, targetOn: targetOn.trim() || null }), { invalidate: [['life']], onDone: () => { setTitle(''); setDescription(''); setTargetOn(''); } });
  const update = useAction(async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.life.future.updateRoadmap(id, patch), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.future.removeRoadmap(id), { invalidate: [['life']] });
  if (roadmap.isLoading) return <LifeLoading />;
  if (roadmap.isError || !roadmap.data) return <LifeError message={errorText(roadmap.error)} onRetry={() => void roadmap.refetch()} />;
  return (
    <Screen title="Future Life Roadmap" subtitle="A flexible timeline — no assumed life sequence or pressure." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/goals'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="dream" eyebrow="LONG-TERM PLANNING" title="Our future roadmap" body="Organize major aspirations across horizons from next month to ten years. Every milestone is yours to move, pause or remove." art="dream" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add to our roadmap</Text>
            <TextField label="Aspiration" value={title} onChangeText={setTitle} placeholder="Move into our home, travel together…" />
            <TextField label="Notes (optional)" value={description} onChangeText={setDescription} multiline />
            <Row gap={space.sm}><View style={{ flex: 1 }}><Select label="Horizon" value={horizon} onChange={setHorizon} options={HORIZONS.map((h) => ({ value: h, label: HORIZON_LABELS[h]! }))} /></View><View style={{ flex: 1 }}><TextField label="Target date (optional)" value={targetOn} onChangeText={setTargetOn} placeholder="2029-06-01" /></View></Row>
            <Button label="Add to roadmap" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Our timeline">
          {roadmap.data.items.length === 0 ? <LifeNotice>Your roadmap is open. Add a hope whenever it feels useful.</LifeNotice> : roadmap.data.items.map((entry, i) => (
            <Row key={entry.id} gap={space.sm} align="flex-start">
              <View style={{ alignItems: 'center', width: 22, paddingTop: 6 }}><View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c.pal.primary }} />{i < roadmap.data!.items.length - 1 ? <View style={{ width: 2, flex: 1, minHeight: 60, backgroundColor: c.line, marginTop: 4 }} /> : null}</View>
              <View style={{ flex: 1 }}>
                <LifeCard>
                  <Stack gap={space.xs}>
                    <Row wrap gap={4}><Pill label={HORIZON_LABELS[entry.horizon] ?? entry.horizon} tone="primarySoft" /><Pill label={entry.status.replaceAll('_', ' ')} tone={entry.status === 'achieved' ? 'successSoft' : 'surfaceMuted'} />{entry.targetOn ? <Pill label={formatDate(entry.targetOn)} tone="surfaceMuted" icon="calendar-outline" /> : null}</Row>
                    <Text variant="cardTitle">{entry.title}</Text>
                    {entry.description ? <Text variant="small" muted>{entry.description}</Text> : null}
                    <Row wrap gap={space.xs}>
                      <Button size="sm" variant="secondary" label={entry.status === 'achieved' ? 'Reopen' : 'Mark achieved'} icon="checkmark-circle-outline" onPress={() => update.mutate({ id: entry.id, patch: { status: entry.status === 'achieved' ? 'planned' : 'achieved' } })} />
                      <Button size="sm" variant="tertiary" label={entry.status === 'paused' ? 'Resume' : 'Pause'} onPress={() => update.mutate({ id: entry.id, patch: { status: entry.status === 'paused' ? 'planned' : 'paused' } })} />
                      <Button size="sm" variant="tertiary" label="Remove" onPress={() => remove.mutate(entry.id)} />
                    </Row>
                  </Stack>
                </LifeCard>
              </View>
            </Row>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeDreamsScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('dream');
  const { colors } = useTheme();
  const [boardId, setBoardId] = useState<string | null>(null);
  const [newTitle, setNewTitle] = useState(''); const [templateKey, setTemplateKey] = useState(''); const [visibility, setVisibility] = useState<'shared' | 'private'>('shared');
  const [elKind, setElKind] = useState<'text' | 'illustration' | 'savings' | 'goal'>('text'); const [elTitle, setElTitle] = useState(''); const [elBody, setElBody] = useState(''); const [elSavings, setElSavings] = useState(''); const [elGoal, setElGoal] = useState('');
  const [selectedEl, setSelectedEl] = useState<string | null>(null);
  const [canvasSize, setCanvasSize] = useState({ width: 300, height: 375 });
  const templates = useQuery({ queryKey: ['life', 'dream-templates'], queryFn: api.life.future.dreamTemplates });
  const boards = useQuery({ queryKey: ['life', 'dreams'], queryFn: api.life.future.dreams });
  const savings = useQuery({ queryKey: ['life', 'savings-goals'], queryFn: api.life.finances.savingsGoals });
  const goals = useQuery({ queryKey: ['life', 'goals'], queryFn: () => api.life.future.goals({}) });
  const create = useAction(async () => api.life.future.createDream({ title: newTitle.trim(), templateKey: templateKey || null, visibility }), { invalidate: [['life']], onDone: (b) => { setNewTitle(''); setTemplateKey(''); setBoardId(b.id); } });
  const addElement = useAction(async (id: string) => api.life.future.addElement(id, elKind === 'savings' ? { kind: 'savings', savingsGoalId: elSavings || null, title: elTitle.trim() || null, x: 0.15, y: 0.15, width: 0.36, height: 0.24 } : elKind === 'goal' ? { kind: 'goal', lifeGoalId: elGoal || null, title: elTitle.trim() || null, x: 0.15, y: 0.15, width: 0.36, height: 0.24 } : { kind: elKind, title: elTitle.trim() || (elKind === 'illustration' ? 'Dream illustration' : 'A hope'), body: elBody.trim() || null, x: 0.15, y: 0.15, width: elKind === 'text' ? 0.45 : 0.3, height: elKind === 'text' ? 0.22 : 0.22 }), { invalidate: [['life']], onDone: () => { setElTitle(''); setElBody(''); } });
  const updateElement = useAction(async ({ id, elementId, patch }: { id: string; elementId: string; patch: Record<string, unknown> }) => api.life.future.updateElement(id, elementId, patch), { invalidate: [['life']] });
  const removeElement = useAction(async ({ id, elementId }: { id: string; elementId: string }) => api.life.future.removeElement(id, elementId), { invalidate: [['life']] });
  const active = boards.data?.items.find((b) => b.id === boardId) ?? boards.data?.items[0] ?? null;
  const element = active?.elements.find((e) => e.id === selectedEl) ?? null;
  const savingsMap = useMemo(() => new Map((savings.data?.items ?? []).map((s) => [s.id, s])), [savings.data]);
  const goalMap = useMemo(() => new Map((goals.data?.items ?? []).map((g) => [g.id, g])), [goals.data]);
  if (templates.isLoading || boards.isLoading) return <LifeLoading />;
  if (templates.isError || boards.isError || !templates.data || !boards.data) return <LifeError message={errorText(templates.error ?? boards.error)} onRetry={() => { void templates.refetch(); void boards.refetch(); }} />;
  const move = (el: { id: string; x: number; y: number; width: number; height: number }, dx: number, dy: number) => updateElement.mutate({ id: active!.id, elementId: el.id, patch: { x: Math.max(0, Math.min(1 - el.width, el.x + dx)), y: Math.max(0, Math.min(1 - el.height, el.y + dy)) } });
  return (
    <Screen title="Our Dreams" subtitle="A shared visual board for the life you imagine." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="dream" eyebrow="IMAGINE" title="Our dream board" body="Arrange photographs, original illustrations, goals and savings progress on a private or shared board. Use drag or the accessible nudge controls." art="dream" variant={1} />
        <LifeNotice>Dreams are invitations, not expectations. Boards can stay private, and nothing here assumes a particular life sequence.</LifeNotice>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {boards.data.items.map((b) => <Chip key={b.id} label={b.title} selected={active?.id === b.id} onPress={() => { setBoardId(b.id); setSelectedEl(null); }} />)}
        </ScrollView>
        {active ? (
          <>
            <LifeCard>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="headline">{active.title}</Text><Text variant="caption" muted>{active.category.replaceAll('_', ' ')} · version {active.version} · {active.mine ? 'Created by you' : 'Shared by your spouse'}</Text></Stack><PrivacyPill visibility={active.visibility} mine={active.mine} /></Row>
                <Text variant="small" muted>{active.description ?? 'A board of hopes you chose to keep.'}</Text>
              </Stack>
            </LifeCard>
            <View style={[styles.canvas, { backgroundColor: active.visibility === 'shared' ? colors.surface : colors.surfaceMuted, borderColor: c.line }]} onLayout={(e) => setCanvasSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
              {active.elements.map((el) => {
                const linkedSavings = el.savingsGoalId ? savingsMap.get(el.savingsGoalId) : null;
                const linkedGoal = el.lifeGoalId ? goalMap.get(el.lifeGoalId) : null;
                const selected = el.id === selectedEl;
                return (
                  <DreamElement key={el.id} el={el} selected={selected} canvasWidth={canvasSize.width} canvasHeight={canvasSize.height} linkedSavings={linkedSavings} linkedGoal={linkedGoal}
                    onSelect={() => setSelectedEl(el.id)} onMove={(x, y) => updateElement.mutate({ id: active.id, elementId: el.id, patch: { x, y } })} />
                );
              })}
              {active.elements.length === 0 ? <View style={styles.canvasEmpty}><OurLifeArt category="dream" variant={3} size={84} rounded={radius.lg} /><Text variant="cardTitle">A blank board ready for hopes</Text><Text variant="small" muted center>Add text, an illustration, a goal or a savings goal below.</Text></View> : null}
            </View>
            {element ? (
              <LifeCard>
                <Stack gap={space.xs}>
                  <Text variant="cardTitle">Editing “{element.title || element.kind}”</Text>
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label="← Left" onPress={() => move(element, -0.03, 0)} />
                    <Button size="sm" variant="secondary" label="Right →" onPress={() => move(element, 0.03, 0)} />
                    <Button size="sm" variant="secondary" label="↑ Up" onPress={() => move(element, 0, -0.03)} />
                    <Button size="sm" variant="secondary" label="↓ Down" onPress={() => move(element, 0, 0.03)} />
                    <Button size="sm" variant="secondary" label="Smaller" onPress={() => updateElement.mutate({ id: active.id, elementId: element.id, patch: { width: Math.max(0.1, element.width - 0.04), height: Math.max(0.08, element.height - 0.04) } })} />
                    <Button size="sm" variant="secondary" label="Bigger" onPress={() => updateElement.mutate({ id: active.id, elementId: element.id, patch: { width: Math.min(0.9, element.width + 0.04), height: Math.min(0.9, element.height + 0.04) } })} />
                    <Button size="sm" variant="danger" label="Remove" onPress={() => { removeElement.mutate({ id: active.id, elementId: element.id }); setSelectedEl(null); }} />
                  </Row>
                  <Text variant="caption" muted>Drag the element directly on the board, or use these accessible controls. Changes save to the board and sync with your spouse.</Text>
                </Stack>
              </LifeCard>
            ) : null}
            <LifeSection title="Add to this board">
              <LifeCard>
                <Stack gap={space.sm}>
                  <Select label="Element type" value={elKind} onChange={setElKind} options={[{ value: 'text', label: 'Text note' }, { value: 'illustration', label: 'Original illustration' }, { value: 'savings', label: 'Linked savings goal' }, { value: 'goal', label: 'Linked life goal' }]} />
                  {elKind === 'text' || elKind === 'illustration' ? <><TextField label="Title" value={elTitle} onChangeText={setElTitle} placeholder={elKind === 'text' ? 'Sunny kitchen' : 'Future garden'} /><TextField label="Note (optional)" value={elBody} onChangeText={setElBody} multiline /></> : null}
                  {elKind === 'savings' ? <Select label="Savings goal" value={elSavings} onChange={setElSavings} options={(savings.data?.items ?? []).map((s) => ({ value: s.id, label: s.name }))} /> : null}
                  {elKind === 'goal' ? <Select label="Life goal" value={elGoal} onChange={setElGoal} options={(goals.data?.items ?? []).map((g) => ({ value: g.id, label: g.title }))} /> : null}
                  <Button label="Add element" icon="add-outline" loading={addElement.isPending} onPress={() => addElement.mutate(active.id)} />
                </Stack>
              </LifeCard>
            </LifeSection>
          </>
        ) : (
          <>
            <LifeNotice>No dream boards yet. Start from an original template below.</LifeNotice>
            <LifeSection title="Original dream board templates">
              <Row wrap gap={space.sm}>
                {templates.data.items.map((tpl, i) => (
                  <LifeCard key={tpl.key} style={{ width: '47.5%' }} onPress={() => { setTitleAndTemplate(tpl.title, tpl.key, setNewTitle, setTemplateKey); }} label={`Use template ${tpl.title}`}>
                    <Stack gap={4}><OurLifeArt category="dream" variant={i} width="100%" height={72} rounded={radius.md} /><Text weight="semibold">{tpl.title}</Text><Text variant="caption" muted>{tpl.description}</Text></Stack>
                  </LifeCard>
                ))}
              </Row>
            </LifeSection>
          </>
        )}
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Create a dream board</Text>
            <TextField label="Board title" value={newTitle} onChangeText={setNewTitle} placeholder="Our future home" />
            <Select label="Template (optional)" value={templateKey} onChange={(v) => { setTemplateKey(v); const tpl = templates.data.items.find((t) => t.key === v); if (tpl && !newTitle.trim()) setNewTitle(tpl.title); }} options={[{ value: '', label: 'Blank board' }, ...templates.data.items.map((t) => ({ value: t.key, label: t.title }))]} />
            <Segmented value={visibility} onChange={setVisibility} label="Board visibility" options={[{ value: 'shared', label: 'Shared with spouse', icon: 'people-outline' }, { value: 'private', label: 'Only me', icon: 'lock-closed-outline' }]} />
            <Button label="Create board" loading={create.isPending} disabled={!newTitle.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
      </Stack>
    </Screen>
  );
}

function setTitleAndTemplate(title: string, key: string, setTitle: (v: string) => void, setKey: (v: string) => void) {
  setTitle(title); setKey(key);
}

function DreamElement({ el, selected, canvasWidth, canvasHeight, linkedSavings, linkedGoal, onSelect, onMove }: {
  el: { id: string; kind: string; title: string | null; body: string | null; x: number; y: number; width: number; height: number };
  selected: boolean; canvasWidth: number; canvasHeight: number;
  linkedSavings?: { name: string; savedMinor: number; targetMinor: number; currency: string } | null;
  linkedGoal?: { title: string; progress: number } | null;
  onSelect: () => void; onMove: (x: number, y: number) => void;
}) {
  const c = useLifeColors('dream');
  const start = useRef({ x: el.x, y: el.y });
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_evt, gesture) => Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
    onPanResponderGrant: () => { start.current = { x: el.x, y: el.y }; onSelect(); },
    onPanResponderRelease: (_evt, gesture) => {
      if (canvasWidth <= 0 || canvasHeight <= 0) return;
      const nx = Math.max(0, Math.min(1 - el.width, start.current.x + gesture.dx / canvasWidth));
      const ny = Math.max(0, Math.min(1 - el.height, start.current.y + gesture.dy / canvasHeight));
      onMove(Math.round(nx * 1000) / 1000, Math.round(ny * 1000) / 1000);
    },
  }), [canvasWidth, canvasHeight, el.id, el.x, el.y, el.width, el.height]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <View {...pan.panHandlers} style={[styles.element, { left: `${el.x * 100}%`, top: `${el.y * 100}%`, width: `${el.width * 100}%`, height: `${el.height * 100}%`, borderColor: selected ? c.pal.primary : c.line, backgroundColor: el.kind === 'text' ? '#FFFDF9' : c.soft }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${el.kind} element ${el.title ?? ''}`} onPress={onSelect} style={{ flex: 1, padding: 6 }}>
        {el.kind === 'savings' && linkedSavings ? <Stack gap={2}><OurLifeArt category="savings" variant={1} width="100%" height="52%" rounded={8} /><Text variant="caption" weight="semibold" numberOfLines={1}>{linkedSavings.name}</Text><Text variant="caption" muted>{Math.round((linkedSavings.savedMinor * 100) / linkedSavings.targetMinor)}% saved</Text></Stack>
          : el.kind === 'goal' && linkedGoal ? <Stack gap={2}><Icon name="flag-outline" size={20} color={c.pal.primary} /><Text variant="caption" weight="semibold" numberOfLines={2}>{linkedGoal.title}</Text><Text variant="caption" muted>{linkedGoal.progress}%</Text></Stack>
            : el.kind === 'illustration' ? <Stack gap={2} style={{ flex: 1 }}><OurLifeArt category="dream" variant={(el.title?.length ?? 1)} width="100%" height="70%" rounded={8} /><Text variant="caption" weight="semibold" numberOfLines={1}>{el.title}</Text></Stack>
              : <Stack gap={2}><Text variant="caption" weight="semibold" numberOfLines={1}>{el.title}</Text>{el.body ? <Text variant="caption" muted numberOfLines={4}>{el.body}</Text> : null}</Stack>}
      </Pressable>
    </View>
  );
}

export function LifeDatesScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('date');
  const [collectionKey, setCollectionKey] = useState('');
  const [suggestFor, setSuggestFor] = useState<string | null>(null);
  const [note, setNote] = useState(''); const [plannedFor, setPlannedFor] = useState(''); const [budget, setBudget] = useState(''); const [location, setLocation] = useState('');
  const [newTask, setNewTask] = useState('');
  const [editFor, setEditFor] = useState<string | null>(null); const [editDate, setEditDate] = useState(''); const [editLocation, setEditLocation] = useState('');
  const collections = useQuery({ queryKey: ['life', 'dates', 'collections'], queryFn: api.life.dates.collections });
  const plans = useQuery({ queryKey: ['life', 'dates', 'plans'], queryFn: () => api.life.dates.plans({}) });
  const createPlan = useAction(async (ideaId: string) => api.life.dates.createPlan({ ideaId, note: note.trim() || null, plannedFor: plannedFor.trim() || null, estimatedBudgetMinor: budget.trim() ? moneyInputMinor(budget) : null, currency: budget.trim() ? 'USD' : null, location: location.trim() || null, collectionKey: collectionKey || activeCollection?.key || null, tasks: [] }), { invalidate: [['life']], onDone: () => { setSuggestFor(null); setNote(''); setPlannedFor(''); setBudget(''); setLocation(''); toast({ message: 'Date idea suggested to your spouse.', tone: 'success' }); } });
  const respond = useAction(async ({ id, response }: { id: string; response: 'accepted' | 'declined' }) => api.life.dates.respond(id, response), { invalidate: [['life']] });
  const updatePlan = useAction(async (id: string) => api.life.dates.updatePlan(id, { plannedFor: editDate.trim() || null, location: editLocation.trim() || null }), { invalidate: [['life']], onDone: () => { setEditFor(null); } });
  const addTask = useAction(async (id: string) => { await api.life.dates.addTask(id, newTask.trim()); setNewTask(''); }, { invalidate: [['life']] });
  const toggleTask = useAction(async ({ taskId, done }: { taskId: string; done: boolean }) => api.life.dates.updateTask(taskId, { done }), { invalidate: [['life']] });
  const addToCalendar = useAction(async (id: string) => api.life.dates.addToCalendar(id, {}), { invalidate: [['life']], onDone: () => toast({ message: 'Added to your shared calendar.', tone: 'success' }) });
  const complete = useAction(async (id: string) => api.life.dates.complete(id, {}), { invalidate: [['life']], onDone: () => toast({ message: 'Date marked as enjoyed.', tone: 'success' }) });
  if (collections.isLoading || plans.isLoading) return <LifeLoading />;
  if (collections.isError || !collections.data || plans.isError || !plans.data) return <LifeError message={errorText(collections.error ?? plans.error)} onRetry={() => { void collections.refetch(); void plans.refetch(); }} />;
  const activeCollection = collections.data.items.find((col) => col.key === collectionKey) ?? collections.data.items[0];
  const planItems = plans.data.items as Array<{ id: string; ideaId: string; title: string; description: string; status: string; suggestedBy: string | null; note: string | null; plannedFor: string | null; estimatedBudgetMinor: number | null; currency: string | null; location: string | null; calendarEventId: string | null; memoryId: string | null; tasks: Array<{ id: string; title: string; done: boolean }>; version: number; durationMinutes: number; costCategory: string; setting: string; longDistance: boolean }>;
  return (
    <Screen title="Date Planner" subtitle="Discover, suggest, accept and remember meaningful time together." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow="MAKE TIME" title="Plan time together" body="Twelve original curated collections built on the existing date idea catalog — with suggestions, budgets, preparation tasks, calendar events and memories." art="date" variant={0} />
        <LifeNotice>A declined suggestion is simply not today. Nothing is booked or purchased automatically, and no response is required to feel okay.</LifeNotice>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {collections.data.items.map((col, i) => <Chip key={col.key} label={col.title} selected={activeCollection?.key === col.key} onPress={() => setCollectionKey(col.key)} />)}
        </ScrollView>
        {activeCollection ? (
          <LifeSection title={activeCollection.title} subtitle={activeCollection.description}>
            <LifeCard tone={c.soft}>
              <Row gap={space.sm}><OurLifeArt category="date" variant={collections.data.items.findIndex((x) => x.key === activeCollection.key)} size={64} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Row wrap gap={4}><Pill label={activeCollection.setting} tone="surfaceMuted" /><Pill label={activeCollection.longDistance ? 'Long-distance friendly' : 'In person'} tone="surfaceMuted" /></Row><Text variant="small" muted>{activeCollection.ideas.length} original ideas in this collection.</Text></Stack></Row>
            </LifeCard>
            {activeCollection.ideas.map((idea, i) => (
              <LifeCard key={idea.id}>
                <Stack gap={space.xs}>
                  <Row gap={space.sm} align="flex-start">
                    <OurLifeArt category="date" variant={i + 1} size={52} rounded={radius.md} />
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text variant="cardTitle">{idea.title}</Text>
                      <Text variant="small" muted>{idea.description}</Text>
                      <Row wrap gap={4}><Pill label={`${idea.durationMinutes} min`} tone="surfaceMuted" icon="time-outline" /><Pill label={idea.costCategory} tone="surfaceMuted" />{idea.preparation ? <Pill label="Prep noted" tone="surfaceMuted" /> : null}{idea.plan ? <Pill label={idea.plan.status} tone="primarySoft" /> : null}</Row>
                      {idea.preparation ? <Text variant="caption" muted>Prep: {idea.preparation}</Text> : null}
                    </Stack>
                  </Row>
                  {idea.plan ? (
                    <Row wrap gap={space.xs}>
                      <Pill label={`Plan: ${idea.plan.status}`} tone="primarySoft" />
                      {idea.plan.status === 'suggested' && idea.plan.id ? <><Button size="sm" label="Accept" onPress={() => respond.mutate({ id: idea.plan!.id, response: 'accepted' })} /><Button size="sm" variant="secondary" label="Decline" onPress={() => respond.mutate({ id: idea.plan!.id, response: 'declined' })} /></> : null}
                    </Row>
                  ) : <Button size="sm" variant="secondary" label="Suggest this date" icon="heart-outline" onPress={() => setSuggestFor(suggestFor === idea.id ? null : idea.id)} />}
                  {suggestFor === idea.id ? (
                    <Surface tone="surfaceMuted">
                      <Stack gap={space.xs}>
                        <TextField label="Note to your spouse (optional)" value={note} onChangeText={setNote} placeholder="Could we try this on Friday?" />
                        <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Date (optional)" value={plannedFor} onChangeText={setPlannedFor} placeholder="2027-05-10" /></View><View style={{ flex: 1 }}><TextField label="Est. budget" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" /></View></Row>
                        <TextField label="Location (optional)" value={location} onChangeText={setLocation} placeholder="Home, park, café…" />
                        <Button size="sm" label="Send suggestion" loading={createPlan.isPending} onPress={() => createPlan.mutate(idea.id)} />
                      </Stack>
                    </Surface>
                  ) : null}
                </Stack>
              </LifeCard>
            ))}
          </LifeSection>
        ) : null}
        <LifeSection title="Our date plans" subtitle="Accepted, planned and completed moments.">
          {planItems.length === 0 ? <LifeNotice>No date plans yet. Save an idea or suggest one above.</LifeNotice> : planItems.map((plan) => (
            <LifeCard key={plan.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Row wrap gap={4}><Pill label={plan.status} tone={plan.status === 'completed' ? 'successSoft' : plan.status === 'suggested' ? 'rewardSoft' : 'primarySoft'} />{plan.plannedFor ? <Pill label={formatDate(plan.plannedFor.slice(0, 10))} tone="surfaceMuted" icon="calendar-outline" /> : null}{plan.estimatedBudgetMinor !== null ? <Pill label={`Budget ${plan.currency ?? 'USD'} ${(plan.estimatedBudgetMinor / 100).toFixed(2)}`} tone="surfaceMuted" /> : null}</Row><Text variant="cardTitle">{plan.title}</Text>{plan.note ? <Text variant="small" muted>“{plan.note}”</Text> : null}{plan.location ? <Text variant="caption" muted>Location: {plan.location}</Text> : null}</Stack></Row>
                {plan.status === 'suggested' && plan.suggestedBy && plan.suggestedBy !== me?.user.id ? (
                  <Row gap={space.xs}><Button size="sm" label="Accept" onPress={() => respond.mutate({ id: plan.id, response: 'accepted' })} /><Button size="sm" variant="secondary" label="Decline" onPress={() => respond.mutate({ id: plan.id, response: 'declined' })} /></Row>
                ) : null}
                {plan.status === 'suggested' && plan.suggestedBy === me?.user.id ? <Text variant="caption" muted>Waiting for your spouse to respond.</Text> : null}
                {plan.tasks.map((task) => (
                  <Pressable key={task.id} accessibilityRole="checkbox" accessibilityState={{ checked: task.done }} onPress={() => toggleTask.mutate({ taskId: task.id, done: !task.done })} style={styles.rowCheck}>
                    <View style={[styles.check, { borderColor: task.done ? c.pal.primary : c.line, backgroundColor: task.done ? c.pal.primary : 'transparent' }]}>{task.done ? <Icon name="checkmark" size={12} color="#FFFFFF" /> : null}</View>
                    <Text variant="small" style={{ textDecorationLine: task.done ? 'line-through' : 'none' }} color={task.done ? c.muted : undefined}>{task.title}</Text>
                  </Pressable>
                ))}
                {plan.status !== 'completed' && plan.status !== 'declined' ? (
                  <Row gap={space.xs}><View style={{ flex: 1 }}><TextField label="Add preparation task" value={newTask} onChangeText={setNewTask} /></View><Button size="md" variant="secondary" label="Add" disabled={!newTask.trim()} onPress={() => addTask.mutate(plan.id)} /></Row>
                ) : null}
                {plan.status !== 'completed' && plan.status !== 'declined' ? (
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label={editFor === plan.id ? 'Close edit' : 'Edit date & place'} onPress={() => { setEditFor(editFor === plan.id ? null : plan.id); setEditDate(plan.plannedFor?.slice(0, 10) ?? ''); setEditLocation(plan.location ?? ''); }} />
                    {!plan.calendarEventId ? <Button size="sm" variant="secondary" label="Add to calendar" icon="calendar-outline" loading={addToCalendar.isPending} onPress={() => addToCalendar.mutate(plan.id)} /> : <Pill label="On our calendar" tone="successSoft" icon="calendar-outline" />}
                    <Button size="sm" label="We enjoyed it" icon="heart-circle-outline" loading={complete.isPending} onPress={() => complete.mutate(plan.id)} />
                  </Row>
                ) : null}
                {editFor === plan.id ? (
                  <Surface tone="surfaceMuted">
                    <Stack gap={space.xs}>
                      <TextField label="Planned for (YYYY-MM-DD)" value={editDate} onChangeText={setEditDate} />
                      <TextField label="Location" value={editLocation} onChangeText={setEditLocation} />
                      <Button size="sm" label="Save plan details" loading={updatePlan.isPending} onPress={() => updatePlan.mutate(plan.id)} />
                    </Stack>
                  </Surface>
                ) : null}
                {plan.memoryId ? <Text variant="caption" muted>A saved memory is linked to this date.</Text> : null}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowCheck: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  canvas: { width: '100%', aspectRatio: 0.8, borderRadius: radius.xl, borderWidth: 1.5, overflow: 'hidden' },
  canvasEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, padding: space.lg },
  element: { position: 'absolute', borderRadius: radius.md, borderWidth: 2, overflow: 'hidden' },
});
