/* eslint-disable @typescript-eslint/no-explicit-any */
/** Phase 8.1 — Family Command Center, intelligent planning, automation, inbox and unified experiences (live API-backed screens). */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Loading, Pill, ProgressBar, Row, Screen, Segmented, Select, Stack, Surface, Text, TextField, Toggle, useTheme, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, todayIso, useLifeColors } from './shared';

function back() { return router.canGoBack() ? router.back() : router.replace('/future/overview'); }
function num(value: string, fallback = 0) { const parsed = Number(value.replace(/,/g, '')); return Number.isFinite(parsed) ? parsed : fallback; }
function minor(value: string) { const clean = value.trim().replace(/,/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(clean)) return 0; const [w = '0', f = ''] = clean.split('.'); return Number(w) * 100 + Number(f.padEnd(2, '0')); }

/* ---------------------------------------------------------------- Family Command Center ----------------------- */
export function LifeCommandCenterScreen() {
  const toast = useToast(); const c = useLifeColors('calendar');
  const q = useQuery({ queryKey: ['life', 'command-center'], queryFn: api.life.commandCenter });
  const savePrefs = useAction((b: Record<string, unknown>) => api.life.updateDashboardPreferences(b), { invalidate: [['life', 'command-center'], ['life', 'dashboard']], onDone: () => toast({ message: 'Command Center updated.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data;
  const hidden: string[] = d.customization?.hiddenSections ?? [];
  const toggleSection = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key];
    savePrefs.mutate({ hiddenSections: next });
  };
  const routes: Record<string, string> = { todayTogether: '/future/planner', upcomingEvents: '/future/calendar', importantReminders: '/future/reminders', sharedPriorities: '/future/tasks', householdNeeds: '/future/household', todaysMeals: '/future/meals', shoppingRequirements: '/future/shopping', upcomingBills: '/future/recurring', activeProjects: '/future/projects', sharedGoals: '/future/goals', upcomingCelebrations: '/future/celebrations', suggestedActions: '/future/recommendations', weeklyPlanning: '/future/weekly-review' };
  return (
    <Screen title="Family Command Center" subtitle="A calm personalised view of today and what matters next." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow={d.localDate ? formatDate(d.localDate, { weekday: 'long', day: 'numeric', month: 'long' }) : 'TODAY'} title={`${d.greeting ?? 'Hello'}`} body="Only what you are authorized to see, prioritised by time of day, deadlines, shared priorities and your preferences." art="planning" variant={2}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label="Quick capture" icon="add-circle-outline" onPress={() => router.push('/future/quick-capture')} />
            <Button size="sm" variant="secondary" label={`Smart Inbox${d.inbox?.unread ? ` (${d.inbox.unread})` : ''}`} icon="mail-unread-outline" onPress={() => router.push('/future/inbox')} />
            <Button size="sm" variant="tertiary" label="Unified search" icon="search-outline" onPress={() => router.push('/future/search')} />
            <Button size="sm" variant="tertiary" label="Today's planner" icon="time-outline" onPress={() => router.push('/future/planner')} />
          </Row>
        </LifeHero>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        {(d.sections ?? []).map((section: any) => {
          const data = section.data ?? {};
          const items = Array.isArray(data.items) ? data.items : [];
          const events = Array.isArray(data.events) ? data.events : [];
          const lines: string[] = [];
          if (section.key === 'todaysMeals') lines.push(data.meal ? `${data.meal.meal}: ${data.meal.title}` : 'No meal planned today');
          else if (section.key === 'weeklyPlanning') lines.push(`Week ${data.weekStart} to ${data.weekEnd} · guided review available`);
          else if (section.key === 'householdNeeds') lines.push(...(data.responsibilities ?? []).slice(0, 3).map((r: any) => `${r.title}${r.nextDueDate ? ` · ${r.nextDueDate}` : ''}`), ...(data.lowPantry ?? []).slice(0, 2).map((p: any) => `Low: ${p.title}`));
          else if (section.key === 'todayTogether') lines.push(...events.slice(0, 3).map((e: any) => `${e.masked ? 'Busy' : e.title ?? 'Event'}${e.startAt ? ` · ${new Date(e.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}`), ...(data.tasksDueToday ?? []).slice(0, 2).map((t: any) => `Task: ${t.title}`));
          else lines.push(...items.slice(0, 4).map((i: any) => i.title ?? i.label ?? i.name ?? 'Item'));
          return (
            <LifeCard key={section.key}>
              <Stack gap={space.xs}>
                <Row align="center" style={{ justifyContent: 'space-between' }}>
                  <Row gap={space.xs} align="center"><Text variant="cardTitle">{section.title}</Text><Pill label={String(section.count ?? 0)} tone="primarySoft" /></Row>
                  <Row gap={4}>
                    <Button size="sm" variant="tertiary" label="Open" onPress={() => router.push((routes[section.key] ?? '/future/overview') as never)} />
                    <Button size="sm" variant="tertiary" label="Hide" onPress={() => toggleSection(section.key)} />
                  </Row>
                </Row>
                {lines.length ? lines.map((line, i) => <Text key={i} variant="small" muted>{line}</Text>) : <Text variant="small" muted>Nothing right now.</Text>}
                {section.key === 'todayTogether' && data.greeting ? null : null}
              </Stack>
            </LifeCard>
          );
        })}
        {hidden.length ? (
          <LifeSection title="Hidden sections">
            <Row wrap gap={space.xs}>{hidden.map((key) => <Chip key={key} label={key} onPress={() => toggleSection(key)} />)}</Row>
          </LifeSection>
        ) : null}
        <LifeSection title="Quick shortcuts">
          <Row wrap gap={space.xs}>{(d.quickShortcuts ?? []).map((s: any) => <Button key={s.key} size="sm" variant="secondary" label={s.title} onPress={() => router.push(s.route as never)} />)}</Row>
        </LifeSection>
        <LifeNotice tone="privacy">{d.quickCapture?.enabled ? 'Quick capture parses commands locally with deterministic patterns — never sent to external AI.' : 'Quick capture is available.'}</LifeNotice>
        <Text variant="caption" muted color={c.muted}>{d.customization?.sectionOrder?.length ? 'Custom order applied from your dashboard preferences.' : 'Sections are prioritised automatically by local time, deadlines and shared priorities.'}</Text>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Daily Planner ----------------------------- */
export function LifePlannerScreen() {
  const toast = useToast(); const [date, setDate] = useState(todayIso()); const [title, setTitle] = useState(''); const [start, setStart] = useState('09:00'); const [end, setEnd] = useState('10:00');
  const c = useLifeColors('calendar');
  const daily = useQuery({ queryKey: ['life', 'planner', date], queryFn: () => api.life.planner.daily(date) });
  const prefs = useQuery({ queryKey: ['life', 'planner', 'preferences'], queryFn: api.life.planner.preferences });
  const generate = useAction((d: string) => api.life.planner.generate(d), { invalidate: [['life', 'planner']], onDone: () => toast({ message: 'Suggestion generated — review before accepting.', tone: 'success' }) });
  const accept = useAction((d: string) => api.life.planner.accept(d), { invalidate: [['life', 'planner']], onDone: () => toast({ message: 'Suggested blocks added to your planner. Confirmed events were untouched.', tone: 'success' }) });
  const discard = useAction((d: string) => api.life.planner.discardSuggestion(d), { invalidate: [['life', 'planner']] });
  const createBlock = useAction(async () => {
    const day = date; const [sh, sm] = start.split(':').map(Number); const [eh, em] = end.split(':').map(Number);
    const base = new Date(`${day}T00:00:00`); const startAt = base.getTime() + ((sh || 0) * 60 + (sm || 0)) * 60_000; const endAt = base.getTime() + ((eh || 0) * 60 + (em || 0)) * 60_000;
    if (endAt <= startAt) throw new Error('End must be after start');
    return api.life.planner.createBlock({ planDate: day, title: title.trim(), startAt, endAt });
  }, { invalidate: [['life', 'planner']], onDone: () => { setTitle(''); toast({ message: 'Time block added.', tone: 'success' }); } });
  const toggleOptional = useAction((v: boolean) => api.life.planner.updatePreferences({ hideOptionalSuggestions: v }), { invalidate: [['life', 'planner']] });
  const reorder = useAction((arg: { sourceId: string; direction: 'earlier' | 'later' }) => api.life.planner.reorder(date, arg.sourceId, arg.direction), { invalidate: [['life', 'planner']] });
  if (daily.isLoading) return <LifeLoading />;
  if (daily.isError || !daily.data) return <LifeError message={errorText(daily.error)} onRetry={() => void daily.refetch()} />;
  const d: any = daily.data; const items: any[] = d.timeline?.items ?? []; const suggestion = d.suggestion;
  return (
    <Screen title="Intelligent Daily Planner" subtitle="Fixed appointments stay fixed. Flexible tasks are suggestions you accept." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="DAILY PLANNER" title="Today, gently ordered" body={`${d.date} · ${d.timeZone} · Fixed appointments and flexible tasks are clearly distinguished.`} art="planning" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} autoCapitalize="none" />
            <Row wrap gap={space.xs}>
              <Button size="sm" label="Suggest schedule" icon="sparkles-outline" loading={generate.isPending} onPress={() => generate.mutate(date)} />
              {d.plan?.hasSuggestion ? <Button size="sm" variant="secondary" label="Accept flexible blocks" icon="checkmark-outline" loading={accept.isPending} onPress={() => accept.mutate(date)} /> : null}
              {d.plan?.hasSuggestion ? <Button size="sm" variant="tertiary" label="Discard suggestion" onPress={() => discard.mutate(date)} /> : null}
            </Row>
            <Toggle label="Hide optional suggestions" hint="Accepted blocks and fixed appointments still show." value={Boolean((d as any).preferences?.hideOptionalSuggestions)} onChange={(v) => toggleOptional.mutate(v)} />
          </Stack>
        </LifeCard>
        {suggestion ? (
          <LifeSection title="Schedule suggestion" subtitle="Nothing is applied until you accept.">
            <LifeNotice tone="privacy">{suggestion.assumptions?.join(' ') || d.timeline?.assumptions?.join(' ')}</LifeNotice>
            {(suggestion.unscheduled ?? []).map((u: any) => <LifeNotice key={u.taskId}>Not scheduled: {u.title} ({u.reason.replaceAll('_', ' ')}). Adjust duration, date or working hours.</LifeNotice>)}
          </LifeSection>
        ) : null}
        <LifeSection title="Timeline" subtitle={`${items.length} items · ${d.timeline?.fixedCount ?? 0} fixed · ${d.timeline?.flexibleCount ?? 0} flexible`}>
          {items.length === 0 ? <LifeNotice>Nothing planned for this day yet. Add a flexible block or generate a suggestion.</LifeNotice> : items.map((item: any) => (
            <LifeCard key={item.id}>
              <Stack gap={4}>
                <Row gap={space.xs} align="center" wrap>
                  <Pill label={item.allDay ? 'All day' : item.startAt ? new Date(item.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Anytime'} tone="primarySoft" />
                  {item.fixed ? <Pill label="Fixed" tone="surfaceMuted" icon="lock-closed-outline" /> : <Pill label={item.optional ? 'Optional' : 'Flexible'} tone="successSoft" icon="swap-vertical-outline" />}
                  {item.status === 'done' ? <Pill label="Done" tone="successSoft" /> : item.status === 'overdue' ? <Pill label="Earlier" tone="surfaceMuted" /> : null}
                </Row>
                <Text weight="semibold">{item.title}</Text>
                {item.subtitle ? <Text variant="small" muted>{item.subtitle}</Text> : null}
                {item.movable ? <Row gap={space.xs}><Button size="sm" variant="tertiary" label="Earlier" onPress={() => reorder.mutate({ sourceId: item.sourceId, direction: 'earlier' })} /><Button size="sm" variant="tertiary" label="Later" onPress={() => reorder.mutate({ sourceId: item.sourceId, direction: 'later' })} /></Row> : <Text variant="caption" muted>Fixed items are never moved automatically.</Text>}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add a flexible time block</Text>
            <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Deep work, prayer break, walk…" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start HH:MM" value={start} onChangeText={setStart} /></View><View style={{ flex: 1 }}><TextField label="End HH:MM" value={end} onChangeText={setEnd} /></View></Row>
            <Button label="Add block" loading={createBlock.isPending} disabled={!title.trim()} onPress={() => createBlock.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        <LifeNotice>Working hours: {prefs.data ? 'set in preferences' : 'default planning hours'} — an empty calendar never means unlimited availability.</LifeNotice>
        <Text variant="caption" muted color={c.muted}>Timezone: {d.timeZone}</Text>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Morning Briefing" onPress={() => router.push('/future/morning-briefing')} /><Button size="sm" variant="secondary" label="Evening Review" onPress={() => router.push('/future/evening-review')} /><Button size="sm" variant="tertiary" label="Find Time Together" onPress={() => router.push('/future/find-time')} /></Row>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Find Time Together ------------------------ */
export function LifeFindTimeScreen() {
  const toast = useToast(); const [date, setDate] = useState(todayIso()); const [duration, setDuration] = useState('60'); const [timeOfDay, setTimeOfDay] = useState<'any' | 'morning' | 'afternoon' | 'evening' | 'night'>('any'); const [activity, setActivity] = useState('date_night'); const [result, setResult] = useState<any>(null);
  const suggestions = useQuery({ queryKey: ['life', 'availability', 'suggestions'], queryFn: () => api.life.availability.suggestions({}) });
  const find = useAction(async () => {
    const base = Date.parse(`${date}T00:00:00Z`); if (Number.isNaN(base)) throw new Error('Enter a date like 2026-12-25');
    const res = await api.life.availability.findTime({ from: base, to: base + 86_400_000 - 1, durationMinutes: num(duration, 60), timeOfDay, activityType: activity.trim() || null, maxSuggestions: 5 });
    setResult(res); return res;
  }, { invalidate: [['life', 'availability']], onDone: (res: any) => toast({ message: res.slots?.length ? `${res.slots.length} mutually free slots found.` : 'No mutual free slots on that day. Try another date.', tone: 'success' }) });
  const respond = useAction((arg: { id: string; action: 'propose' | 'accept' | 'decline' | 'counter'; slotStart?: number }) => api.life.availability.respond(arg.id, { action: arg.action, slotStart: arg.slotStart }), { invalidate: [['life', 'availability']], onDone: () => toast({ message: 'Response saved. Nothing is booked automatically.', tone: 'success' }) });
  const confirm = useAction((id: string) => api.life.availability.confirm(id, {}), { invalidate: [['life', 'availability'], ['life', 'events']], onDone: () => toast({ message: 'Shared activity added to your couple calendar.', tone: 'success' }) });
  const freeLabel = (slot: any) => slot.requesterLocalLabel ?? new Date(slot.start).toLocaleString();
  return (
    <Screen title="Find Time Together" subtitle="Mutual free time from authorized availability. Private appointment details are never revealed." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow="TOGETHER TIME" title="Find a time that fits" body="Respects working hours, quiet hours, minimum notice and both calendars. You both accept before anything is added." art="date" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <TextField label="Preferred date (YYYY-MM-DD, UTC search day)" value={date} onChangeText={setDate} />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Duration (minutes)" value={duration} onChangeText={setDuration} /></View><View style={{ flex: 1 }}><Select label="Time of day" value={timeOfDay} onChange={(v) => setTimeOfDay(v as any)} options={[{ value: 'any', label: 'Any time' }, { value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }, { value: 'evening', label: 'Evening' }, { value: 'night', label: 'Night' }]} /></View></Row>
            <TextField label="Activity type (optional)" value={activity} onChangeText={setActivity} placeholder="date_night, quran_reading, weekly_review…" />
            <Button label="Find mutually free times" icon="search-outline" loading={find.isPending} onPress={() => find.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {result ? (
          <LifeSection title="Suggested slots" subtitle="Choose one to propose. Free/busy only — no private titles.">
            {(result.slots ?? []).length === 0 ? <LifeNotice>No shared free time found. Try another day, shorter duration or update your planning hours.</LifeNotice> : result.slots.map((slot: any) => (
              <LifeCard key={slot.start}>
                <Row align="center" style={{ justifyContent: 'space-between' }} gap={space.sm}>
                  <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{freeLabel(slot)}</Text><Text variant="small" muted>{slot.partnerLocalLabel ? `Spouse's local time: ${slot.partnerLocalLabel}` : 'Duration ' + slot.durationMinutes + ' min'}</Text></Stack>
                  <Button size="sm" label="Propose" onPress={() => respond.mutate({ id: result.suggestionId, action: 'propose', slotStart: slot.start })} />
                </Row>
              </LifeCard>
            ))}
            <LifeNotice tone="privacy">{result.privacyNote}</LifeNotice>
          </LifeSection>
        ) : null}
        <LifeSection title="Shared suggestions" subtitle="Both spouses must accept before confirmation.">
          {(suggestions.data?.items ?? []).length === 0 ? <LifeNotice>No suggestions yet.</LifeNotice> : (suggestions.data?.items ?? []).map((s: any) => (
            <LifeCard key={s.id}>
              <Stack gap={4}>
                <Row wrap gap={space.xs}><Pill label={s.status} tone={s.status === 'accepted' ? 'successSoft' : 'primarySoft'} />{s.activityType ? <Pill label={s.activityType.replaceAll('_', ' ')} tone="surfaceMuted" /> : null}<Pill label={`${s.durationMinutes} min`} tone="surfaceMuted" /></Row>
                <Text weight="semibold">{(s.slots ?? []).length} slot(s) suggested</Text>
                {s.proposedStart ? <Text variant="small">Proposed: {new Date(s.proposedStart).toLocaleString()} · responses {Object.values(s.responses ?? {}).join(', ') || 'none yet'}</Text> : <Text variant="small" muted>No slot proposed yet.</Text>}
                <Row wrap gap={space.xs}>
                  {(s.slots ?? []).slice(0, 3).map((slot: any) => <Button key={slot.start} size="sm" variant="tertiary" label={freeLabel(slot)} onPress={() => respond.mutate({ id: s.id, action: s.proposedStart ? 'counter' : 'propose', slotStart: slot.start })} />)}
                </Row>
                <Row wrap gap={space.xs}>
                  <Button size="sm" variant="secondary" label="Accept" disabled={s.status !== 'suggested'} onPress={() => respond.mutate({ id: s.id, action: 'accept' })} />
                  <Button size="sm" variant="tertiary" label="Decline" disabled={s.status !== 'suggested'} onPress={() => respond.mutate({ id: s.id, action: 'decline' })} />
                  {s.status === 'accepted' ? <Button size="sm" label="Confirm & add to calendar" loading={confirm.isPending} onPress={() => confirm.mutate(s.id)} /> : null}
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeNotice tone="privacy">Find Time Together never books anything automatically and never shows the titles or descriptions of private appointments.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Morning Briefing & Evening Review ---------- */
export function LifeMorningBriefingScreen() {
  const toast = useToast(); const [time, setTime] = useState(''); const [notify, setNotify] = useState(false);
  const q = useQuery({ queryKey: ['life', 'briefing', 'morning'], queryFn: api.life.briefing.morning });
  const save = useAction((b: Record<string, unknown>) => api.life.briefing.updatePreferences(b), { invalidate: [['life', 'briefing']], onDone: () => toast({ message: 'Briefing preferences saved.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const prefs = d.preferences ?? {};
  return (
    <Screen title="Morning Briefing" subtitle="A calm start built deterministically from your authorized data." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="MORNING BRIEFING" title={`${d.greeting}${d.displayName ? `, ${d.displayName}` : ''}`} body={formatDate(d.date ?? d.localDate, { weekday: 'long', day: 'numeric', month: 'long' })} art="planning" variant={0} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Delivery preferences</Text>
            <TextField label={`Delivery time (currently ${prefs.deliveryTime ?? '07:30'})`} value={time} onChangeText={setTime} placeholder="07:30" />
            <Toggle label="Optional neutral notification" hint="Notification contains counts only — no titles, amounts, religious activity or relationship notes." value={time ? notify : Boolean(prefs.notify)} onChange={(v) => { setNotify(v); save.mutate({ kind: 'morning', notify: v }); }} />
            <Row wrap gap={space.xs}>{['schedule', 'reminders', 'household', 'meal', 'sharedActivities', 'deadlines', 'goals', 'reflection'].map((key) => <Chip key={key} label={key.replaceAll('_', ' ')} selected={(prefs.sections ?? []).includes(key)} onPress={() => { const current: string[] = prefs.sections ?? []; save.mutate({ kind: 'morning', sections: current.includes(key) ? current.filter((k) => k !== key) : [...current, key] }); }} />)}</Row>
            <Button size="sm" variant="secondary" label="Save delivery time" disabled={!time.trim()} onPress={() => save.mutate({ kind: 'morning', deliveryTime: time.trim() })} />
          </Stack>
        </LifeCard>
        <LifeSection title="Today's schedule">
          {(d.schedule ?? []).length === 0 ? <LifeNotice>No authorized events on your schedule today.</LifeNotice> : (d.schedule ?? []).map((e: any) => <LifeCard key={e.id}><Row align="center" style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{e.title}</Text><Text variant="small" muted>{e.allDay ? 'All day' : new Date(e.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · {e.category ?? 'event'}</Text></Stack>{e.visibility === 'shared' ? <Pill label="Shared" tone="primarySoft" /> : <Pill label="Private" tone="surfaceMuted" />}</Row></LifeCard>)}</LifeSection>
        <LifeSection title="Important reminders">{(d.reminders ?? []).length === 0 ? <LifeNotice>No reminders today.</LifeNotice> : (d.reminders ?? []).map((r: any) => <LifeCard key={r.id}><Row gap={space.sm} align="center"><Text weight="semibold" style={{ flex: 1 }}>{r.title}</Text><Text variant="small" muted>{r.category.replaceAll('_', ' ')}</Text></Row></LifeCard>)}</LifeSection>
        <LifeSection title="Household tasks">{(d.householdTasks ?? []).map((t: any) => <LifeCard key={t.id}><Text>{t.title}{t.dueDate ? ` · ${t.dueDate}` : ''}</Text></LifeCard>)}{(d.householdTasks ?? []).length === 0 ? <LifeNotice>No household tasks selected for today.</LifeNotice> : null}</LifeSection>
        {d.meal ? <LifeSection title="Today's meal"><LifeCard><Text weight="semibold">{d.meal.title}</Text><Text variant="small" muted>{d.meal.meal} · {d.meal.servings} servings</Text></LifeCard></LifeSection> : null}
        {(d.sharedActivities ?? []).length ? <LifeSection title="Shared activities">{(d.sharedActivities ?? []).map((a: any) => <LifeCard key={a.id}><Text>{a.title}</Text></LifeCard>)}</LifeSection> : null}
        {(d.goals ?? []).length ? <LifeSection title="Shared goals">{(d.goals ?? []).map((g: any) => <LifeCard key={g.id}><Stack gap={4}><Text weight="semibold">{g.title}</Text><ProgressBar value={(g.progress ?? 0) / 100} label={`${g.progress ?? 0}%`} /></Stack></LifeCard>)}</LifeSection> : null}
        {d.reflection ? <LifeCard tone={undefined}><Stack gap={2}><Text variant="label">SHORT REFLECTION</Text><Text variant="body">{d.reflection.text}</Text><Text variant="caption" muted>{d.reflection.attribution}</Text></Stack></LifeCard> : null}
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        <LifeNotice>Notification preview: “{d.notification?.body}” — neutral counts only.</LifeNotice>
        <Button variant="secondary" label="Open Evening Review" onPress={() => router.push('/future/evening-review')} />
      </Stack>
    </Screen>
  );
}

export function LifeEveningReviewScreen() {
  const toast = useToast(); const [reflection, setReflection] = useState('');
  const q = useQuery({ queryKey: ['life', 'briefing', 'evening'], queryFn: () => api.life.briefing.evening() });
  const reflect = useAction((text: string) => api.life.briefing.reflect({ date: q.data?.date ?? todayIso(), reflection: text }), { invalidate: [['life', 'briefing']], onDone: () => { setReflection(''); toast({ message: 'Reflection saved privately.', tone: 'success' }); } });
  const reschedule = useAction((taskId: string) => api.life.briefing.reschedule({ taskId }), { invalidate: [['life', 'briefing'], ['life', 'tasks']], onDone: () => toast({ message: 'Moved gently to tomorrow. No pressure.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data;
  return (
    <Screen title="Evening Review" subtitle="A peaceful close to the day — no scores, no guilt." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="EVENING REVIEW" title="Tomorrow can wait a moment" body={d.summary ?? 'A quiet review of today and a gentle look at tomorrow.'} art="planning" variant={3} />
        <LifeNotice tone="gentle">Gentle, non-judgmental language only. Unfinished tasks can always move to another day.</LifeNotice>
        <LifeSection title={`Finished today (${(d.completed ?? []).length})`}>{(d.completed ?? []).length === 0 ? <LifeNotice>Nothing marked done today — that is okay.</LifeNotice> : (d.completed ?? []).map((x: any) => <LifeCard key={x.id}><Text>{x.title}</Text></LifeCard>)}</LifeSection>
        <LifeSection title={`Still open (${(d.unfinished ?? []).length})`}>
          {(d.unfinished ?? []).length === 0 ? <LifeNotice>Nothing is left open.</LifeNotice> : (d.unfinished ?? []).map((x: any) => (
            <LifeCard key={x.id}><Row align="center" gap={space.sm} style={{ justifyContent: 'space-between' }}><Text weight="semibold" style={{ flex: 1 }}>{x.title}</Text><Button size="sm" variant="secondary" label="Move to tomorrow" loading={reschedule.isPending} onPress={() => reschedule.mutate(x.sourceId ?? x.id)} /></Row></LifeCard>
          ))}
        </LifeSection>
        <LifeSection title="Tomorrow preview">{(d.tomorrow ?? []).length === 0 ? <LifeNotice>Tomorrow is open.</LifeNotice> : (d.tomorrow ?? []).map((x: any) => <LifeCard key={`${x.kind}:${x.id}`}><Text>{x.title}{x.startAt ? ` · ${new Date(x.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}</Text></LifeCard>)}</LifeSection>
        <LifeSection title="Household needs">{(d.householdNeeds ?? []).length === 0 ? <LifeNotice>No household needs surfaced.</LifeNotice> : (d.householdNeeds ?? []).map((x: any) => <LifeCard key={x.id}><Text>{x.title}</Text></LifeCard>)}</LifeSection>
        <LifeSection title="Tomorrow's priorities">{(d.tomorrowPriorities ?? []).map((p: any) => <LifeCard key={p.id}><Text weight="semibold">{p.title}</Text><Text variant="small" muted>{p.reason}</Text></LifeCard>)}</LifeSection>
        <LifeSection title="Preparation checklist">{(d.prepChecklist ?? []).map((p: any) => <LifeCard key={p.id}><Text>{p.title}</Text></LifeCard>)}</LifeSection>
        {d.reflectionPrompt ? <LifeCard><Stack gap={space.sm}><Text variant="cardTitle">Optional reflection</Text><Text variant="small" muted>{d.reflectionPrompt}</Text><TextField label="Private reflection" value={reflection} onChangeText={setReflection} multiline /><Button size="sm" label="Save reflection" disabled={!reflection.trim()} loading={reflect.isPending} onPress={() => reflect.mutate(reflection.trim())} /></Stack></LifeCard> : null}
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Quick Capture ----------------------------- */
export function LifeQuickCaptureScreen() {
  const toast = useToast(); const [text, setText] = useState(''); const [parsed, setParsed] = useState<any>(null); const [confirmed, setConfirmed] = useState(false); const [lastResult, setLastResult] = useState<any>(null);
  const examples = useQuery({ queryKey: ['life', 'quick-capture', 'examples'], queryFn: api.life.quickCapture.examples });
  const notes = useQuery({ queryKey: ['life', 'quick-capture', 'notes'], queryFn: api.life.quickCapture.notes });
  const parse = useAction((value: string) => api.life.quickCapture.parse(value), { invalidate: [['life', 'quick-capture']], onDone: (res: any) => { setParsed(res); setConfirmed(false); } });
  const execute = useAction(async () => {
    const res = await api.life.quickCapture.execute({ text: parsed?.parsed?.sourceText ?? text, confirmed: confirmed || !parsed?.requiresConfirmation });
    setLastResult(res); setParsed(null); setText(''); setConfirmed(false); return res;
  }, { invalidate: [['life']], onDone: () => toast({ message: 'Saved locally-parsed capture.', tone: 'success' }) });
  const p = parsed?.parsed;
  return (
    <Screen title="Intelligent Quick Capture" subtitle="One calm place for tasks, events, groceries, expenses, notes and more." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="QUICK CAPTURE" title="Say it simply" body="Deterministic local parsing on your device patterns — nothing is sent to external AI providers." art="planning" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <TextField label="What would you like to capture?" value={text} onChangeText={(v) => { setText(v); setParsed(null); }} placeholder="Add milk and eggs to groceries" multiline />
            <Row wrap gap={space.xs}>
              <Button label="Interpret" icon="sparkles-outline" loading={parse.isPending} disabled={!text.trim()} onPress={() => parse.mutate(text.trim())} />
              {parsed ? <Button variant="secondary" label={parsed.requiresConfirmation && !confirmed ? 'Confirm & save' : 'Save'} icon="checkmark-outline" loading={execute.isPending} onPress={() => execute.mutate(undefined as never)} /> : null}
            </Row>
            {parsed ? (
              <Stack gap={space.xs}>
                <Row wrap gap={space.xs}><Pill label={p.kind.replaceAll('_', ' ')} tone="primarySoft" /><Pill label={`${Math.round((p.confidence ?? 0) * 100)}% confidence`} tone="surfaceMuted" />{parsed.requiresConfirmation ? <Pill label="Please confirm" tone="rewardSoft" /> : <Pill label="Clear command" tone="successSoft" />}</Row>
                <Text weight="semibold">{p.interpretation}</Text>
                {parsed.requiresConfirmation ? <Toggle label="I have reviewed this interpretation" hint="Ambiguous commands require confirmation before saving." value={confirmed} onChange={setConfirmed} /> : null}
              </Stack>
            ) : null}
            {lastResult ? <LifeNotice tone="gentle">Saved: {lastResult.entityType} ({lastResult.entityId}).</LifeNotice> : null}
          </Stack>
        </LifeCard>
        <LifeSection title="Supported examples">
          <Row wrap gap={space.xs}>{(examples.data?.examples ?? []).map((ex: any) => <Chip key={ex.text} label={ex.text} onPress={() => { setText(ex.text); setParsed(null); parse.mutate(ex.text); }} />)}</Row>
          <LifeNotice tone="privacy">{(examples.data as any)?.privacy}</LifeNotice>
        </LifeSection>
        <LifeSection title="Recent private notes">
          {(notes.data?.items ?? []).length === 0 ? <LifeNotice>No notes yet.</LifeNotice> : (notes.data?.items ?? []).map((n: any) => <LifeCard key={n.id}><Stack gap={2}><Row gap={space.xs}><Text weight="semibold">{n.title}</Text>{n.visibility === 'shared' ? <Pill label="Shared" tone="primarySoft" /> : <Pill label="Only you" tone="surfaceMuted" />}</Row>{n.body && n.body !== n.title ? <Text variant="small" muted>{n.body}</Text> : null}</Stack></LifeCard>)}
        </LifeSection>
        <LifeNotice>Tip: use your keyboard dictation to speak a command, then review the interpretation before saving.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Life Automation Studio --------------------- */
export function LifeAutomationScreen() {
  const toast = useToast(); const [tab, setTab] = useState<'rules' | 'templates' | 'history' | 'create'>('rules');
  const [name, setName] = useState(''); const [triggerType, setTriggerType] = useState('meal_plan_updated'); const [actionType, setActionType] = useState('add_shopping_item'); const [configValue, setConfigValue] = useState(''); const [enabled, setEnabled] = useState(false);
  const [simulation, setSimulation] = useState<any>(null);
  const rules = useQuery({ queryKey: ['life', 'automation', 'rules'], queryFn: () => api.life.automation.rules({}) });
  const templates = useQuery({ queryKey: ['life', 'automation', 'templates'], queryFn: () => api.life.automation.templates({}) });
  const taxonomy = useQuery({ queryKey: ['life', 'automation', 'taxonomy'], queryFn: api.life.automation.taxonomy });
  const executions = useQuery({ queryKey: ['life', 'automation', 'executions'], queryFn: () => api.life.automation.executions({ limit: 40 }) });
  const createRule = useAction(async () => {
    const triggers: any[] = (taxonomy.data as any)?.triggers ?? [];
    const trigger = triggers.find((t) => t.key === triggerType);
    const actions: any[] = (taxonomy.data as any)?.actions ?? [];
    const actionDef = actions.find((a) => a.type === actionType);
    const config: Record<string, unknown> = {};
    if (actionType === 'add_shopping_item') config.name = configValue.trim() || 'Household item';
    else if (actionType === 'add_to_activity_inbox' || actionType === 'create_reminder' || actionType === 'create_task' || actionType === 'create_draft_event' || actionType === 'create_checklist') config.title = configValue.trim() || name.trim();
    else if (actionType === 'create_draft_recurring_expense') { config.title = configValue.trim() || name.trim(); config.amountMinor = 1000; }
    else if (actionType === 'update_project_milestone') config.title = configValue.trim() || 'Next milestone';
    else if (actionType === 'suggest_shared_activity') config.title = configValue.trim() || 'Shared activity idea';
    else if (actionType === 'generate_planning_summary') config.scope = configValue.trim() || 'weekly';
    else if (actionType === 'open_planning_workflow') config.workflow = configValue.trim() || 'weekly_review';
    void actionDef;
    return api.life.automation.createRule({ name: name.trim(), description: 'Created in Life Automation Studio', scope: 'personal', enabled, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', trigger: { type: trigger?.key ?? triggerType, config: {} }, actions: [{ type: actionType, config }] });
  }, { invalidate: [['life', 'automation']], onDone: () => { setName(''); setConfigValue(''); setSimulation(null); setTab('rules'); toast({ message: 'Rule saved. Review simulation before enabling sensitive actions.', tone: 'success' }); } });
  const op = useAction(async (arg: { do: 'pause' | 'resume' | 'duplicate' | 'delete' | 'approve' | 'simulate' | 'confirm' | 'cancel' | 'undo'; id: string }) => {
    if (arg.do === 'pause') return api.life.automation.pauseRule(arg.id);
    if (arg.do === 'resume') return api.life.automation.resumeRule(arg.id);
    if (arg.do === 'duplicate') return api.life.automation.duplicateRule(arg.id);
    if (arg.do === 'delete') return api.life.automation.deleteRule(arg.id);
    if (arg.do === 'approve') return api.life.automation.approvePermissions(arg.id);
    if (arg.do === 'simulate') return api.life.automation.simulate(arg.id, {});
    if (arg.do === 'confirm') return api.life.automation.confirmExecution(arg.id);
    if (arg.do === 'cancel') return api.life.automation.cancelExecution(arg.id);
    return api.life.automation.undoExecution(arg.id);
  }, { invalidate: [['life', 'automation']], onDone: (res: any) => { if (res?.simulation) setSimulation(res); toast({ message: 'Automation updated.', tone: 'success' }); } });
  const install = useAction((key: string) => api.life.automation.installTemplate(key, { scope: 'personal' }), { invalidate: [['life', 'automation']], onDone: () => toast({ message: 'Template installed paused. Review it before enabling.', tone: 'success' }) });
  const ruleItems: any[] = (rules.data as any)?.items ?? []; const tplItems: any[] = (templates.data as any)?.items ?? []; const execItems: any[] = (executions.data as any)?.items ?? [];
  return (
    <Screen title="Life Automation Studio" subtitle="When something happens, if conditions fit, do a safe authorized action. No code, no payments, no surprises." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="AUTOMATION STUDIO" title="Quiet household helpers" body="Rules run deterministically with permission checks, execution limits and loop prevention. Sensitive actions always wait for confirmation." art="household" variant={2} />
        <Segmented value={tab} onChange={setTab} label="Automation sections" options={[{ value: 'rules', label: 'Rules' }, { value: 'templates', label: 'Templates' }, { value: 'history', label: 'History' }, { value: 'create', label: 'Create' }]} />
        {tab === 'rules' ? (
          <LifeSection title={`My rules (${ruleItems.length})`}>
            {ruleItems.length === 0 ? <LifeNotice>No rules yet. Start from a template or build a simple rule.</LifeNotice> : ruleItems.map((r: any) => (
              <LifeCard key={r.id}>
                <Stack gap={space.xs}>
                  <Row wrap gap={space.xs} align="center"><Text variant="cardTitle">{r.name}</Text><Pill label={r.enabled ? 'Enabled' : 'Paused'} tone={r.enabled ? 'successSoft' : 'surfaceMuted'} /><Pill label={r.scope} tone="primarySoft" /><Pill label={`v${r.version}`} tone="surfaceMuted" /></Row>
                  <Text variant="small" muted>{r.humanReadable}</Text>
                  {r.permissions?.filter((p: any) => p.status === 'pending').map((p: any) => <Pill key={p.key} label={`Needs spouse approval: ${p.label ?? p.key}`} tone="rewardSoft" />)}
                  {r.requiresSpouseApproval ? <Text variant="caption" muted>Shared sensitive action — spouse approval is required before execution.</Text> : null}
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label="Simulate" onPress={() => op.mutate({ do: 'simulate', id: r.id })} />
                    <Button size="sm" variant="tertiary" label={r.enabled ? 'Pause' : 'Resume'} onPress={() => op.mutate({ do: r.enabled ? 'pause' : 'resume', id: r.id })} />
                    <Button size="sm" variant="tertiary" label="Duplicate" onPress={() => op.mutate({ do: 'duplicate', id: r.id })} />
                    {r.permissions?.some((p: any) => p.status === 'pending') && r.ownerId !== undefined ? <Button size="sm" variant="tertiary" label="Approve as spouse" onPress={() => op.mutate({ do: 'approve', id: r.id })} /> : null}
                    <Button size="sm" variant="tertiary" label="Delete" onPress={() => op.mutate({ do: 'delete', id: r.id })} />
                  </Row>
                </Stack>
              </LifeCard>
            ))}
            {simulation ? <LifeNotice tone="gentle">Simulation: {simulation.simulation?.wouldMatch ? 'would run' : `would not run (${simulation.simulation?.reason})`}. {simulation.simulation?.plannedActions?.length ?? 0} planned action(s). No real records changed.</LifeNotice> : null}
          </LifeSection>
        ) : null}
        {tab === 'templates' ? (
          <LifeSection title={`Template library (${tplItems.length})`} subtitle="Original ready-to-customize templates across 12 categories.">
            {tplItems.map((t: any) => (
              <LifeCard key={t.key}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{t.title}</Text><Pill label={String(t.category).replaceAll('_', ' ')} tone="surfaceMuted" /></Row><Text variant="small" muted>{t.description}</Text><Button size="sm" variant="secondary" label="Install paused" loading={install.isPending} onPress={() => install.mutate(t.key)} /></Stack></LifeCard>
            ))}
          </LifeSection>
        ) : null}
        {tab === 'history' ? (
          <LifeSection title="Execution history" subtitle="Human-readable results. No private payloads are logged here.">
            {execItems.map((x: any) => (
              <LifeCard key={x.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{x.ruleName}</Text><Pill label={x.status.replaceAll('_', ' ')} tone={x.status === 'completed' ? 'successSoft' : x.status === 'failed' ? 'rewardSoft' : 'surfaceMuted'} /></Row><Text variant="small" muted>{x.summary} · {formatDate(x.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text>{(x.steps ?? []).map((s: any) => <Text key={s.position} variant="small" muted>• {String(s.actionType).replaceAll('_', ' ')}: {s.status}{s.resultSummary ? ` — ${s.resultSummary}` : ''}</Text>)}<Row wrap gap={space.xs}>{x.status === 'pending_confirmation' ? <Button size="sm" label="Confirm" onPress={() => op.mutate({ do: 'confirm', id: x.id })} /> : null}{x.status === 'pending_confirmation' ? <Button size="sm" variant="tertiary" label="Cancel" onPress={() => op.mutate({ do: 'cancel', id: x.id })} /> : null}{x.status === 'completed' ? <Button size="sm" variant="tertiary" label="Undo supported changes" onPress={() => op.mutate({ do: 'undo', id: x.id })} /> : null}</Row></Stack></LifeCard>
            ))}
            {execItems.length === 0 ? <LifeNotice>No automation has run yet.</LifeNotice> : null}
          </LifeSection>
        ) : null}
        {tab === 'create' ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">Create a personal rule</Text>
              <TextField label="Rule name" value={name} onChangeText={setName} placeholder="When dinner is planned, add herbs to the list" />
              <Select label="WHEN trigger" value={triggerType} onChange={setTriggerType} options={((taxonomy.data as any)?.triggers ?? []).map((t: any) => ({ value: t.key, label: t.title }))} />
              <Select label="THEN action" value={actionType} onChange={setActionType} options={((taxonomy.data as any)?.actions ?? []).map((a: any) => ({ value: a.type, label: a.title }))} />
              <TextField label="Main action value (item name, title, scope or workflow)" value={configValue} onChangeText={setConfigValue} placeholder="e.g. Fresh herbs" />
              <Toggle label="Enable immediately" hint="Sensitive or shared actions still require confirmation/approval." value={enabled} onChange={setEnabled} />
              <Button label="Save rule" loading={createRule.isPending} disabled={!name.trim()} onPress={() => createRule.mutate(undefined as never)} />
              <LifeNotice tone="privacy">Arbitrary executable code, payments, purchases, bookings and external messages are never allowed. Rules are validated against bounded triggers, conditions and actions.</LifeNotice>
            </Stack>
          </LifeCard>
        ) : null}
        <Button variant="secondary" label="Open Household Autopilot" onPress={() => router.push('/future/autopilot')} />
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Household Autopilot ------------------------ */
export function LifeAutopilotScreen() {
  const toast = useToast(); const [selected, setSelected] = useState('');
  const q = useQuery({ queryKey: ['life', 'autopilot'], queryFn: async () => ({ templates: await api.life.autopilot.templates(), configs: await api.life.autopilot.list(), pool: await api.life.responsibility.pool(), suggestions: await api.life.responsibility.suggestions() }) });
  const create = useAction((templateKey: string) => api.life.autopilot.create({ templateKey }), { invalidate: [['life', 'autopilot']], onDone: () => toast({ message: 'Autopilot created. Included rules stay paused for review.', tone: 'success' }) });
  const run = useAction((id: string) => api.life.autopilot.run(id, {}), { invalidate: [['life', 'autopilot'], ['life', 'tasks']], onDone: (res: any) => toast({ message: res.ran ? 'Checklist task created in the shared pool.' : `Skipped: ${res.reason ?? 'already ran'}`, tone: 'success' }) });
  const update = useAction((arg: { id: string; body: Record<string, unknown> }) => api.life.autopilot.update(arg.id, arg.body), { invalidate: [['life', 'autopilot']] });
  const claim = useAction((id: string) => api.life.responsibility.claim(id), { invalidate: [['life', 'autopilot'], ['life', 'household']], onDone: () => toast({ message: 'Responsibility claimed voluntarily.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const templates: any[] = d.templates?.items ?? []; const configs: any[] = d.configs?.items ?? []; const pool: any[] = d.pool?.pool ?? [];
  return (
    <Screen title="Household Autopilot" subtitle="Reusable household rhythms you control. Pause for vacation, rotate voluntarily, never auto-assign." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="household" eyebrow="HOUSEHOLD AUTOPILOT" title="A home that hums gently" body="Combine routines, checklists and paused automation templates. No spouse is ranked or scored." art="household" variant={0} />
        <LifeSection title="Choose a rhythm template">
          <Row wrap gap={space.xs}>{templates.map((t: any) => <Chip key={t.key} label={t.title} selected={selected === t.key} onPress={() => setSelected(t.key)} />)}</Row>
          <Button label="Add selected rhythm" icon="add-outline" loading={create.isPending} disabled={!selected} onPress={() => create.mutate(selected)} />
          <LifeNotice tone="privacy">Included automation rules are created paused. Nothing is assigned to a spouse automatically.</LifeNotice>
        </LifeSection>
        <LifeSection title={`My autopilots (${configs.length})`}>
          {configs.length === 0 ? <LifeNotice>No autopilots yet. Pick a template above.</LifeNotice> : configs.map((a: any) => (
            <LifeCard key={a.id}>
              <Stack gap={space.xs}>
                <Row wrap gap={space.xs} align="center"><Text variant="cardTitle">{a.title}</Text><Pill label={a.status} tone={a.status === 'active' ? 'successSoft' : 'surfaceMuted'} /><Pill label={a.cadence} tone="surfaceMuted" /></Row>
                <Text variant="small" muted>{a.description}</Text>
                <Text variant="small" muted>{(a.items ?? []).length} checklist items · next run {a.nextRunDate ?? '—'} · rotation {a.rotationEnabled ? 'optional' : 'off'}</Text>
                <Row wrap gap={space.xs}>
                  <Button size="sm" label="Run today" onPress={() => run.mutate(a.id)} />
                  <Button size="sm" variant="secondary" label={a.status === 'active' ? 'Pause' : 'Resume'} onPress={() => update.mutate({ id: a.id, body: { status: a.status === 'active' ? 'paused' : 'active' } })} />
                  <Button size="sm" variant="tertiary" label="Vacation pause" onPress={() => update.mutate({ id: a.id, body: { status: 'vacation', pausedUntil: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) } })} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeSection title="Unassigned responsibility pool" subtitle="Voluntary ownership only — no scores or gender assumptions.">
          {pool.length === 0 ? <LifeNotice>Nothing waiting in the pool.</LifeNotice> : pool.map((r: any) => <LifeCard key={r.id}><Row align="center" gap={space.sm} style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{r.title}</Text><Text variant="small" muted>{r.category?.replaceAll('_', ' ')} · {r.cadence}</Text></Stack><Button size="sm" label="Claim" onPress={() => claim.mutate(r.id)} /></Row></LifeCard>)}
        </LifeSection>
        {(d.suggestions?.suggestions ?? []).length ? <LifeSection title="Availability-aware suggestions"><LifeNotice>{d.suggestions.notice}</LifeNotice>{(d.suggestions.suggestions ?? []).map((s: any) => <LifeCard key={s.responsibilityId}><Text weight="semibold">{s.title}</Text><Text variant="small" muted>Suggested because the current owner marked themselves unavailable. Nothing was reassigned.</Text></LifeCard>)}</LifeSection> : null}
        <LifeNotice tone="privacy">Ownership is voluntary. Workload information is shown only from explicitly shared tasks — never contribution scores or rankings.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Planning Templates ------------------------ */
export function LifeTemplatesScreen() {
  const toast = useToast(); const [category, setCategory] = useState('all'); const [selectedKey, setSelectedKey] = useState(''); const [startDate, setStartDate] = useState(todayIso()); const [preview, setPreview] = useState<any>(null);
  const list = useQuery({ queryKey: ['life', 'templates'], queryFn: () => api.life.templates.list({}) });
  const apps = useQuery({ queryKey: ['life', 'templates', 'applications'], queryFn: api.life.templates.applications });
  const doPreview = useAction(async (key: string) => { const res = await api.life.templates.preview(key, { startDate }); setPreview({ key, res }); return res; });
  const apply = useAction((key: string) => api.life.templates.apply(key, { startDate, selectedModules: ['tasks', 'milestones', 'categories', 'checklists', 'automation', 'budget', 'reminders'] }), { invalidate: [['life', 'templates'], ['life', 'projects'], ['life', 'tasks']], onDone: () => { toast({ message: 'Template applied. Automation rules stay paused until you enable them.', tone: 'success' }); setPreview(null); } });
  const undo = useAction((id: string) => api.life.templates.undo(id), { invalidate: [['life', 'templates'], ['life', 'projects']], onDone: () => toast({ message: 'Template application undone. Existing records were preserved.', tone: 'success' }) });
  if (list.isLoading) return <LifeLoading />;
  if (list.isError || !list.data) return <LifeError message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  const d: any = list.data; const items: any[] = (d.items ?? []).filter((t: any) => category === 'all' || t.category === category);
  const categories = ['all', ...Object.keys(d.counts ?? {})];
  return (
    <Screen title="Life Planning Templates" subtitle="Preview, customize and apply structured plans without overwriting your records." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="TEMPLATE MARKETPLACE" title="Start from a thoughtful plan" body="15 categories including newlywed setup, moving, renovation, travel, anniversary, Ramadan/Eid preparation, pilgrimage planning and family celebrations." art="planning" variant={1} />
        <Row wrap gap={space.xs}>{categories.map((key) => <Chip key={key} label={key === 'all' ? 'All' : key.replaceAll('_', ' ')} selected={category === key} onPress={() => setCategory(key)} />)}</Row>
        <TextField label="Start date for preview/apply (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} />
        <LifeSection title={`Templates (${items.length})`}>
          {items.map((t: any) => (
            <LifeCard key={t.key}>
              <Stack gap={4}>
                <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{t.title}</Text><Pill label={String(t.category).replaceAll('_', ' ')} tone="surfaceMuted" /><Pill label={`v${t.version}`} tone="primarySoft" /></Row>
                <Text variant="small" muted>{t.description}</Text>
                <Text variant="caption" muted>{t.taskCount} tasks · {t.milestoneCount} milestones · {t.automationRuleCount} paused automation suggestions</Text>
                {t.religiousGuidanceReviewRequired ? <LifeNotice>Practical planning only. Religious guidance requires qualified review; consult scholars and official authorities.</LifeNotice> : null}
                <Row wrap gap={space.xs}>
                  <Button size="sm" variant="secondary" label="Preview" onPress={() => doPreview.mutate(t.key)} />
                  <Button size="sm" label="Apply" loading={apply.isPending} onPress={() => apply.mutate(t.key)} />
                </Row>
                {preview?.key === t.key ? (
                  <LifeNotice tone="privacy">Preview: {preview.res.preview?.tasks?.length ?? 0} tasks, {preview.res.preview?.milestones?.length ?? 0} milestones, {preview.res.preview?.automationRules?.length ?? 0} automation rules (all paused), {preview.res.preview?.checklists?.length ?? 0} checklists. Nothing is created until you apply.</LifeNotice>
                ) : null}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeSection title="Applied templates">
          {(apps.data?.items ?? []).length === 0 ? <LifeNotice>No templates applied yet.</LifeNotice> : (apps.data?.items ?? []).map((a: any) => (
            <LifeCard key={a.id}><Row align="center" gap={space.sm} style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{a.templateKey} v{a.templateVersion}</Text><Text variant="small" muted>{a.status} · {formatDate(a.appliedAt, { day: 'numeric', month: 'short' })}</Text></Stack>{a.status === 'applied' ? <Button size="sm" variant="tertiary" label="Undo" loading={undo.isPending} onPress={() => undo.mutate(a.id)} /> : <Pill label="Undone" tone="surfaceMuted" />}</Row></LifeCard>
          ))}
        </LifeSection>
        <LifeNotice tone="privacy">Included automation rules are always added paused. Applying never overwrites existing budgets, tasks or calendars; undoing archives only records created by that application.</LifeNotice>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Moving Home" onPress={() => router.push('/future/moving-home')} /><Button size="sm" variant="secondary" label="Renovation" onPress={() => router.push('/future/renovation')} /><Button size="sm" variant="secondary" label="Projects" onPress={() => router.push('/future/projects')} /></Row>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Smart Inbox & Digests --------------------- */
export function LifeInboxScreen() {
  const toast = useToast(); const [category, setCategory] = useState('all');
  const q = useQuery({ queryKey: ['life', 'inbox', category], queryFn: () => api.life.inbox.list({ category }) });
  const prefs = useQuery({ queryKey: ['life', 'inbox', 'digest'], queryFn: api.life.inbox.digestPreferences });
  const preview = useQuery({ queryKey: ['life', 'inbox', 'digest-preview'], queryFn: () => api.life.inbox.digestPreview('daily') });
  const act = useAction((arg: { id: string; action: string; minutes?: number }) => api.life.inbox.action(arg.id, arg.action, arg.minutes), { invalidate: [['life', 'inbox'], ['life', 'tasks'], ['life', 'command-center']], onDone: () => toast({ message: 'Inbox updated.', tone: 'success' }) });
  const digest = useAction((b: Record<string, unknown>) => api.life.inbox.updateDigestPreferences(b), { invalidate: [['life', 'inbox', 'digest']], onDone: () => toast({ message: 'Digest preferences saved.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const items: any[] = d.items ?? [];
  return (
    <Screen title="Smart Inbox" subtitle="Actionable priorities, invitations, shared updates and gentle planning suggestions." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="SMART INBOX" title="What needs you, calmly" body={`${d.total ?? 0} items · grouped when repetitive · private previews always."`} art="planning" variant={3} />
        <Row wrap gap={space.xs}>{['all', 'attention', 'shared_updates', 'planning_suggestions', 'household', 'projects', 'financial_reminders', 'automation_history'].map((key) => <Chip key={key} label={key === 'all' ? `All (${d.total ?? 0})` : `${key.replaceAll('_', ' ')}${d.counts?.[key] ? ` (${d.counts[key]})` : ''}`} selected={category === key} onPress={() => setCategory(key)} />)}</Row>
        <LifeSection title="Items">
          {items.length === 0 ? <LifeNotice>Nothing needs you right now.</LifeNotice> : items.map((item: any) => (
            <LifeCard key={item.id}>
              <Stack gap={space.xs}>
                <Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{item.title}</Text><Pill label={String(item.category).replaceAll('_', ' ')} tone={item.category === 'attention' ? 'rewardSoft' : 'primarySoft'} /></Row>
                {item.body ? <Text variant="small" muted>{item.body}</Text> : null}
                <Row wrap gap={space.xs}>
                  {['task_assigned', 'trip_invitation', 'responsibility_offered', 'planning_session_invitation'].includes(item.kind) ? <Button size="sm" label="Accept" onPress={() => act.mutate({ id: item.id, action: 'accept' })} /> : null}
                  {['task_assigned', 'trip_invitation', 'responsibility_offered', 'planning_session_invitation'].includes(item.kind) ? <Button size="sm" variant="tertiary" label="Decline" onPress={() => act.mutate({ id: item.id, action: 'decline' })} /> : null}
                  {item.kind === 'automation_confirmation' ? <Button size="sm" label="Review & confirm" onPress={() => act.mutate({ id: item.id, action: 'accept' })} /> : null}
                  {item.kind === 'availability_suggestion' ? <Button size="sm" label="Open Find Time" onPress={() => router.push('/future/find-time')} /> : null}
                  {item.route ? <Button size="sm" variant="tertiary" label="Open" onPress={() => router.push(item.route as never)} /> : null}
                  <Button size="sm" variant="tertiary" label="Snooze 1h" onPress={() => act.mutate({ id: item.id, action: 'snooze', minutes: 60 })} />
                  <Button size="sm" variant="tertiary" label="Dismiss" onPress={() => act.mutate({ id: item.id, action: 'dismiss' })} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        {(d.groups ?? []).length ? <LifeSection title="Grouped updates">{(d.groups ?? []).map((g: any) => <LifeNotice key={g.key}>{g.summary}: {(g.items ?? []).map((i: any) => i.title).join(' · ')}</LifeNotice>)}</LifeSection> : null}
        <LifeSection title="Notification digests">
          {prefs.data ? <Stack gap={space.xs}><Toggle label="Daily neutral digest" hint="Counts only — no amounts, titles, religious practice or relationship notes." value={Boolean((prefs.data as any).dailyEnabled)} onChange={(v) => digest.mutate({ dailyEnabled: v })} /><Toggle label="Weekly neutral digest" value={Boolean((prefs.data as any).weeklyEnabled)} onChange={(v) => digest.mutate({ weeklyEnabled: v })} /></Stack> : null}
          {preview.data ? <LifeNotice tone="privacy">{String((preview.data as any).summaryText ?? '')}</LifeNotice> : null}
        </LifeSection>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Recommendations --------------------------- */
export function LifeRecommendationsScreen() {
  const toast = useToast();
  const q = useQuery({ queryKey: ['life', 'recommendations'], queryFn: api.life.recommendations.get });
  const feedback = useAction((arg: { targetType: 'item' | 'category'; targetId: string; signal: 'more' | 'less' | 'hide' | 'disable_category' | 'reset' }) => api.life.recommendations.feedback(arg), { invalidate: [['life', 'recommendations']], onDone: () => toast({ message: 'Preference updated.', tone: 'success' }) });
  const reset = useAction(async () => api.life.recommendations.reset(), { invalidate: [['life', 'recommendations']], onDone: () => toast({ message: 'Recommendation preferences reset.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const items: any[] = d.items ?? [];
  return (
    <Screen title="Suggested for Us" subtitle="Deterministic suggestions with explanations. You stay in control of what you see." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="PERSONALIZED SUGGESTIONS" title="Thoughtful nudges, never pressure" body="Built from explicit preferences, authorized deadlines and recent shared plans — never private conversations or sensitive traits." art="planning" variant={0} />
        {items.length === 0 ? <LifeNotice>No suggestions right now. Add a date, project or meal plan when it helps and gentle ideas may appear.</LifeNotice> : items.map((r: any) => (
          <LifeCard key={r.key}>
            <Stack gap={space.xs}>
              <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{r.title}</Text><Pill label={String(r.category).replaceAll('_', ' ')} tone="primarySoft" /></Row>
              <Text variant="small" muted>{r.body}</Text>
              <Text variant="caption" muted>Why shown: {r.whyShown}</Text>
              <Row wrap gap={space.xs}>
                <Button size="sm" label="Open" onPress={() => router.push(r.route as never)} />
                <Button size="sm" variant="secondary" label="More like this" onPress={() => feedback.mutate({ targetType: 'item', targetId: r.key, signal: 'more' })} />
                <Button size="sm" variant="tertiary" label="Fewer like this" onPress={() => feedback.mutate({ targetType: 'category', targetId: r.category, signal: 'less' })} />
                <Button size="sm" variant="tertiary" label="Hide" onPress={() => feedback.mutate({ targetType: 'item', targetId: r.key, signal: 'hide' })} />
                <Button size="sm" variant="tertiary" label="Disable category" onPress={() => feedback.mutate({ targetType: 'category', targetId: r.category, signal: 'disable_category' })} />
              </Row>
            </Stack>
          </LifeCard>
        ))}
        <Button variant="secondary" label="Reset all preferences" loading={reset.isPending} onPress={() => reset.mutate(undefined as never)} />
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Unified Search --------------------------- */
export function LifeSearchScreen() {
  const [query, setQuery] = useState(''); const [types, setTypes] = useState<string[]>([]); const [submitted, setSubmitted] = useState('');
  const results = useQuery({ queryKey: ['life', 'search', submitted, types.join(',')], queryFn: () => api.life.search.query(submitted, types), enabled: submitted.length >= 2 });
  const recent = useQuery({ queryKey: ['life', 'search', 'recent'], queryFn: api.life.search.recent });
  const clear = useAction(async () => api.life.search.clearRecent(), { invalidate: [['life', 'search', 'recent']] });
  const typeOptions = ['calendar_event', 'task', 'shopping_list', 'recipe', 'project', 'goal', 'trip', 'inventory', 'document', 'financial_metadata', 'planning_template', 'automation_rule'];
  const d: any = results.data;
  return (
    <Screen title="Search Our Life" subtitle="One authorized search across calendars, tasks, lists, recipes, projects, goals, travel, documents and planning templates." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="UNIFIED SEARCH" title="Find what you saved" body="Searches only records you can access in your couple space. Queries never leave to external AI services." art="planning" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <TextField label="Search" value={query} onChangeText={setQuery} placeholder="electricity, moving home, lentil soup…" onSubmitEditing={() => setSubmitted(query.trim())} returnKeyType="search" autoCapitalize="none" />
            <Row wrap gap={space.xs}>{typeOptions.map((t) => <Chip key={t} label={t.replaceAll('_', ' ')} selected={types.includes(t)} onPress={() => setTypes(types.includes(t) ? types.filter((x) => x !== t) : [...types, t])} />)}</Row>
            <Button label="Search" icon="search-outline" loading={results.isFetching} disabled={query.trim().length < 2} onPress={() => setSubmitted(query.trim())} />
          </Stack>
        </LifeCard>
        {submitted.length >= 2 ? (
          <LifeSection title={`Results${d ? ` (${d.total ?? 0})` : ''}`}>
            {results.isLoading ? <Loading layout="list" /> : !d || (d.items ?? []).length === 0 ? <LifeNotice>No authorized results matched.</LifeNotice> : (d.items ?? []).map((h: any) => (
              <LifeCard key={`${h.type}:${h.id}`} onPress={() => router.push(h.route as never)} label={`Open ${h.title}`}>
                <Stack gap={2}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{h.title}</Text><Pill label={String(h.type).replaceAll('_', ' ')} tone="surfaceMuted" />{h.visibility === 'private' ? <Pill label="Private" tone="surfaceMuted" /> : null}</Row>{h.subtitle ? <Text variant="small" muted>{h.subtitle}</Text> : null}</Stack>
              </LifeCard>
            ))}
          </LifeSection>
        ) : null}
        <LifeSection title="Recent searches" action={<Button size="sm" variant="tertiary" label="Clear" onPress={() => clear.mutate(undefined as never)} />}>
          {(recent.data?.items ?? []).length === 0 ? <LifeNotice>No recent searches.</LifeNotice> : <Row wrap gap={space.xs}>{(recent.data?.items ?? []).map((r: any) => <Chip key={`${r.query}:${r.createdAt}`} label={r.query} onPress={() => { setQuery(r.query); setSubmitted(r.query); }} />)}</Row>}
        </LifeSection>
        <LifeNotice tone="privacy">{d?.privacy ?? 'Private spouse records are never indexed into shared results.'}</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Weekly Review 2.0 ------------------------- */
export function LifeWeeklyReviewScreen() {
  const toast = useToast();
  const q = useQuery({ queryKey: ['life', 'weekly-review'], queryFn: () => api.life.weeklyReview.preview() });
  const prefs = useAction((b: Record<string, unknown>) => api.life.weeklyReview.updatePreferences(b), { invalidate: [['life', 'weekly-review']], onDone: () => toast({ message: 'Review sections updated.', tone: 'success' }) });
  const startSession = useAction(async () => { const d: any = q.data; return api.life.reviews.create({ kind: 'weekly', periodStart: d?.weekStart, notes: 'Started from Weekly Life Review 2.0' }); }, { invalidate: [['life', 'reviews']], onDone: () => toast({ message: 'Weekly review session created. Nothing was assigned automatically.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const sections: any[] = d.sections ?? []; const counts = d.data?.countsOnly ?? {};
  return (
    <Screen title="Weekly Life Review 2.0" subtitle="A guided shared planning session with customizable order and optional sections." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="WEEKLY REVIEW" title="Our week, reviewed gently" body={`${d.weekStart} to ${d.weekEnd} · Shared events, household, meals, shopping, shared budget and goals.`} art="weekly_review" variant={0} />
        <LifeCard>
          <Stack gap={space.xs}>
            <Text variant="cardTitle">Sections</Text>
            {sections.map((s: any) => <Toggle key={s.key} label={`${s.order + 1}. ${s.title} (${s.count})`} value={Boolean(s.included)} onChange={(v) => { const current: string[] = sections.filter((x: any) => x.included).map((x: any) => x.key); const next = v ? [...current, s.key] : current.filter((k) => k !== s.key); prefs.mutate({ includedSections: next }); }} />)}
            <Button size="sm" variant="tertiary" label={'Move “Shopping” earlier'} onPress={() => prefs.mutate({ sectionOrder: ['shopping', ...sections.map((s: any) => s.key).filter((k: string) => k !== 'shopping')] })} />
          </Stack>
        </LifeCard>
        <LifeSection title="Shared summary counts">
          <LifeCard><Stack gap={4}><Text>Shared events: {d.data?.events?.length ?? 0}</Text><Text variant="small" muted>Household responsibilities: {counts.household ?? 0} · Meals planned: {counts.meals ?? 0} · Shopping remaining: {counts.shopping ?? 0}</Text><Text variant="small" muted>Shared budgets: {counts.sharedBudgets ?? 0} · Upcoming shared bills: {counts.upcomingSharedBills ?? 0} · Active shared projects: {counts.activeSharedProjects ?? 0} · Shared goals: {counts.sharedGoals ?? 0}</Text></Stack></LifeCard>
        </LifeSection>
        <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Optional reflection</Text><Text variant="small" muted>{d.reflectionPrompt ?? 'What felt supportive this week, and what would you like to make room for next week?'}</Text><Button label="Start guided review session" loading={startSession.isPending} onPress={() => startSession.mutate(undefined as never)} /></Stack></LifeCard>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        <LifeNotice>{d.notice}</LifeNotice>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Plan Together session" onPress={() => router.push('/future/plan-together')} /><Button size="sm" variant="tertiary" label="Annual Planning" onPress={() => router.push('/future/annual-planning')} /></Row>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Annual Life Planning ---------------------- */
export function LifeAnnualPlanningScreen() {
  const toast = useToast(); const [year, setYear] = useState(String(new Date().getFullYear() + 1)); const [selectedKeys, setSelectedKeys] = useState<string[]>([]); const [book, setBook] = useState<any>(null);
  const options = useQuery({ queryKey: ['life', 'annual-planning', year], queryFn: () => api.life.annualPlanning.options(Number(year) || undefined) });
  const build = useAction(async () => {
    const data: any = options.data?.options ?? {};
    const selected: Record<string, unknown[]> = {};
    for (const key of selectedKeys) selected[key] = (data[key] ?? []).slice(0, 20);
    const res = await api.life.annualPlanning.book({ year: Number(year), title: `${year} — Our Year Ahead`, include: selectedKeys, selected });
    setBook(res); return res;
  }, { onDone: () => toast({ message: 'Annual planning book built from your selected items.', tone: 'success' }) });
  const o: any = options.data?.options ?? {};
  const sectionLabels: Record<string, string> = { memories: 'Selected memories', goals: 'Shared goals', milestones: 'Upcoming milestones', roadmap: 'Future roadmap', majorExpenses: 'Major expenses / shared savings', travel: 'Travel aspirations', home: 'Home & family dates', projects: 'Shared projects', dreamBoard: 'New dream board' };
  return (
    <Screen title="Annual Life Planning" subtitle="An editorial year-ahead book built only from records you explicitly choose." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="ANNUAL PLANNING" title="Our year ahead" body="Review memories, choose shared goals, plan milestones and build a fresh dream board — nothing private is included automatically." art="dream" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <TextField label="Planning year" value={year} onChangeText={setYear} />
            <Text variant="small" muted>Choose sections to include:</Text>
            <Row wrap gap={space.xs}>{Object.keys(sectionLabels).map((key) => <Chip key={key} label={`${sectionLabels[key]} (${(o[key] ?? []).length})`} selected={selectedKeys.includes(key)} onPress={() => setSelectedKeys(selectedKeys.includes(key) ? selectedKeys.filter((k) => k !== key) : [...selectedKeys, key])} />)}</Row>
            <Button label="Build annual planning book" icon="book-outline" loading={build.isPending} disabled={selectedKeys.length === 0} onPress={() => build.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {(options.data as any)?.privacy ? <LifeNotice tone="privacy">{(options.data as any).privacy}</LifeNotice> : null}
        {book?.book ? (
          <LifeSection title={book.book.title}>
            {(book.book.sections ?? []).filter((s: any) => s.included).map((s: any) => (
              <LifeCard key={s.key}><Stack gap={4}><Text variant="cardTitle">{s.title}</Text>{(s.items ?? []).length === 0 ? <Text variant="small" muted>Nothing selected for this section.</Text> : (s.items ?? []).map((item: any, index: number) => <Text key={index} variant="small">• {item.title ?? item.name ?? String(item)}</Text>)}</Stack></LifeCard>
            ))}
            <LifeNotice tone="privacy">{book.book.privacy}</LifeNotice>
            <LifeNotice>{book.book.exportNote}</LifeNotice>
          </LifeSection>
        ) : null}
        <LifeNotice tone="privacy">Private finances, religious practice and relationship notes are never included automatically.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Together Time Planning Sessions ----------- */
export function LifePlanTogetherScreen() {
  const toast = useToast(); const [sessionType, setSessionType] = useState('plan_our_week'); const [title, setTitle] = useState(''); const [note, setNote] = useState('');
  const params = useLocalSearchParams<{ id?: string }>();
  const types = useQuery({ queryKey: ['life', 'plan-together', 'types'], queryFn: api.life.planTogether.types });
  const sessions = useQuery({ queryKey: ['life', 'plan-together', 'sessions'], queryFn: api.life.planTogether.sessions });
  const activeId = params.id || '';
  const detail = useQuery({ queryKey: ['life', 'plan-together', 'session', activeId], queryFn: () => api.life.planTogether.session(activeId), enabled: Boolean(activeId) });
  const create = useAction((type: string) => api.life.planTogether.create({ sessionType: type, title: title.trim() || null }), { invalidate: [['life', 'plan-together']], onDone: (res: any) => { setTitle(''); toast({ message: 'Invitation sent through Together Time.', tone: 'success' }); router.push({ pathname: '/future/plan-together', params: { id: res.id } }); } });
  const respond = useAction((arg: { id: string; response: 'accepted' | 'declined' }) => api.life.planTogether.respond(arg.id, arg.response), { invalidate: [['life', 'plan-together']] });
  const step = useAction((arg: { id: string; body: Record<string, unknown> }) => api.life.planTogether.step(arg.id, arg.body), { invalidate: [['life', 'plan-together']], onDone: () => toast({ message: 'Shared session updated.', tone: 'success' }) });
  const d: any = detail.data; const t: any = types.data; const list: any[] = (sessions.data as any)?.items ?? [];
  const typeDef = (t?.items ?? []).find((x: any) => x.key === sessionType);
  return (
    <Screen title="Together Time Planning" subtitle="Plan the week, meals, a trip or a celebration together with guided shared sessions." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="date" eyebrow="TOGETHER TIME" title="Plan side by side" body="Invitation, acceptance, shared session state, guided steps, pause and reconnect — reusing Together Time realtime infrastructure." art="date" variant={1} />
        {activeId && d ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{d.title}</Text><Pill label={d.status} tone={d.status === 'active' ? 'successSoft' : d.status === 'invited' ? 'rewardSoft' : 'surfaceMuted'} /><Pill label={`v${d.version}`} tone="surfaceMuted" /></Row>
              <Text variant="small" muted>{String(d.sessionType).replaceAll('_', ' ')} · step {d.currentStep + 1} of {(d.steps ?? []).length}</Text>
              {d.status === 'invited' ? <Row gap={space.xs}><Button size="sm" label="Accept" onPress={() => respond.mutate({ id: d.id, response: 'accepted' })} /><Button size="sm" variant="tertiary" label="Decline" onPress={() => respond.mutate({ id: d.id, response: 'declined' })} /></Row> : null}
              {(d.steps ?? []).map((s: any) => (
                <LifeCard key={s.index} tone={s.index === d.currentStep ? '#EEF3FF' : undefined}>
                  <Stack gap={2}><Row gap={space.xs}><Pill label={`Step ${s.index + 1}`} tone={s.done ? 'successSoft' : s.index === d.currentStep ? 'primarySoft' : 'surfaceMuted'} /><Text weight="semibold">{s.title}</Text></Row><Text variant="small" muted>{s.prompt}</Text></Stack></LifeCard>
              ))}
              {d.status === 'active' ? (
                <Stack gap={space.xs}>
                  <TextField label="Shared planning notes" value={note} onChangeText={setNote} placeholder="Saturday tea together, groceries on Friday…" multiline />
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label="Save note" disabled={!note.trim()} onPress={() => { step.mutate({ id: d.id, body: { action: 'update', baseVersion: d.version, sharedState: { notes: { ...(d.sharedState?.notes ?? {}), latest: note.trim() } } } }); setNote(''); }} />
                    <Button size="sm" label="Next step" onPress={() => step.mutate({ id: d.id, body: { action: 'next', baseVersion: d.version } })} />
                    <Button size="sm" variant="tertiary" label="Skip step" onPress={() => step.mutate({ id: d.id, body: { action: 'skip', baseVersion: d.version } })} />
                    <Button size="sm" variant="tertiary" label="Previous" onPress={() => step.mutate({ id: d.id, body: { action: 'previous', baseVersion: d.version } })} />
                    <Button size="sm" variant="tertiary" label={d.pausedAt ? 'Resume' : 'Pause'} onPress={() => step.mutate({ id: d.id, body: { action: d.pausedAt ? 'resume' : 'pause', baseVersion: d.version } })} />
                    <Button size="sm" variant="tertiary" label="Reconnect snapshot" onPress={() => void detail.refetch()} />
                    <Button size="sm" variant="secondary" label="Complete" onPress={() => step.mutate({ id: d.id, body: { action: 'complete', baseVersion: d.version, summary: note.trim() || 'Session completed together.' } })} />
                  </Row>
                  {Object.keys(d.sharedState?.notes ?? {}).length ? <LifeNotice tone="gentle">Shared notes: {Object.values(d.sharedState.notes).join(' · ')}</LifeNotice> : null}
                  {d.summary ? <LifeNotice>Summary: {d.summary}</LifeNotice> : null}
                </Stack>
              ) : null}
              <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
            </Stack>
          </LifeCard>
        ) : null}
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Start a shared planning session</Text>
            <Select label="Session type" value={sessionType} onChange={setSessionType} options={(t?.items ?? []).map((x: any) => ({ value: x.key, label: x.title }))} />
            {typeDef ? <Text variant="small" muted>{typeDef.description} · {typeDef.steps.length} guided steps</Text> : null}
            <TextField label="Optional title" value={title} onChangeText={setTitle} placeholder="Friday evening planning" />
            <Button label="Invite spouse to session" icon="paper-plane-outline" loading={create.isPending} onPress={() => create.mutate(sessionType)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Recent sessions">
          {list.length === 0 ? <LifeNotice>No planning sessions yet.</LifeNotice> : list.map((s: any) => (
            <LifeCard key={s.id} onPress={() => router.push({ pathname: '/future/plan-together', params: { id: s.id } } as never)} label={`Open planning session ${s.title}`}>
              <Row gap={space.sm} align="center" style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{s.title}</Text><Text variant="small" muted>{String(s.sessionType).replaceAll('_', ' ')} · {s.status}</Text></Stack><Pill label={s.status} tone={s.status === 'completed' ? 'successSoft' : 'primarySoft'} /></Row>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeNotice tone="privacy">Only content you enter in the shared session is stored. Private financial, calendar and religious records are never read into the session automatically.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Life Planning Room 2.0 ------------------- */
export function LifeRoomV2Screen() {
  const toast = useToast();
  const q = useQuery({ queryKey: ['life', 'planning-room'], queryFn: api.life.room.get });
  const save = useAction((b: Record<string, unknown>) => api.life.room.update(b), { invalidate: [['life', 'planning-room']], onDone: () => toast({ message: 'Planning room customized.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const prefs = d.preferences ?? {}; const effects: any[] = d.dailyEffects ?? [];
  return (
    <Screen title="Life Planning Room 2.0" subtitle="A calm interactive planning studio — every essential module stays one tap away." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="room" eyebrow="LIFE PLANNING ROOM 2.0" title="Your shared planning studio" body="Warm lighting, interactive objects, optional daily scenes and privacy-safe displays. Customize the room freely." art="room" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Room ambience</Text>
            <Select label="Lighting" value={prefs.lighting ?? 'warm'} onChange={(v) => save.mutate({ lighting: v })} options={[{ value: 'warm', label: 'Warm' }, { value: 'soft', label: 'Soft' }, { value: 'bright', label: 'Bright' }, { value: 'evening', label: 'Evening' }]} />
            <Select label="Theme" value={prefs.theme ?? 'ivory'} onChange={(v) => save.mutate({ theme: v })} options={[{ value: 'ivory', label: 'Warm ivory' }, { value: 'teal', label: 'Deep teal' }, { value: 'blush', label: 'Blush' }, { value: 'navy', label: 'Midnight navy' }]} />
            <Text variant="small" muted>Optional daily scenes (never show private details):</Text>
            {effects.map((e: any) => <Toggle key={e.key} label={`${e.title}${e.active ? ' · available' : ''}`} hint={e.description} value={Boolean(e.enabled)} onChange={(v) => save.mutate({ enabledEffects: v ? [...(prefs.enabledEffects ?? []).filter((k: string) => k !== e.key), e.key] : (prefs.enabledEffects ?? []).filter((k: string) => k !== e.key) })} />)}
          </Stack>
        </LifeCard>
        {(d.displays?.noticeboard ?? []).length || d.displays?.selectedSavingsGoal ? (
          <LifeSection title="Shared scene displays">
            {(d.displays?.noticeboard ?? []).length ? <LifeNotice tone="gentle">Noticeboard (only your own selected reminders): {(d.displays.noticeboard).map((r: any) => r.title).join(' · ')}</LifeNotice> : null}
            {d.displays?.selectedSavingsGoal ? <LifeCard><Text weight="semibold">{d.displays.selectedSavingsGoal.name}</Text><ProgressBar value={(d.displays.selectedSavingsGoal.progressBasisPoints ?? 0) / 10000} label={`${Math.round((d.displays.selectedSavingsGoal.progressBasisPoints ?? 0) / 100)}% shared goal progress`} /><Text variant="caption" muted>{d.displays.selectedSavingsGoal.note}</Text></LifeCard> : null}
          </LifeSection>
        ) : null}
        <LifeSection title="Interactive objects" subtitle="Tap any object to open its module.">
          <Row wrap gap={space.xs}>{(d.objects ?? []).map((o: any) => <Chip key={o.key} label={o.title} onPress={() => router.push(o.route as never)} />)}</Row>
        </LifeSection>
        <LifeNotice tone="privacy">{d.privacy}</LifeNotice>
        <LifeNotice>{d.note}</LifeNotice>
      </Stack>
    </Screen>
  );
}
