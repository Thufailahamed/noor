/** Shared tasks, household responsibilities, routines, inventory and maintenance. */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Dialog, Icon, IconButton, Pill, Row, Screen, Segmented, Select, Stack, Surface, Text, TextField, Toggle, useTheme, OurLifeArt } from '@noor-together/ui';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe, useOffline } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, moneyInputMinor, shortDay, todayIso, useLifeColors } from './shared';

const CURRENCIES = ['USD', 'AED', 'SAR', 'GBP', 'EUR', 'LKR', 'INR', 'PKR', 'MYR', 'IDR', 'CAD', 'AUD', 'SGD'].map((c) => ({ value: c, label: c }));

export function LifeTasksScreen() {
  const me = useMe().data;
  const c = useLifeColors('task');
  const { colors } = useTheme();
  const partner = me?.couple?.partner;
  const [view, setView] = useState<'today' | 'upcoming' | 'all' | 'completed' | 'board'>('all');
  const [category, setCategory] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [scope, setScope] = useState<'shared' | 'personal'>('shared');
  const [priority, setPriority] = useState<'low' | 'normal' | 'high'>('normal');
  const [dueDate, setDueDate] = useState('');
  const [assignee, setAssignee] = useState('');
  const [checklistText, setChecklistText] = useState('');
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [subtaskTitle, setSubtaskTitle] = useState('');
  const tasks = useQuery({ queryKey: ['life', 'tasks', view, category], queryFn: () => api.life.tasks.list({ view, category: category || undefined, limit: 80 }) });
  const categories = useQuery({ queryKey: ['life', 'task-categories'], queryFn: api.life.taskCategories });
  const create = useAction(async () => api.life.tasks.create({
    title: title.trim(), notes: notes.trim() || null, scope, visibility: scope === 'personal' ? 'private' : 'shared', priority,
    dueDate: dueDate.trim() || null, assigneeId: assignee || null, category: category || 'general',
    checklist: checklistText.split('\n').map((x) => x.trim()).filter(Boolean),
  }), { invalidate: [['life']], onDone: () => { setTitle(''); setNotes(''); setDueDate(''); setAssignee(''); setChecklistText(''); setFormOpen(false); } });
  const update = useAction(async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.life.tasks.update(id, patch), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.tasks.remove(id), { invalidate: [['life']] });
  const assign = useAction(async ({ id, toUserId }: { id: string; toUserId: string }) => api.life.tasks.assign(id, { toUserId }), { invalidate: [['life']] });
  const respond = useAction(async ({ id, response }: { id: string; response: 'accepted' | 'declined' }) => api.life.tasks.respondAssignment(id, { response }), { invalidate: [['life']] });
  const addSubtask = useAction(async (taskId: string) => { await api.life.tasks.addSubtask(taskId, { title: subtaskTitle.trim() }); setSubtaskTitle(''); }, { invalidate: [['life']] });
  const toggleSubtask = useAction(async ({ taskId, subtaskId, done }: { taskId: string; subtaskId: string; done: boolean }) => api.life.tasks.updateSubtask(taskId, subtaskId, { done }), { invalidate: [['life']] });
  if (tasks.isLoading) return <LifeLoading />;
  if (tasks.isError || !tasks.data) return <LifeError message={errorText(tasks.error)} onRetry={() => void tasks.refetch()} />;
  const items = tasks.data.items;
  const boardColumns: Array<{ key: 'open' | 'in_progress' | 'done'; label: string }> = [{ key: 'open', label: 'Open' }, { key: 'in_progress', label: 'In progress' }, { key: 'done', label: 'Done' }];

  return (
    <Screen title="Shared Tasks" subtitle="Collaborate and assign by agreement — never automatically." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="task" eyebrow="TOGETHER" title="Things we carry together" body="Personal tasks stay private. Shared tasks are visible to you both. Assigning your spouse always asks them first." art="planning" variant={1}>
          <Row wrap gap={space.xs}><Pill label={`${tasks.data.counts.open} open`} tone="primarySoft" icon="checkbox-outline" /><Pill label={`${tasks.data.counts.completed} completed`} tone="successSoft" icon="checkmark-done-outline" /><Button size="sm" label={formOpen ? 'Close' : 'New task'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} /></Row>
        </LifeHero>
        <LifeNotice>No responsibility is assigned by gender and there are no performance scores. Declining or suggesting another arrangement is always okay.</LifeNotice>
        <Segmented value={view} onChange={setView} label="Task view" options={[{ value: 'today', label: 'Today' }, { value: 'upcoming', label: 'Upcoming' }, { value: 'all', label: 'All' }, { value: 'completed', label: 'Done' }, { value: 'board', label: 'Board' }]} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label="All categories" selected={!category} onPress={() => setCategory('')} />
          {(categories.data?.items ?? []).map((cat) => <Chip key={cat.key} label={cat.name} selected={category === cat.key} onPress={() => setCategory(cat.key)} />)}
        </ScrollView>

        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">New task</Text>
              <TextField label="Task" value={title} onChangeText={setTitle} placeholder="Buy flowers, book a viewing…" maxLength={160} />
              <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={1000} />
              <Segmented value={scope} onChange={(v) => { setScope(v); if (v === 'personal') setAssignee(''); }} label="Scope" options={[{ value: 'shared', label: 'Shared', icon: 'people-outline' }, { value: 'personal', label: 'Personal', icon: 'lock-closed-outline' }]} />
              <Select label="Priority" value={priority} onChange={setPriority} options={[{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }]} />
              <TextField label="Due date (optional YYYY-MM-DD)" value={dueDate} onChangeText={setDueDate} placeholder={todayIso()} />
              {scope === 'shared' && partner ? <Select label="Ask to assign" value={assignee} onChange={setAssignee} options={[{ value: '', label: 'Unassigned' }, { value: me!.user.id, label: 'Me' }, { value: partner.id, label: `${partner.displayName ?? 'Spouse'} (asks for acceptance)` }]} /> : null}
              <TextField label="Checklist (one per line, optional)" value={checklistText} onChangeText={setChecklistText} multiline placeholder={'Choose colours\nWrite a card'} />
              <Button label="Save task" icon="checkbox-outline" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}

        {view === 'board' ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: space.xs }}>
            {boardColumns.map((col) => (
              <View key={col.key} style={[styles.column, { backgroundColor: colors.surfaceMuted }]}>
                <Text variant="label" color={c.pal.primary}>{col.label.toUpperCase()} ({items.filter((t) => t.status === col.key).length})</Text>
                {items.filter((t) => t.status === col.key).map((task) => <TaskCard key={task.id} task={task} meId={me?.user.id ?? ''} partnerId={partner?.id} onToggle={() => update.mutate({ id: task.id, patch: { status: task.status === 'done' ? 'open' : 'done' } })} onAssign={(to) => assign.mutate({ id: task.id, toUserId: to })} onRespond={(response) => respond.mutate({ id: task.pendingAssignment!.id, response })} onDelete={() => remove.mutate(task.id)} />)}
              </View>
            ))}
          </ScrollView>
        ) : items.length === 0 ? (
          <LifeNotice>{view === 'completed' ? 'Nothing completed yet — no rush.' : 'No tasks in this view. Add one when it helps.'}</LifeNotice>
        ) : (
          <Stack gap={space.sm}>
            {items.map((task) => (
              <View key={task.id}>
                <TaskCard task={task} meId={me?.user.id ?? ''} partnerId={partner?.id} expanded={openTask === task.id} onToggle={() => update.mutate({ id: task.id, patch: { status: task.status === 'done' ? 'open' : 'done' } })} onAssign={(to) => assign.mutate({ id: task.id, toUserId: to })} onRespond={(response) => respond.mutate({ id: task.pendingAssignment!.id, response })} onDelete={() => remove.mutate(task.id)} onExpand={() => setOpenTask(openTask === task.id ? null : task.id)} />
                {openTask === task.id ? (
                  <View style={{ paddingHorizontal: space.sm, paddingTop: space.xs, gap: space.xs }}>
                    {task.checklist.map((item) => (
                      <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} accessibilityLabel={item.title} onPress={() => toggleSubtask.mutate({ taskId: task.id, subtaskId: item.id, done: !item.done })} style={styles.checkRow}>
                        <View style={[styles.check, { borderColor: item.done ? c.pal.primary : c.line, backgroundColor: item.done ? c.pal.primary : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}</View>
                        <Text variant="small" style={{ textDecorationLine: item.done ? 'line-through' : 'none', flex: 1 }} color={item.done ? c.muted : undefined}>{item.title}</Text>
                      </Pressable>
                    ))}
                    <Row gap={space.xs}>
                      <View style={{ flex: 1 }}><TextField label="Add a checklist item" value={subtaskTitle} onChangeText={setSubtaskTitle} /></View>
                      <Button size="sm" variant="secondary" label="Add" disabled={!subtaskTitle.trim()} onPress={() => addSubtask.mutate(task.id)} />
                    </Row>
                    {task.notes ? <Text variant="small" muted>{task.notes}</Text> : null}
                    <Text variant="caption" muted>{task.commentsCount} comment{task.commentsCount === 1 ? '' : 's'} · version {task.version}</Text>
                  </View>
                ) : null}
              </View>
            ))}
          </Stack>
        )}
      </Stack>
    </Screen>
  );
}

function TaskCard({ task, meId, partnerId, expanded, onToggle, onAssign, onRespond, onDelete, onExpand }: {
  task: Awaited<ReturnType<typeof api.life.tasks.list>>['items'][number]; meId: string; partnerId?: string; expanded?: boolean;
  onToggle: () => void; onAssign: (toUserId: string) => void; onRespond: (response: 'accepted' | 'declined') => void; onDelete: () => void; onExpand?: () => void;
}) {
  const c = useLifeColors('task');
  const done = task.status === 'done';
  const pending = task.pendingAssignment;
  const incoming = pending && pending.toUserId === meId;
  const outgoing = pending && pending.toUserId !== meId;
  const assigneeName = task.assigneeId === meId ? 'You' : task.assigneeId ? 'Spouse' : 'Unassigned';
  return (
    <LifeCard onPress={onExpand} label={`${task.title}${done ? ', completed' : ''}`}>
      <Stack gap={space.xs}>
        <Row gap={space.sm} align="flex-start">
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: done }} accessibilityLabel={`Mark ${task.title} ${done ? 'not done' : 'done'}`} onPress={onToggle} hitSlop={10} style={[styles.check, { borderColor: done ? c.pal.primary : c.line, backgroundColor: done ? c.pal.primary : 'transparent', marginTop: 2 }]}>
            {done ? <Icon name="checkmark" size={14} color="#FFFFFF" /> : null}
          </Pressable>
          <Stack gap={2} style={{ flex: 1 }}>
            <Text weight="semibold" color={done ? c.muted : undefined} style={{ textDecorationLine: done ? 'line-through' : 'none' }}>{task.title}</Text>
            <Row wrap gap={4}>
              <Pill label={task.priority} tone={task.priority === 'high' ? 'dangerSoft' : 'surfaceMuted'} />
              <Pill label={task.scope === 'shared' ? 'Shared' : 'Personal'} tone={task.scope === 'shared' ? 'primarySoft' : 'surfaceMuted'} icon={task.scope === 'shared' ? 'people-outline' : 'lock-closed-outline'} />
              {task.dueDate ? <Pill label={`Due ${shortDay(task.dueDate)}`} tone="surfaceMuted" icon="calendar-outline" /> : null}
            </Row>
            <Text variant="caption" muted>{task.category.replaceAll('_', ' ')} · {assigneeName}{task.checklist.length ? ` · ${task.checklist.filter((x) => x.done).length}/${task.checklist.length} steps` : ''}</Text>
          </Stack>
          {!done && task.scope === 'shared' && partnerId ? <IconButton size={34} icon="person-add-outline" label={outgoing ? 'Assignment pending' : 'Ask spouse to take this'} onPress={() => onAssign(partnerId)} disabled={Boolean(outgoing)} /> : null}
          {task.createdBy === meId && !done ? <IconButton size={34} icon="trash-outline" label={`Delete ${task.title}`} onPress={onDelete} /> : null}
        </Row>
        {incoming && pending ? (
          <Surface tone="primarySoft" padded={false} style={{ backgroundColor: c.soft }}>
            <Stack gap={space.xs} style={{ padding: space.sm }}>
              <Text variant="small" weight="semibold">Your spouse asked: could you take this on?{pending.note ? ` “${pending.note}”` : ''}</Text>
              <Row gap={space.xs}><Button size="sm" label="Accept" onPress={() => onRespond('accepted')} /><Button size="sm" variant="secondary" label="Decline" onPress={() => onRespond('declined')} /></Row>
            </Stack>
          </Surface>
        ) : null}
        {outgoing && pending ? <Text variant="caption" muted>Waiting for your spouse to respond to the assignment request.</Text> : null}
        {expanded ? null : <Text variant="caption" color={c.pal.primary}>Tap to see checklist and notes</Text>}
      </Stack>
    </LifeCard>
  );
}

export function LifeHouseholdScreen() {
  const me = useMe().data;
  const c = useLifeColors('household');
  const partner = me?.couple?.partner;
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('cleaning');
  const [cadence, setCadence] = useState<'daily' | 'weekly' | 'biweekly' | 'monthly'>('weekly');
  const [rotation, setRotation] = useState(true);
  const [reminder, setReminder] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const responsibilities = useQuery({ queryKey: ['life', 'responsibilities'], queryFn: () => api.life.responsibilities.list() });
  const categories = useQuery({ queryKey: ['life', 'household-categories'], queryFn: api.life.householdCategories.list });
  const create = useAction(async () => api.life.responsibilities.create({
    title: title.trim(), category, cadence, rotationMode: rotation && partner ? 'alternate' : 'none',
    rotationUsers: rotation && partner ? [me!.user.id, partner.id] : [], assignedTo: me!.user.id, nextDueDate: todayIso(),
    reminderEnabled: reminder, reminderTime: '09:00',
  }), { invalidate: [['life']], onDone: () => { setTitle(''); setFormOpen(false); } });
  const complete = useAction(async (id: string) => api.life.responsibilities.complete(id, {}), { invalidate: [['life']] });
  const patch = useAction(async ({ id, body }: { id: string; body: Record<string, unknown> }) => api.life.responsibilities.update(id, body), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.responsibilities.remove(id), { invalidate: [['life']] });
  if (responsibilities.isLoading) return <LifeLoading />;
  if (responsibilities.isError || !responsibilities.data) return <LifeError message={errorText(responsibilities.error)} onRetry={() => void responsibilities.refetch()} />;
  return (
    <Screen title="Household" subtitle="Share the load kindly — no scores, no rankings, no penalties." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="HOME RHYTHM" title="Our household" body="Recurring responsibilities you can rotate, pause for a holiday and reschedule whenever life changes." art="household" variant={0}>
          <Row wrap gap={space.xs}><Button size="sm" label={formOpen ? 'Close' : 'Add responsibility'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} /><Button size="sm" variant="secondary" label="Routines" icon="repeat-outline" onPress={() => router.push('/future/routines')} /><Button size="sm" variant="tertiary" label="Inventory" onPress={() => router.push('/future/inventory')} /><Button size="sm" variant="tertiary" label="Maintenance" onPress={() => router.push('/future/maintenance')} /></Row>
        </LifeHero>
        <LifeNotice tone="gentle">Missed a responsibility? Nothing is deducted and no one is ranked. Move it, pause it, or let it go for now.</LifeNotice>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Responsibility" value={title} onChangeText={setTitle} placeholder="Clean kitchen, pay utilities, water plants…" maxLength={160} />
              <Select label="Category" value={category} onChange={setCategory} options={(categories.data?.items ?? [{ key: 'cleaning', label: 'Cleaning' }]).map((x) => ({ value: x.key, label: x.label }))} />
              <Select label="Cadence" value={cadence} onChange={setCadence} options={[{ value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'biweekly', label: 'Every two weeks' }, { value: 'monthly', label: 'Monthly' }]} />
              {partner ? <Toggle label="Rotate between us" hint="The next person is chosen after each completion — by agreement, never assumed." value={rotation} onChange={setRotation} /> : null}
              <Toggle label="Gentle reminder" value={reminder} onChange={setReminder} />
              <Button label="Save responsibility" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <LifeSection title="Responsibilities" subtitle="Tap Complete to record it and schedule the next turn.">
          {responsibilities.data.items.length === 0 ? <LifeNotice>No responsibilities yet. Add only what feels useful.</LifeNotice> : responsibilities.data.items.map((r) => (
            <LifeCard key={r.id}>
              <Stack gap={space.xs}>
                <Row gap={space.sm} align="flex-start">
                  <OurLifeArt category="household" variant={r.category.length} size={48} rounded={radius.md} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold">{r.title}</Text>
                    <Text variant="caption" muted>{r.category.replaceAll('_', ' ')} · {r.cadence}{r.nextDueDate ? ` · next ${shortDay(r.nextDueDate)}` : ''}{r.assignedTo ? ` · ${r.assignedTo === me?.user.id ? 'You' : 'Spouse'}` : ''}</Text>
                    <Row wrap gap={4}>{r.status === 'paused' ? <Pill label={`Paused${r.pausedUntil ? ` until ${shortDay(r.pausedUntil)}` : ''}`} tone="surfaceMuted" icon="pause-outline" /> : null}{r.lastCompletedAt ? <Pill label={`Last done ${formatDate(r.lastCompletedAt, { day: 'numeric', month: 'short' })}`} tone="successSoft" /> : null}{r.rotationMode !== 'none' ? <Pill label="Rotates" tone="primarySoft" icon="repeat-outline" /> : null}</Row>
                  </Stack>
                </Row>
                <Row wrap gap={space.xs}>
                  <Button size="sm" label="Complete" icon="checkmark-outline" loading={complete.isPending} onPress={() => complete.mutate(r.id)} />
                  {r.status === 'paused' ? <Button size="sm" variant="secondary" label="Resume" onPress={() => patch.mutate({ id: r.id, body: { status: 'active', pausedUntil: null } })} /> : <Button size="sm" variant="secondary" label="Pause (holiday)" onPress={() => patch.mutate({ id: r.id, body: { status: 'paused', pausedUntil: null } })} />}
                  <Button size="sm" variant="tertiary" label="Archive" onPress={() => remove.mutate(r.id)} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeRoutinesScreen() {
  const routines = useQuery({ queryKey: ['life', 'routines'], queryFn: api.life.routines.list });
  const [title, setTitle] = useState('');
  const [itemsText, setItemsText] = useState('');
  const create = useAction(async (templateKey?: string) => {
    const template = routines.data?.templates.find((t) => (t as { key?: string }).key === templateKey) as { key: string; title: string; description?: string; cadence?: string } | undefined;
    if (templateKey && template) return api.life.routines.create({ templateKey: template.key, title: template.title });
    return api.life.routines.create({ title: title.trim(), items: itemsText.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => ({ title: t })) });
  }, { invalidate: [['life']], onDone: () => { setTitle(''); setItemsText(''); } });
  const complete = useAction(async (id: string) => api.life.routines.complete(id, {}), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.routines.remove(id), { invalidate: [['life']] });
  if (routines.isLoading) return <LifeLoading />;
  if (routines.isError || !routines.data) return <LifeError message={errorText(routines.error)} onRetry={() => void routines.refetch()} />;
  const templates = (routines.data.templates as Array<{ key: string; title: string; description: string; cadence: string; items: Array<{ title: string }> }>) ?? [];
  return (
    <Screen title="Household Routines" subtitle="Optional templates you can shape, skip or ignore." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/household'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="FLEXIBLE RHYTHMS" title="Routines that fit us" body="Start from a suggestion or write your own. Completing a routine is optional and never scored." art="household" variant={2} />
        <LifeSection title="Start from a template">
          <Row wrap gap={space.sm}>
            {templates.map((tpl, i) => (
              <LifeCard key={tpl.key} style={{ width: '47.5%' }} label={`Add ${tpl.title}`} onPress={() => create.mutate(tpl.key)}>
                <Stack gap={4}><OurLifeArt category="household" variant={i} width="100%" height={68} rounded={radius.md} /><Text weight="semibold">{tpl.title}</Text><Text variant="caption" muted>{tpl.items.map((x) => x.title).slice(0, 3).join(' · ')}</Text></Stack>
              </LifeCard>
            ))}
          </Row>
        </LifeSection>
        <LifeSection title="Write our own routine">
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Routine title" value={title} onChangeText={setTitle} placeholder="Our Sunday reset" />
              <TextField label="Steps (one per line)" value={itemsText} onChangeText={setItemsText} multiline placeholder={'Open the windows\nPlan meals\nMake tea'} />
              <Button label="Create routine" loading={create.isPending} disabled={!title.trim() || !itemsText.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        </LifeSection>
        <LifeSection title="Our routines">
          {routines.data.items.length === 0 ? <LifeNotice>No routines saved yet.</LifeNotice> : routines.data.items.map((r) => (
            <LifeCard key={r.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{r.title}</Text><Text variant="caption" muted>{r.cadence}{r.timeOfDay ? ` · ${r.timeOfDay}` : ''} · {r.items.length} steps</Text></Stack>{r.completedOn ? <Pill label="Done today" tone="successSoft" icon="checkmark-circle-outline" /> : null}</Row>
                {r.items.map((item) => <Text key={item.id} variant="small" muted>• {item.title}</Text>)}
                <Row gap={space.xs}>
                  <Button size="sm" label={r.completedOn ? 'Completed today' : 'Mark complete'} icon="checkmark-outline" disabled={Boolean(r.completedOn)} loading={complete.isPending} onPress={() => complete.mutate(r.id)} />
                  <Button size="sm" variant="tertiary" label="Delete" onPress={() => remove.mutate(r.id)} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeInventoryScreen() {
  const c = useLifeColors('household');
  const [name, setName] = useState(''); const [category, setCategory] = useState('electronics'); const [price, setPrice] = useState(''); const [currency, setCurrency] = useState('USD');
  const [warranty, setWarranty] = useState(''); const [serial, setSerial] = useState(''); const [location, setLocation] = useState(''); const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [formOpen, setFormOpen] = useState(false);
  const inventory = useQuery({ queryKey: ['life', 'inventory'], queryFn: api.life.inventory.list });
  const create = useAction(async () => api.life.inventory.create({ name: name.trim(), category, purchasePriceMinor: price.trim() ? moneyInputMinor(price, currency) : null, currency: price.trim() ? currency : null, warrantyExpiresOn: warranty.trim() || null, serialNumber: serial.trim() || null, locationLabel: location.trim() || null, visibility }), { invalidate: [['life']], onDone: () => { setName(''); setPrice(''); setSerial(''); setWarranty(''); setLocation(''); setFormOpen(false); } });
  const share = useAction(async ({ id, v }: { id: string; v: 'private' | 'shared' }) => api.life.inventory.update(id, { visibility: v }), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.inventory.remove(id), { invalidate: [['life']] });
  if (inventory.isLoading) return <LifeLoading />;
  if (inventory.isError || !inventory.data) return <LifeError message={errorText(inventory.error)} onRetry={() => void inventory.refetch()} />;
  return (
    <Screen title="Household Inventory" subtitle="What we own, where it lives and when warranties end." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/household'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="OUR HOME" title="Home inventory" body="Private by default. Serial numbers and receipts are only shown to the person who entered them." art="room" variant={1}>
          <Button size="sm" label={formOpen ? 'Close' : 'Add item'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} />
        </LifeHero>
        <LifeNotice tone="privacy">Serial numbers and receipts are protected: even when an item is shared with your spouse, only you see its serial number and receipt.</LifeNotice>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Item name" value={name} onChangeText={setName} placeholder="Camera, washing machine…" />
              <Select label="Category" value={category} onChange={setCategory} options={['furniture', 'electronics', 'appliances', 'kitchen', 'vehicles', 'household_equipment', 'valuables', 'other'].map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
              <Row gap={space.sm}><View style={{ flex: 2 }}><TextField label="Purchase price (optional)" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0.00" /></View><View style={{ flex: 1 }}><Select label="Currency" value={currency} onChange={setCurrency} options={CURRENCIES} /></View></Row>
              <TextField label="Warranty expiry (YYYY-MM-DD)" value={warranty} onChangeText={setWarranty} placeholder="2027-12-31" />
              <TextField label="Serial number (optional, protected)" value={serial} onChangeText={setSerial} autoCapitalize="characters" />
              <TextField label="Location at home" value={location} onChangeText={setLocation} placeholder="Study cupboard" />
              <Select label="Visibility" value={visibility} onChange={setVisibility} options={[{ value: 'private', label: 'Only me' }, { value: 'shared', label: 'Share item (serial stays hidden)' }]} />
              <Button label="Save item" loading={create.isPending} disabled={!name.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <LifeSection title="Items">
          {inventory.data.items.length === 0 ? <LifeNotice>No household items recorded yet.</LifeNotice> : inventory.data.items.map((item) => (
            <LifeCard key={item.id}>
              <Stack gap={space.xs}>
                <Row gap={space.sm}><OurLifeArt category="household" variant={item.name.length} size={48} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{item.name}</Text><Text variant="caption" muted>{item.category.replaceAll('_', ' ')}{item.locationLabel ? ` · ${item.locationLabel}` : ''}{item.warrantyExpiresOn ? ` · warranty ${shortDay(item.warrantyExpiresOn)}` : ''}</Text>{item.serialNumber ? <Text variant="caption" color={c.pal.primary}>Serial (only you): {item.serialNumber}</Text> : null}</Stack><PrivacyPill visibility={item.visibility} mine={item.mine} /></Row>
                <Row gap={space.xs}>
                  {item.mine ? <Button size="sm" variant="secondary" label={item.visibility === 'shared' ? 'Make private' : 'Share with spouse'} icon={item.visibility === 'shared' ? 'lock-closed-outline' : 'people-outline'} onPress={() => share.mutate({ id: item.id, v: item.visibility === 'shared' ? 'private' : 'shared' })} /> : null}
                  {item.mine ? <Button size="sm" variant="tertiary" label="Delete" onPress={() => remove.mutate(item.id)} /> : null}
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeMaintenanceScreen() {
  const c = useLifeColors('household');
  const meId = useMe().data?.user.id;
  const [title, setTitle] = useState(''); const [category, setCategory] = useState('general'); const [nextDate, setNextDate] = useState(''); const [reminder, setReminder] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [recordFor, setRecordFor] = useState<string | null>(null);
  const [servicedOn, setServicedOn] = useState(todayIso()); const [cost, setCost] = useState(''); const [provider, setProvider] = useState(''); const [requests, setRequests] = useState<Array<{ title: string; category: string; nextServiceDate: string; reminderEnabled: boolean }>>([]);
  const maintenance = useQuery({ queryKey: ['life', 'maintenance'], queryFn: api.life.maintenance.list });
  const create = useAction(async () => api.life.maintenance.create({ title: title.trim(), category, nextServiceDate: nextDate.trim() || null, reminderEnabled: reminder }), { invalidate: [['life']], onDone: () => { setTitle(''); setNextDate(''); setFormOpen(false); } });
  const addRecord = useAction(async (id: string) => api.life.maintenance.addRecord(id, { servicedOn, costMinor: cost.trim() ? moneyInputMinor(cost) : null, currency: cost.trim() ? 'USD' : null, provider: provider.trim() || null, updateLastService: true }), { invalidate: [['life']], onDone: () => { setRecordFor(null); setCost(''); setProvider(''); } });
  if (maintenance.isLoading) return <LifeLoading />;
  if (maintenance.isError || !maintenance.data) return <LifeError message={errorText(maintenance.error)} onRetry={() => void maintenance.refetch()} />;
  void requests; void setRequests;
  return (
    <Screen title="Home Maintenance" subtitle="Service history, upcoming dates and optional reminders. No unsafe repair instructions." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/household'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="CARE FOR OUR HOME" title="Maintenance" body="Record what was serviced, what is coming up and who you called. The app never claims a service happened until you record it." art="maintenance" variant={1}>
          <Button size="sm" label={formOpen ? 'Close' : 'Add maintenance item'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} />
        </LifeHero>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="What needs care?" value={title} onChangeText={setTitle} placeholder="Boiler service, smoke alarm test…" />
              <Select label="Category" value={category} onChange={setCategory} options={['general', 'appliance', 'vehicle', 'hvac', 'plumbing', 'electrical', 'home_repair', 'gardening', 'cleaning'].map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
              <TextField label="Next service date (YYYY-MM-DD)" value={nextDate} onChangeText={setNextDate} placeholder="2027-03-01" />
              <Toggle label="Gentle reminder before due date" value={reminder} onChange={setReminder} />
              <Button label="Save maintenance item" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <LifeSection title="Schedule & service history">
          {maintenance.data.items.length === 0 ? <LifeNotice>No maintenance items yet.</LifeNotice> : maintenance.data.items.map((m) => (
            <LifeCard key={m.id}>
              <Stack gap={space.xs}>
                <Row gap={space.sm}><OurLifeArt category="maintenance" variant={m.title.length} size={48} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{m.title}</Text><Text variant="caption" muted>{m.category.replaceAll('_', ' ')}{m.nextServiceDate ? ` · next ${shortDay(m.nextServiceDate)}` : ''}{m.lastServiceDate ? ` · last ${shortDay(m.lastServiceDate)}` : ''}</Text>{m.ownerId ? <Text variant="caption" muted>{m.ownerId === meId ? 'Your reminder item' : 'Shared with you'}</Text> : null}</Stack>{m.reminderEnabled ? <Icon name="notifications-outline" size={18} color={c.pal.primary} /> : null}</Row>
                {m.records.map((rec) => <Text key={rec.id} variant="small" muted>• {shortDay(rec.servicedOn)} — {rec.provider ?? 'Service recorded'}{rec.notes ? ` · ${rec.notes}` : ''}</Text>)}
                <Row wrap gap={space.xs}>
                  <Button size="sm" variant="secondary" label="Record service" icon="build-outline" onPress={() => setRecordFor(recordFor === m.id ? null : m.id)} />
                  <Button size="sm" variant="tertiary" label="Pause" onPress={async () => { await api.life.maintenance.update(m.id, { status: m.status === 'paused' ? 'active' : 'paused' }); await maintenance.refetch(); }} />
                </Row>
                {recordFor === m.id ? (
                  <Surface tone="surfaceMuted">
                    <Stack gap={space.xs}>
                      <TextField label="Serviced on (YYYY-MM-DD)" value={servicedOn} onChangeText={setServicedOn} />
                      <TextField label="Cost (optional)" value={cost} onChangeText={setCost} keyboardType="decimal-pad" />
                      <TextField label="Provider (optional)" value={provider} onChangeText={setProvider} />
                      <Button size="sm" label="Save service record" loading={addRecord.isPending} onPress={() => addRecord.mutate(m.id)} />
                    </Stack>
                  </Surface>
                ) : null}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  check: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 },
  column: { width: 250, borderRadius: radius.lg, padding: space.sm, gap: space.sm },
});
