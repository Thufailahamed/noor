/* eslint-disable @typescript-eslint/no-explicit-any */
/** Phase 8.1 — Life Projects, Moving Home, Renovation, Celebrations, Anniversaries, Gifts, Emergency and Family Organizer. */
import { space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Pill, ProgressBar, Row, Screen, Select, Stack, Text, TextField, Toggle, useToast, type LifeArtCategory } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, todayIso, useLifeColors } from './shared';

function back() { return router.canGoBack() ? router.back() : router.replace('/future/overview'); }
function minor(value: string) { const clean = value.trim().replace(/,/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(clean)) return 0; const [w = '0', f = ''] = clean.split('.'); return Number(w) * 100 + Number(f.padEnd(2, '0')); }
function addDaysIso(iso: string, days: number) { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }

/* ---------------------------------------------------------------- Life Projects Hub -------------------------- */
function ProjectsHub({ title = 'Life Projects', subtitle = 'Collaborative projects with tasks, milestones, budget links and authorized resources.', eyebrow = 'LIFE PROJECTS', artwork = 'planning' }: { title?: string; subtitle?: string; eyebrow?: string; artwork?: LifeArtCategory }) {
  const toast = useToast();
  const [titleValue, setTitleValue] = useState(''); const [templateKey, setTemplateKey] = useState(''); const [startDate, setStartDate] = useState(todayIso()); const [targetDate, setTargetDate] = useState(addDaysIso(todayIso(), 60)); const [tab, setTab] = useState<'mine' | 'templates'>('mine');
  const projects = useQuery({ queryKey: ['life', 'projects', 'list'], queryFn: () => api.life.projects.list({}) });
  const templates = useQuery({ queryKey: ['life', 'projects', 'templates'], queryFn: api.life.projects.templates });
  const overview = useQuery({ queryKey: ['life', 'projects', 'overview'], queryFn: api.life.projects.overview });
  const create = useAction(async () => api.life.projects.create({ title: titleValue.trim(), visibility: 'shared', startDate, targetDate: targetDate || null }), { invalidate: [['life', 'projects']], onDone: (p: any) => { setTitleValue(''); toast({ message: 'Project created.', tone: 'success' }); router.push({ pathname: '/future/project', params: { id: p.id } }); } });
  const apply = useAction(async (key: string) => api.life.projects.fromTemplate({ templateKey: key, startDate, targetDate: targetDate || null }), { invalidate: [['life', 'projects']], onDone: (p: any) => { toast({ message: 'Project created from template with chosen dates.', tone: 'success' }); router.push({ pathname: '/future/project', params: { id: p.id } }); } });
  const items: any[] = (projects.data as any)?.items ?? []; const tpls: any[] = (templates.data as any)?.items ?? [];
  return (
    <Screen title={title} subtitle={subtitle} onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow={eyebrow} title="Big plans, gently broken down" body="Moving home, renovation, family celebrations, education, travel or a business idea — share tasks, milestones, budget notes and notes." art={artwork} variant={1} />
        {(overview.data as any) ? (
          <LifeCard><Row wrap gap={space.sm}>{(overview.data as any).counts ? Object.entries((overview.data as any).counts).map(([key, value]) => <Pill key={key} label={`${key.replaceAll('_', ' ')}: ${value}`} tone="primarySoft" />) : null}</Row></LifeCard>
        ) : null}
        <Row wrap gap={space.xs}><Chip label={`My projects (${items.length})`} selected={tab === 'mine'} onPress={() => setTab('mine')} /><Chip label={`Templates (${tpls.length})`} selected={tab === 'templates'} onPress={() => setTab('templates')} /></Row>
        {tab === 'mine' ? (
          <>
            <LifeCard><Stack gap={space.sm}>
              <Text variant="cardTitle">Start a new project</Text>
              <TextField label="Project title" value={titleValue} onChangeText={setTitleValue} placeholder="Renovate the kitchen" />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} /></View><View style={{ flex: 1 }}><TextField label="Target (YYYY-MM-DD)" value={targetDate} onChangeText={setTargetDate} /></View></Row>
              <Button label="Create project" loading={create.isPending} disabled={!titleValue.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack></LifeCard>
            <LifeSection title={`Your projects (${items.length})`}>
              {items.length === 0 ? <LifeNotice>No projects yet. Start from a thoughtful template or create your own.</LifeNotice> : items.map((p: any) => (
                <LifeCard key={p.id} onPress={() => router.push({ pathname: '/future/project', params: { id: p.id } } as never)} label={`Open project ${p.title}`}>
                  <Stack gap={4}>
                    <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{p.title}</Text><Pill label={p.status} tone={p.status === 'completed' ? 'successSoft' : 'primarySoft'} /><Pill label={p.visibility ?? 'shared'} tone="surfaceMuted" /></Row>
                    <Text variant="small" muted>{String(p.category ?? 'custom').replaceAll('_', ' ')} · {p.startDate ?? 'no start'} → {p.targetDate ?? 'flexible'}</Text>
                    <ProgressBar value={p.progress?.percentBasisPoints ? p.progress.percentBasisPoints / 10000 : 0} label={`${Math.round((p.progress?.percentBasisPoints ?? 0) / 100)}% · ${p.progress?.completedTasks ?? 0}/${p.progress?.totalTasks ?? 0} tasks${p.progress?.overdue ? ` · ${p.progress.overdue} overdue` : ''}`} />
                  </Stack>
                </LifeCard>
              ))}
            </LifeSection>
          </>
        ) : (
          <LifeSection title="Original project templates" subtitle="Preview and apply chosen modules without overwriting your existing data.">
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start date" value={startDate} onChangeText={setStartDate} /></View><View style={{ flex: 1 }}><TextField label="Target date" value={targetDate} onChangeText={setTargetDate} /></View></Row>
            {tpls.map((t: any) => (
              <LifeCard key={t.key}>
                <Stack gap={4}>
                  <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{t.title}</Text><Pill label={String(t.category).replaceAll('_', ' ')} tone="surfaceMuted" /></Row>
                  <Text variant="small" muted>{t.description}</Text>
                  <Text variant="caption" muted>{t.stageCount} stages · {t.taskCount} tasks · {t.milestoneCount} milestones · v{t.version}</Text>
                  <Row wrap gap={space.xs}><Button size="sm" variant={templateKey === t.key ? 'primary' : 'secondary'} label={templateKey === t.key ? 'Selected' : 'Choose'} onPress={() => setTemplateKey(t.key)} /><Button size="sm" label="Create from template" loading={apply.isPending} onPress={() => apply.mutate(t.key)} /></Row>
                </Stack>
              </LifeCard>
            ))}
          </LifeSection>
        )}
        <LifeNotice tone="privacy">Linked resources are independently authorized each time. Unauthorized linked titles are never displayed.</LifeNotice>
        <LifeNotice>Progress is neutral — no scores, streaks or pressure. Overdue items are informational only.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeProjectsScreen() { return <ProjectsHub />; }
export function LifeMovingHomeScreen() { return <ProjectsHub title="Moving Home" subtitle="A 12-stage moving home plan from budget to first evening." eyebrow="MOVING HOME" artwork="dream" />; }
export function LifeRenovationScreen() { return <ProjectsHub title="Home Renovation" subtitle="Plan rooms, materials, labour, permits and milestones together." eyebrow="RENOVATION" artwork="household" />; }

/* ---------------------------------------------------------------- Project Detail ---------------------------- */
export function LifeProjectDetailScreen() {
  const toast = useToast(); const { id = '' } = useLocalSearchParams<{ id?: string }>(); const c = useLifeColors('calendar');
  const [taskTitle, setTaskTitle] = useState(''); const [milestoneTitle, setMilestoneTitle] = useState(''); const [milestoneDate, setMilestoneDate] = useState(addDaysIso(todayIso(), 30)); const [note, setNote] = useState('');
  const q = useQuery({ queryKey: ['life', 'project', id], queryFn: () => api.life.projects.get(id), enabled: Boolean(id) });
  const addTask = useAction(async () => api.life.projects.addTask(id, { title: taskTitle.trim(), dueDate: null }), { invalidate: [['life', 'project', id], ['life', 'projects']], onDone: () => { setTaskTitle(''); toast({ message: 'Task added.', tone: 'success' }); } });
  const completeTask = useAction((taskId: string) => api.life.projects.updateTask(id, taskId, { status: 'done' }), { invalidate: [['life', 'project', id], ['life', 'projects']] });
  const reopenTask = useAction((taskId: string) => api.life.projects.updateTask(id, taskId, { status: 'todo' }), { invalidate: [['life', 'project', id], ['life', 'projects']] });
  const deleteTask = useAction((taskId: string) => api.life.projects.deleteTask(id, taskId), { invalidate: [['life', 'project', id], ['life', 'projects']] });
  const addMilestone = useAction(async () => api.life.projects.addMilestone(id, { title: milestoneTitle.trim(), dueDate: milestoneDate || null }), { invalidate: [['life', 'project', id], ['life', 'projects']], onDone: () => { setMilestoneTitle(''); toast({ message: 'Milestone added.', tone: 'success' }); } });
  const completeMilestone = useAction((milestoneId: string) => api.life.projects.updateMilestone(id, milestoneId, { status: 'done' }), { invalidate: [['life', 'project', id], ['life', 'projects']] });
  const addNote = useAction(async () => api.life.projects.addNote(id, { body: note.trim(), visibility: 'shared' }), { invalidate: [['life', 'project', id]], onDone: () => { setNote(''); toast({ message: 'Note saved.', tone: 'success' }); } });
  const setStatus = useAction((status: string) => api.life.projects.update(id, { status }), { invalidate: [['life', 'project', id], ['life', 'projects']], onDone: () => toast({ message: 'Project updated.', tone: 'success' }) });
  const archive = useAction(async () => api.life.projects.archive(id), { invalidate: [['life', 'projects']], onDone: () => { toast({ message: 'Project archived. History preserved.', tone: 'success' }); back(); } });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const tasks: any[] = d.tasks ?? []; const milestones: any[] = d.milestones ?? [];
  return (
    <Screen title={d.title} subtitle={d.description || 'Project workspace'} onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow={`${String(d.category).replaceAll('_', ' ').toUpperCase()} · ${String(d.status).toUpperCase()}`} title={d.title} body={d.startDate || d.targetDate ? `${d.startDate ?? 'Flexible start'} → ${d.targetDate ?? 'Flexible target'}` : 'Flexible timeline'} art="planning" variant={3}>
          <Row wrap gap={space.xs}><Pill label={d.visibility} tone="primarySoft" /><Pill label={`v${d.version}`} tone="surfaceMuted" /></Row>
        </LifeHero>
        <LifeCard>
          <Stack gap={space.xs}>
            <ProgressBar value={(d.progress?.percentBasisPoints ?? 0) / 10000} label={`${Math.round((d.progress?.percentBasisPoints ?? 0) / 100)}% complete · ${d.progress?.completedTasks ?? 0}/${d.progress?.totalTasks ?? 0} tasks`} />
            <Text variant="small" muted>{d.progress?.nextMilestone ? `Next milestone: ${d.progress.nextMilestone.title}${d.progress.nextMilestone.dueDate ? ` · ${d.progress.nextMilestone.dueDate}` : ''}` : 'No upcoming milestone.'}</Text>
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" label="Mark paused" onPress={() => setStatus.mutate('paused')} />
              <Button size="sm" variant="secondary" label="Mark completed" onPress={() => setStatus.mutate('completed')} />
              <Button size="sm" variant="tertiary" label="Archive" onPress={() => archive.mutate(undefined as never)} />
            </Row>
          </Stack>
        </LifeCard>
        <LifeSection title={`Milestones (${milestones.length})`}>
          {milestones.map((m: any) => (
            <LifeCard key={m.id}><Row gap={space.sm} align="center" style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{m.title}</Text><Text variant="small" muted>{m.dueDate ?? 'No date'} · {m.status}</Text></Stack>
              {m.status !== 'done' ? <Button size="sm" variant="secondary" label="Complete" onPress={() => completeMilestone.mutate(m.id)} /> : <Pill label="Done" tone="successSoft" />}
            </Row></LifeCard>
          ))}
          <LifeCard><Stack gap={space.xs}><TextField label="New milestone" value={milestoneTitle} onChangeText={setMilestoneTitle} placeholder="Book movers" /><TextField label="Due date (YYYY-MM-DD)" value={milestoneDate} onChangeText={setMilestoneDate} /><Button size="sm" label="Add milestone" loading={addMilestone.isPending} disabled={!milestoneTitle.trim()} onPress={() => addMilestone.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title={`Tasks (${tasks.length})`}>
          {tasks.map((t: any) => (
            <LifeCard key={t.id}>
              <Stack gap={4}>
                <Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{t.title}</Text><Pill label={t.status} tone={t.status === 'done' ? 'successSoft' : t.status === 'blocked' ? 'rewardSoft' : 'primarySoft'} /></Row>
                <Text variant="small" muted>{t.stage ? `${t.stage} · ` : ''}{t.dueDate ?? 'no due date'}{t.dependsOnTaskIds?.length ? ` · depends on ${t.dependsOnTaskIds.length} task(s)` : ''}</Text>
                <Row wrap gap={space.xs}>
                  {t.status !== 'done' ? <Button size="sm" label="Complete" onPress={() => completeTask.mutate(t.id)} /> : <Button size="sm" variant="tertiary" label="Reopen" onPress={() => reopenTask.mutate(t.id)} />}
                  <Button size="sm" variant="tertiary" label="Remove" onPress={() => deleteTask.mutate(t.id)} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
          <LifeCard><Stack gap={space.xs}><TextField label="New task" value={taskTitle} onChangeText={setTaskTitle} placeholder="Order packing boxes" /><Button size="sm" label="Add task" loading={addTask.isPending} disabled={!taskTitle.trim()} onPress={() => addTask.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title="Budget & resources">
          {(d.estimatedBudgetMinor !== null && d.estimatedBudgetMinor !== undefined) ? <LifeNotice>Estimated budget: {d.currency ?? ''} {(Number(d.estimatedBudgetMinor) / 100).toFixed(2)}</LifeNotice> : <LifeNotice>No estimated budget set.</LifeNotice>}
          {(d.milestones ?? []).length ? null : null}
          {(d.resources ?? []).map((r: any) => <LifeCard key={r.id} onPress={r.route ? () => router.push(r.route as never) : undefined} label={r.title}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{r.title}</Text><Text variant="small" muted>{String(r.resourceType).replaceAll('_', ' ')}</Text></Stack><Pill label={r.visibility ?? 'linked'} tone="surfaceMuted" /></Row></LifeCard>)}
          {(d.restrictedResourceCount ?? 0) > 0 ? <LifeNotice>{(d.restrictedResourceCount)} linked resource(s) are not shown because you do not have access.</LifeNotice> : null}
          {(d.resources ?? []).length === 0 ? <LifeNotice>No linked resources yet.</LifeNotice> : null}
        </LifeSection>
        <LifeSection title="Notes">
          {(d.notes ?? []).map((n: any) => <LifeCard key={n.id}><Stack gap={2}><Text variant="small" muted>{n.visibility} · {formatDate(n.createdAt, { day: 'numeric', month: 'short' })}</Text><Text>{n.body}</Text></Stack></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><TextField label="New shared note" value={note} onChangeText={setNote} multiline /><Button size="sm" label="Save note" loading={addNote.isPending} disabled={!note.trim()} onPress={() => addNote.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        <LifeNotice>No automatic booking or purchase is made from project tasks.</LifeNotice>
        <Text variant="caption" muted color={c.muted}>Project ID: {d.id}</Text>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Celebrations ----------------------------- */
export function LifeCelebrationsScreen() {
  const toast = useToast(); const [tab, setTab] = useState<'plans' | 'templates' | 'anniversaries'>('plans');
  const [title, setTitle] = useState(''); const [date, setDate] = useState(addDaysIso(todayIso(), 14)); const [surprise, setSurprise] = useState(false); const [type, setType] = useState('anniversary'); const [templateKey, setTemplateKey] = useState('');
  const [anniversaryTitle, setAnniversaryTitle] = useState(''); const [anniversaryDate, setAnniversaryDate] = useState(todayIso()); const [anniversarySurprise, setAnniversarySurprise] = useState(true);
  const list = useQuery({ queryKey: ['life', 'celebrations'], queryFn: () => api.life.celebrations.list({}) });
  const templates = useQuery({ queryKey: ['life', 'celebrations', 'templates'], queryFn: api.life.celebrations.templates });
  const anniversaries = useQuery({ queryKey: ['life', 'anniversaries'], queryFn: api.life.celebrations.anniversaries });
  const create = useAction(async () => api.life.celebrations.create({ title: title.trim(), type, eventDate: date || null, surprise, visibility: surprise ? 'private' : 'shared' }), { invalidate: [['life', 'celebrations']], onDone: (p: any) => { setTitle(''); toast({ message: surprise ? 'Surprise plan created privately.' : 'Celebration created.', tone: 'success' }); router.push({ pathname: '/future/celebration', params: { id: p.id } }); } });
  const fromTemplate = useAction(async (key: string) => api.life.celebrations.fromTemplate({ templateKey: key, eventDate: date || null, surprise, visibility: surprise ? 'private' : 'shared' }), { invalidate: [['life', 'celebrations']], onDone: (p: any) => { toast({ message: 'Celebration created from template.', tone: 'success' }); router.push({ pathname: '/future/celebration', params: { id: p.id } }); } });
  const createAnniversary = useAction(async () => api.life.celebrations.createAnniversary({ title: anniversaryTitle.trim(), anniversaryDate: anniversaryDate || null, surprise: anniversarySurprise, visibility: anniversarySurprise ? 'private' : 'shared', reminderDaysBefore: 7, countdownEnabled: true }), { invalidate: [['life', 'anniversaries']], onDone: () => { setAnniversaryTitle(''); toast({ message: 'Anniversary plan saved.', tone: 'success' }); } });
  const deleteAnniversary = useAction((id: string) => api.life.celebrations.deleteAnniversary(id), { invalidate: [['life', 'anniversaries']] });
  const items: any[] = (list.data as any)?.items ?? []; const tpls: any[] = (templates.data as any)?.items ?? []; const anns: any[] = (anniversaries.data as any)?.items ?? [];
  return (
    <Screen title="Celebrations & Anniversaries" subtitle="Plan anniversaries, nikah, weddings, Eid, iftar, reunions and milestones — surprise plans stay completely private." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow="CELEBRATIONS" title="Gather with warmth" body="Tasks, menus, decoration notes and manual guest lists (labels and counts only). No external invitations are sent and contacts are never uploaded." art="date" variant={0} />
        <Row wrap gap={space.xs}><Chip label={`Celebrations (${items.length})`} selected={tab === 'plans'} onPress={() => setTab('plans')} /><Chip label={`Templates (${tpls.length})`} selected={tab === 'templates'} onPress={() => setTab('templates')} /><Chip label={`Anniversaries (${anns.length})`} selected={tab === 'anniversaries'} onPress={() => setTab('anniversaries')} /></Row>
        {tab === 'plans' ? (
          <>
            <LifeCard><Stack gap={space.sm}>
              <Text variant="cardTitle">Plan a celebration</Text>
              <TextField label="What are you celebrating?" value={title} onChangeText={setTitle} placeholder="Eid family gathering" />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} /></View><View style={{ flex: 1 }}><Select label="Type" value={type} onChange={setType} options={[{ value: 'anniversary', label: 'Anniversary' }, { value: 'nikah', label: 'Nikah' }, { value: 'wedding', label: 'Wedding' }, { value: 'eid', label: 'Eid' }, { value: 'iftar', label: 'Iftar' }, { value: 'family_reunion', label: 'Family reunion' }, { value: 'birthday', label: 'Birthday' }, { value: 'personal_milestone', label: 'Milestone' }, { value: 'custom', label: 'Custom' }]} /></View></Row>
              <Toggle label="Surprise for my spouse" hint="Forced private to you. Never shown in shared dashboards, notifications, realtime events or exports for your spouse." value={surprise} onChange={setSurprise} />
              <Button label="Create celebration" loading={create.isPending} disabled={!title.trim() || (!surprise && title.toLowerCase() === 'secret')} onPress={() => create.mutate(undefined as never)} />
            </Stack></LifeCard>
            <LifeSection title={`Your celebrations (${items.length})`}>
              {items.length === 0 ? <LifeNotice>No celebrations yet.</LifeNotice> : items.map((ce: any) => (
                <LifeCard key={ce.id} onPress={() => router.push({ pathname: '/future/celebration', params: { id: ce.id } } as never)} label={`Open celebration ${ce.title}`}>
                  <Stack gap={4}><Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{ce.title}</Text><Pill label={String(ce.type).replaceAll('_', ' ')} tone="primarySoft" />{ce.surprise ? <Pill label="Surprise · private" tone="rewardSoft" /> : <Pill label={ce.visibility} tone="surfaceMuted" />}</Row><Text variant="small" muted>{ce.eventDate ? `${ce.eventDate}${ce.daysUntil !== null ? ` · ${ce.daysUntil >= 0 ? `${ce.daysUntil} days to go` : `${Math.abs(ce.daysUntil)} days ago`}` : ''}` : 'Date flexible'} · {ce.status}</Text></Stack>
                </LifeCard>
              ))}
            </LifeSection>
          </>
        ) : null}
        {tab === 'templates' ? (
          <LifeSection title="Original celebration templates" subtitle="Suggested tasks, menu and decoration notes. Review and customize freely.">
            <TextField label="Event date for new plans (YYYY-MM-DD)" value={date} onChangeText={setDate} />
            <Toggle label="Create as surprise (private)" value={surprise} onChange={setSurprise} />
            {tpls.map((t: any) => <LifeCard key={t.key}><Stack gap={4}><Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{t.title}</Text><Pill label={String(t.category ?? t.type ?? '').replaceAll('_', ' ')} tone="surfaceMuted" /></Row><Text variant="small" muted>{t.description}</Text><Row wrap gap={space.xs}><Button size="sm" variant={templateKey === t.key ? 'primary' : 'secondary'} label={templateKey === t.key ? 'Selected' : 'Choose'} onPress={() => setTemplateKey(t.key)} /><Button size="sm" label="Use template" loading={fromTemplate.isPending} onPress={() => fromTemplate.mutate(t.key)} /></Row></Stack></LifeCard>)}
          </LifeSection>
        ) : null}
        {tab === 'anniversaries' ? (
          <>
            <LifeCard><Stack gap={space.sm}>
              <Text variant="cardTitle">Anniversary plan & countdown</Text>
              <TextField label="Title" value={anniversaryTitle} onChangeText={setAnniversaryTitle} placeholder="Our anniversary dinner" />
              <TextField label="Anniversary date (YYYY-MM-DD)" value={anniversaryDate} onChangeText={setAnniversaryDate} />
              <Toggle label="Keep as a private surprise" hint="Private anniversary plans and their reminders are visible only to you." value={anniversarySurprise} onChange={setAnniversarySurprise} />
              <Button label="Save anniversary plan" loading={createAnniversary.isPending} disabled={!anniversaryTitle.trim()} onPress={() => createAnniversary.mutate(undefined as never)} />
            </Stack></LifeCard>
            <LifeSection title={`Saved anniversaries (${anns.length})`}>
              {anns.length === 0 ? <LifeNotice>No anniversary plans yet.</LifeNotice> : anns.map((a: any) => (
                <LifeCard key={a.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{a.title}</Text>{a.surprise ? <Pill label="Surprise · private" tone="rewardSoft" /> : <Pill label={a.visibility} tone="surfaceMuted" />}</Row><Text variant="small" muted>{a.anniversaryDate ?? 'No date'}{a.daysUntil !== undefined && a.daysUntil !== null ? ` · ${a.daysUntil} days` : ''}</Text><Row wrap gap={space.xs}><Button size="sm" variant="tertiary" label="Remove" onPress={() => deleteAnniversary.mutate(a.id)} /></Row></Stack></LifeCard>
              ))}
            </LifeSection>
          </>
        ) : null}
        <LifeNotice tone="privacy">Surprise celebration and anniversary plans are never included in shared dashboards, notifications, realtime events, search results or exports for your spouse.</LifeNotice>
        <Button variant="secondary" label="Gift ideas" onPress={() => router.push('/future/gifts')} />
      </Stack>
    </Screen>
  );
}

export function LifeCelebrationDetailScreen() {
  const toast = useToast(); const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const [taskTitle, setTaskTitle] = useState(''); const [guestName, setGuestName] = useState(''); const [menu, setMenu] = useState('');
  const q = useQuery({ queryKey: ['life', 'celebration', id], queryFn: () => api.life.celebrations.get(id), enabled: Boolean(id) });
  const addTask = useAction(async () => api.life.celebrations.addTask(id, { title: taskTitle.trim() }), { invalidate: [['life', 'celebration', id]], onDone: () => { setTaskTitle(''); toast({ message: 'Task added.', tone: 'success' }); } });
  const completeTask = useAction((taskId: string) => api.life.celebrations.updateTask(id, taskId, { status: 'done' }), { invalidate: [['life', 'celebration', id]] });
  const addGuest = useAction(async () => api.life.celebrations.addGuest(id, { name: guestName.trim(), rsvp: 'invited' }), { invalidate: [['life', 'celebration', id]], onDone: () => { setGuestName(''); toast({ message: 'Guest label saved. No invitation was sent.', tone: 'success' }); } });
  const updateGuest = useAction((arg: { guestId: string; rsvp: string }) => api.life.celebrations.updateGuest(id, arg.guestId, { rsvp: arg.rsvp }), { invalidate: [['life', 'celebration', id]] });
  const deleteGuest = useAction((guestId: string) => api.life.celebrations.removeGuest(id, guestId), { invalidate: [['life', 'celebration', id]] });
  const saveMenu = useAction(async () => api.life.celebrations.update(id, { menuNotes: menu.trim() }), { invalidate: [['life', 'celebration', id]], onDone: () => toast({ message: 'Menu notes saved.', tone: 'success' }) });
  const updateStatus = useAction((status: string) => api.life.celebrations.update(id, { status }), { invalidate: [['life', 'celebration', id]], onDone: () => toast({ message: 'Status updated.', tone: 'success' }) });
  const addCalendar = useAction(async () => {
    const base = Date.parse(`${q.data?.eventDate ?? todayIso()}T18:00:00Z`);
    return api.life.celebrations.addCalendarEvent(id, { startAt: base, endAt: base + 2 * 3600_000 });
  }, { invalidate: [['life', 'celebration', id], ['life', 'events']], onDone: () => toast({ message: 'Added to calendar. Surprise plans create a private event only.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data;
  return (
    <Screen title={d.title} subtitle={`${String(d.type).replaceAll('_', ' ')} · ${d.status}`} onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow={d.surprise ? 'PRIVATE SURPRISE PLAN' : 'CELEBRATION PLAN'} title={d.title} body={d.eventDate ? formatDate(d.eventDate, { weekday: 'long', day: 'numeric', month: 'long' }) : 'Date flexible'} art="date" variant={2}>
          <Row wrap gap={space.xs}>{d.surprise ? <Pill label="Surprise · visible only to you" tone="rewardSoft" /> : <Pill label={d.visibility} tone="surfaceMuted" />}</Row>
        </LifeHero>
        <LifeCard><Stack gap={space.xs}>
          <Text variant="small" muted>{d.locationLabel ?? 'Location not set'}{d.startTime ? ` · ${d.startTime}${d.endTime ? `–${d.endTime}` : ''}` : ''}</Text>
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="secondary" label="Mark confirmed" onPress={() => updateStatus.mutate('confirmed')} />
            <Button size="sm" variant="secondary" label="Mark completed" onPress={() => updateStatus.mutate('completed')} />
            <Button size="sm" label="Add to calendar" loading={addCalendar.isPending} onPress={() => addCalendar.mutate(undefined as never)} />
          </Row>
        </Stack></LifeCard>
        <LifeSection title={`Tasks (${(d.tasks ?? []).length})`}>
          {(d.tasks ?? []).map((t: any) => <LifeCard key={t.id}><Row align="center" style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{t.title}</Text><Text variant="small" muted>{t.stage ? `${t.stage} · ` : ''}{t.dueDate ?? 'no due date'}</Text></Stack>{t.status !== 'done' ? <Button size="sm" variant="secondary" label="Complete" onPress={() => completeTask.mutate(t.id)} /> : <Pill label="Done" tone="successSoft" />}</Row></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><TextField label="New preparation task" value={taskTitle} onChangeText={setTaskTitle} /><Button size="sm" label="Add task" loading={addTask.isPending} disabled={!taskTitle.trim()} onPress={() => addTask.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title={`Guest list (${(d.guests ?? []).length})`} subtitle="Manual records only — no invitations are sent and contacts are never uploaded.">
          {(d.guests ?? []).map((g: any) => (
            <LifeCard key={g.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{g.name}</Text><Pill label={g.rsvp} tone={g.rsvp === 'accepted' ? 'successSoft' : g.rsvp === 'declined' ? 'surfaceMuted' : 'primarySoft'} /></Row>{(g.relationship || g.dietaryNote) ? <Text variant="small" muted>{[g.relationship, g.dietaryNote].filter(Boolean).join(' · ')}</Text> : null}<Row wrap gap={space.xs}><Button size="sm" variant="tertiary" label="Accepted" onPress={() => updateGuest.mutate({ guestId: g.id, rsvp: 'accepted' })} /><Button size="sm" variant="tertiary" label="Declined" onPress={() => updateGuest.mutate({ guestId: g.id, rsvp: 'declined' })} /><Button size="sm" variant="tertiary" label="Remove" onPress={() => deleteGuest.mutate(g.id)} /></Row></Stack></LifeCard>
          ))}
          <LifeCard><Stack gap={space.xs}><TextField label="Add guest label" value={guestName} onChangeText={setGuestName} placeholder="Aunt Maryam" /><Button size="sm" label="Add guest" loading={addGuest.isPending} disabled={!guestName.trim()} onPress={() => addGuest.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title="Menu and decoration notes">
          <TextField label="Menu notes" value={menu || (d.menuNotes ?? '')} onChangeText={setMenu} multiline placeholder="Dates, water, biryani…" />
          <Button size="sm" variant="secondary" label="Save menu notes" loading={saveMenu.isPending} disabled={!menu.trim()} onPress={() => saveMenu.mutate(undefined as never)} />
          {d.decorationNotes ? <LifeNotice>{d.decorationNotes}</LifeNotice> : null}
          {d.invitationNotes ? <LifeNotice>{d.invitationNotes}</LifeNotice> : null}
        </LifeSection>
        <LifeSection title="Linked gift ideas">
          {(d.giftIdeas ?? []).length === 0 ? <LifeNotice>No gift ideas linked yet.</LifeNotice> : (d.giftIdeas ?? []).map((g: any) => <LifeCard key={g.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{g.title}</Text><Text variant="small" muted>{g.purchaseStatus} · {g.surprise ? 'Surprise · private' : g.visibility}</Text></Stack></Row></LifeCard>)}
          <Button size="sm" variant="secondary" label="Open gifts" onPress={() => router.push('/future/gifts')} />
        </LifeSection>
        <LifeNotice tone="privacy">{d.surprise ? 'This surprise plan is visible only to you. It is never included in shared dashboards, notifications, realtime events, search or exports for your spouse.' : 'Shared celebration plan — visible to you and your spouse.'}</LifeNotice>
        <LifeNotice>{d.integrationNote}</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Gifts ------------------------------------ */
export function LifeGiftsScreen() {
  const toast = useToast(); const [title, setTitle] = useState(''); const [recipient, setRecipient] = useState(''); const [occasion, setOccasion] = useState('birthday'); const [budget, setBudget] = useState(''); const [surprise, setSurprise] = useState(false);
  const q = useQuery({ queryKey: ['life', 'gifts'], queryFn: () => api.life.gifts.list({}) });
  const create = useAction(async () => api.life.gifts.create({ title: title.trim(), recipientKind: 'family', recipientLabel: recipient.trim() || null, occasion, estimatedBudgetMinor: budget.trim() ? minor(budget) : null, surprise, visibility: surprise ? 'private' : 'shared' }), { invalidate: [['life', 'gifts']], onDone: () => { setTitle(''); setRecipient(''); setBudget(''); toast({ message: surprise ? 'Surprise gift saved privately.' : 'Gift idea saved.', tone: 'success' }); } });
  const update = useAction((arg: { id: string; body: Record<string, unknown> }) => api.life.gifts.update(arg.id, arg.body), { invalidate: [['life', 'gifts']], onDone: () => toast({ message: 'Gift updated.', tone: 'success' }) });
  const remove = useAction((id: string) => api.life.gifts.remove(id), { invalidate: [['life', 'gifts']] });
  const savePlan = useAction((id: string) => api.life.gifts.createPlan({ giftIdeaId: id, status: 'planned', plannedDate: null }), { invalidate: [['life', 'gifts']], onDone: () => toast({ message: 'Gift plan saved. Nothing is purchased automatically.', tone: 'success' }) });
  const items: any[] = (q.data as any)?.items ?? []; const plans: any[] = (q.data as any)?.plans ?? [];
  return (
    <Screen title="Gift Ideas & Plans" subtitle="Private surprise gifts, budgets, wrapping reminders — no automatic purchases." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow="GIFTS" title="Thoughtful, not rushed" body="Save ideas for your spouse, family and friends. Surprise gifts stay visible only to their creator." art="date" variant={1} />
        <LifeCard><Stack gap={space.sm}>
          <Text variant="cardTitle">Save a gift idea</Text>
          <TextField label="Gift title" value={title} onChangeText={setTitle} placeholder="A cozy reading lamp" />
          <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="For whom (label only)" value={recipient} onChangeText={setRecipient} placeholder="Mum, spouse…" /></View><View style={{ flex: 1 }}><Select label="Occasion" value={occasion} onChange={setOccasion} options={[{ value: 'anniversary', label: 'Anniversary' }, { value: 'birthday', label: 'Birthday' }, { value: 'eid', label: 'Eid' }, { value: 'wedding', label: 'Wedding' }, { value: 'graduation', label: 'Graduation' }, { value: 'thank_you', label: 'Thank you' }, { value: 'just_because', label: 'Just because' }, { value: 'custom', label: 'Custom' }]} /></View></Row>
          <TextField label="Estimated budget (optional, e.g. 45.00)" value={budget} onChangeText={setBudget} />
          <Toggle label="Private surprise gift" hint="Never shown to your spouse in lists, dashboards or notifications." value={surprise} onChange={setSurprise} />
          <Button label="Save gift idea" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
        </Stack></LifeCard>
        <LifeSection title={`Gift ideas (${items.length})`}>
          {items.length === 0 ? <LifeNotice>No gift ideas saved yet.</LifeNotice> : items.map((g: any) => (
            <LifeCard key={g.id}><Stack gap={4}>
              <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{g.title}</Text><Pill label={g.purchaseStatus} tone="primarySoft" />{g.surprise ? <Pill label="Surprise · private" tone="rewardSoft" /> : <Pill label={g.visibility} tone="surfaceMuted" />}</Row>
              <Text variant="small" muted>{g.recipientLabel ?? 'Someone special'} · {String(g.occasion).replaceAll('_', ' ')} · {g.estimatedBudgetMinor !== null && g.estimatedBudgetMinor !== undefined ? `${g.currency ?? ''} ${(g.estimatedBudgetMinor / 100).toFixed(2)}` : 'no budget'}</Text>
              <Row wrap gap={space.xs}>
                <Button size="sm" variant="secondary" label="Mark considered" onPress={() => update.mutate({ id: g.id, body: { purchaseStatus: 'considered' } })} />
                <Button size="sm" variant="secondary" label="Mark purchased" onPress={() => update.mutate({ id: g.id, body: { purchaseStatus: 'purchased' } })} />
                <Button size="sm" variant="tertiary" label="Wrapped" onPress={() => update.mutate({ id: g.id, body: { purchaseStatus: 'wrapped', wrappingDone: true } })} />
                <Button size="sm" variant="tertiary" label="Plan wrapping" onPress={() => savePlan.mutate(g.id)} />
                <Button size="sm" variant="tertiary" label="Delete" onPress={() => remove.mutate(g.id)} />
              </Row>
            </Stack></LifeCard>
          ))}
        </LifeSection>
        {plans.length ? <LifeSection title="Gift plans">{plans.map((p: any) => <LifeCard key={p.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{String(p.status)}</Text><Text variant="small" muted>{p.plannedDate ?? 'Date flexible'} · {p.visibility}{p.surprise ? ' · surprise' : ''}</Text></Stack></Row></LifeCard>)}</LifeSection> : null}
        <LifeNotice tone="privacy">Private surprise gifts are visible only to their creator. Shared gift lists never reveal who added a surprise or the receiver's details to the other spouse.</LifeNotice>
        <LifeNotice>NOOR Together never purchases, orders, pays for or ships gifts.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Emergency --------------------------------- */
export function LifeEmergencyScreen() {
  const toast = useToast(); const [contactName, setContactName] = useState(''); const [contactNote, setContactNote] = useState(''); const [contactVisibility, setContactVisibility] = useState<'private' | 'shared'>('private');
  const [recordTitle, setRecordTitle] = useState(''); const [recordKind, setRecordKind] = useState('service_provider'); const [instructions, setInstructions] = useState(''); const [recordVisibility, setRecordVisibility] = useState<'private' | 'shared'>('private');
  const q = useQuery({ queryKey: ['life', 'emergency'], queryFn: api.life.emergency.get });
  const addContact = useAction(async () => api.life.emergency.createContact({ name: contactName.trim(), contactNote: contactNote.trim() || null, visibility: contactVisibility }), { invalidate: [['life', 'emergency']], onDone: () => { setContactName(''); setContactNote(''); toast({ message: 'Emergency contact saved.', tone: 'success' }); } });
  const deleteContact = useAction((id: string) => api.life.emergency.deleteContact(id), { invalidate: [['life', 'emergency']] });
  const addRecord = useAction(async () => api.life.emergency.createRecord({ title: recordTitle.trim(), kind: recordKind, instructions: instructions.trim() || null, visibility: recordVisibility, offlineAvailable: true }), { invalidate: [['life', 'emergency']], onDone: () => { setRecordTitle(''); setInstructions(''); toast({ message: 'Reference record saved.', tone: 'success' }); } });
  const deleteRecord = useAction((id: string) => api.life.emergency.deleteRecord(id), { invalidate: [['life', 'emergency']] });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data;
  return (
    <Screen title="Emergency & Household Reference" subtitle="Optional private-by-default contacts, service providers, insurance references and instructions." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="EMERGENCY REFERENCE" title="Calm reference when it matters" body="Store only what you choose. Avoid unnecessary medical or financial details. This is not an emergency response service." art="household" variant={2} />
        <LifeNotice tone="gentle">{d.notice}</LifeNotice>
        <LifeSection title={`Emergency contacts (${(d.contacts ?? []).length})`}>
          {(d.contacts ?? []).map((ct: any) => (
            <LifeCard key={ct.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{ct.name}</Text><Pill label={ct.visibility} tone={ct.visibility === 'shared' ? 'primarySoft' : 'surfaceMuted'} />{ct.mine ? <Pill label="Yours" tone="surfaceMuted" /> : null}</Row>{ct.relationship || ct.contactNote ? <Text variant="small" muted>{[ct.relationship, ct.contactNote].filter(Boolean).join(' · ')}</Text> : null}{ct.mine ? <Button size="sm" variant="tertiary" label="Delete" onPress={() => deleteContact.mutate(ct.id)} /> : null}</Stack></LifeCard>
          ))}
          <LifeCard><Stack gap={space.xs}>
            <TextField label="Contact name / relationship" value={contactName} onChangeText={setContactName} placeholder="Neighbour — Dr. Ahmed" />
            <TextField label="Contact note (private) — optional" value={contactNote} onChangeText={setContactNote} placeholder="Phone or how to reach them" />
            <Toggle label="Share this contact with my spouse" value={contactVisibility === 'shared'} onChange={(v) => setContactVisibility(v ? 'shared' : 'private')} />
            <Button size="sm" label="Save contact" loading={addContact.isPending} disabled={!contactName.trim()} onPress={() => addContact.mutate(undefined as never)} />
          </Stack></LifeCard>
        </LifeSection>
        <LifeSection title={`Reference records & instructions (${(d.records ?? []).length})`}>
          {(d.records ?? []).map((r: any) => (
            <LifeCard key={r.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{r.title}</Text><Pill label={String(r.kind).replaceAll('_', ' ')} tone="surfaceMuted" /><Pill label={r.visibility} tone={r.visibility === 'shared' ? 'primarySoft' : 'surfaceMuted'} /></Row>{r.providerName ? <Text variant="small" muted>{r.providerName}{r.referenceNote ? ` · ${r.referenceNote}` : ''}</Text> : null}{r.instructions ? <Text variant="small">{r.instructions}</Text> : null}{r.mine ? <Button size="sm" variant="tertiary" label="Delete" onPress={() => deleteRecord.mutate(r.id)} /> : null}</Stack></LifeCard>
          ))}
          <LifeCard><Stack gap={space.xs}>
            <TextField label="Title" value={recordTitle} onChangeText={setRecordTitle} placeholder="Home insurance policy" />
            <Select label="Kind" value={recordKind} onChange={setRecordKind} options={[{ value: 'service_provider', label: 'Service provider' }, { value: 'household_contact', label: 'Household contact' }, { value: 'insurance_reference', label: 'Insurance reference' }, { value: 'instruction', label: 'Instruction' }, { value: 'document_location', label: 'Document location' }, { value: 'other', label: 'Other' }]} />
            <TextField label="Instructions or reference — optional" value={instructions} onChangeText={setInstructions} multiline placeholder="Where to find the policy number" />
            <Toggle label="Share with my spouse" value={recordVisibility === 'shared'} onChange={(v) => setRecordVisibility(v ? 'shared' : 'private')} />
            <Button size="sm" label="Save reference record" loading={addRecord.isPending} disabled={!recordTitle.trim()} onPress={() => addRecord.mutate(undefined as never)} />
          </Stack></LifeCard>
        </LifeSection>
        <LifeNotice tone="privacy">{d.offlineNote}</LifeNotice>
        <Button variant="secondary" label="Open Family Organizer" onPress={() => router.push('/future/family-organizer')} />
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Family Organizer ------------------------- */
export function LifeFamilyOrganizerScreen() {
  const q = useQuery({ queryKey: ['life', 'family', 'organizer'], queryFn: api.life.familyOrganizer });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data;
  const sections: Array<[string, string, any[], (x: any) => string, (x: any) => string]> = [
    ['Upcoming family dates', 'Occasions and yearly dates visible to you.', d.upcomingDates ?? [], (x) => x.title, (x) => `${x.nextDate} · ${x.occasion_type} · ${x.visibility}`],
    ['Shared caregiving tasks', 'Shared tasks only; no scores or rankings.', d.sharedCaregivingTasks ?? [], (x) => x.title, (x) => `${x.dueDate ?? 'No date'} · ${x.status}`],
    ['Family projects', 'Authorized family-focused projects.', d.familyProjects ?? [], (x) => x.title, (x) => `${String(x.category).replaceAll('_', ' ')} · ${x.status}`],
    ['Family travel', 'Shared trips only.', d.familyTravel ?? [], (x) => x.title, (x) => `${x.start_date ?? 'Flexible'}${x.end_date ? ` → ${x.end_date}` : ''} · ${x.status}`],
    ['Gift planning', 'Shared gifts and anything you created.', d.giftPlanning ?? [], (x) => x.title, (x) => `${x.recipientLabel ?? 'Someone special'} · ${x.purchaseStatus}`],
  ];
  return (
    <Screen title="Family Organizer" subtitle="Important dates, visits, shared caregiving, family projects, travel and gift planning." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="document" eyebrow="FAMILY ORGANIZER" title="The people we care for" body="A focused extension of the existing family organizer: contacts, occasions, visits, shared caregiving tasks, family projects, travel and gifts." art="date" variant={3} />
        {sections.map(([title, subtitle, items, primary, secondary]) => (
          <LifeSection key={title} title={title} subtitle={subtitle}>
            {items.length === 0 ? <LifeNotice>Nothing here yet.</LifeNotice> : items.map((x: any) => <LifeCard key={x.id}><Stack gap={2}><Text weight="semibold">{primary(x)}</Text><Text variant="small" muted>{secondary(x)}</Text></Stack></LifeCard>)}
          </LifeSection>
        ))}
        <LifeSection title="Family contacts">
          {(d.contacts ?? []).length === 0 ? <LifeNotice>No family contacts yet.</LifeNotice> : (d.contacts ?? []).map((ct: any) => <LifeCard key={ct.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{ct.name}</Text><Text variant="small" muted>{ct.relationship ?? 'Family'}{ct.birthDate ? ` · born ${ct.birthDate}` : ''}</Text></Stack><Pill label={ct.visibility} tone="surfaceMuted" /></Row></LifeCard>)}
        </LifeSection>
        {(d.sharedEmergencyContacts ?? []).length ? <LifeSection title="Shared emergency contacts">{(d.sharedEmergencyContacts ?? []).map((e: any) => <LifeCard key={e.id}><Text weight="semibold">{e.name}</Text><Text variant="small" muted>{e.relationship ?? ''}{e.contactNote ? ` · ${e.contactNote}` : ''}</Text></LifeCard>)}</LifeSection> : null}
        <LifeNotice tone="privacy">{d.notice}</LifeNotice>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Open family details" onPress={() => router.push('/future/family')} /><Button size="sm" variant="tertiary" label="Emergency reference" onPress={() => router.push('/future/emergency')} /><Button size="sm" variant="tertiary" label="Gifts" onPress={() => router.push('/future/gifts')} /></Row>
      </Stack>
    </Screen>
  );
}
