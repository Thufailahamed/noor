/** Islamic calendar, learning collections, activities, pilgrimage planning, charity, Zakat foundation and audio index. */
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, DateField, Dialog, EmptyState, ErrorState, Icon, IconButton, Loading, Pill, Row, Segmented, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection, todayIso, useDeenColors } from './shared';
const money = (minor: number, currency: string) => `${(minor / 100).toFixed(2)} ${currency}`;
const toMinor = (major: string) => Math.max(0, Math.round((Number(major.replace(/,/g, '')) || 0) * 100));

// ---- Islamic calendar ------------------------------------------------------------------------------------------
export function DeenCalendarScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const cal = useQuery({ queryKey: ['deen', 'calendar', 'month'], queryFn: () => api.deen.calendar.month() });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [eventDay, setEventDay] = useState<string | null>(todayIso());
  const [hijriMode, setHijriMode] = useState(false);
  const [hijriMonth, setHijriMonth] = useState('9');
  const [hijriDay, setHijriDay] = useState('1');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [note, setNote] = useState('');
  const [yearly, setYearly] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const add = useAction(async () => api.deen.calendar.createEvent({
    title: title.trim(), day: hijriMode ? null : eventDay, hijriMonth: hijriMode ? Number(hijriMonth) : null, hijriDay: hijriMode ? Number(hijriDay) : null,
    visibility, note: note.trim() || null, yearly,
  }), { invalidate: [['deen', 'calendar']], onDone: () => { setTitle(''); setNote(''); toast({ message: 'Calendar event saved.', tone: 'success' }); } });
  const remove = useAction(async (id: string) => api.deen.calendar.deleteEvent(id), { invalidate: [['deen', 'calendar']], onDone: () => setConfirmDelete(null) });
  if (cal.isLoading) return <Loading layout="cards" />;
  if (cal.isError || !cal.data) return <ErrorState message={errorText(cal.error)} onRetry={() => void cal.refetch()} />;
  const d = cal.data;
  const selected = d.days.find((x) => x.day === selectedDay) ?? d.days.find((x) => x.day === d.today) ?? d.days[0];
  const dayNum = (day: string) => Number(day.slice(8, 10));
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="calendar" eyebrow={d.hijriToday.formatted} title="Islamic calendar" body="Calculated Hijri dates, occasions and your own events — with local adjustment." />
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Stack gap={2}><Text variant="label" color={c.emerald}>{d.month}</Text><Text variant="cardTitle">{d.hijriToday.formatted}</Text></Stack>
            <DeenPill label={d.method === 'umm_al_qura' ? 'Umm al-Qura' : 'Calculated'} tone="gold" />
          </Row>
          <Text variant="caption" muted>{d.notice}</Text>
          <Row wrap gap={4}>
            {d.days.map((day) => {
              const active = selected?.day === day.day;
              const isToday = day.day === d.today;
              return (
                <Pressable key={day.day} accessibilityRole="button" accessibilityLabel={`${day.day}, ${day.formatted}${day.occasions.length ? `, ${day.occasions.map((o) => o.name).join(', ')}` : ''}`} onPress={() => setSelectedDay(day.day)}
                  style={[styles.dayCell, { backgroundColor: active ? c.emerald : day.ramadan ? c.soft : c.card, borderColor: isToday ? c.gold : c.border, borderWidth: isToday ? 1.5 : StyleSheet.hairlineWidth }]}>
                  <Text variant="caption" weight="bold" color={active ? '#FFFDF7' : c.text}>{dayNum(day.day)}</Text>
                  <Text variant="caption" color={active ? '#E7F0E9' : c.muted} style={{ fontSize: 10 }}>{day.hijri.day}</Text>
                </Pressable>
              );
            })}
          </Row>
        </Stack>
      </DeenCard>
      {selected ? (
        <DeenCard>
          <Stack gap={space.xs}>
            <Text variant="label" color={c.emerald}>{selected.formatted}</Text>
            {selected.occasions.length ? selected.occasions.map((o) => (
              <Stack key={o.id} gap={1}><Text weight="semibold">{o.name}</Text><Text variant="caption" muted>Source: {o.source}</Text></Stack>
            )) : <Text variant="small" muted>No calculated occasion on this day.</Text>}
            {d.events.filter((e) => e.day === selected.day).map((e) => (
              <Row key={e.id} style={{ justifyContent: 'space-between' }}><Text variant="small" color={c.gold}>Your event: {e.title}</Text><DeenPill label={e.visibility === 'shared' ? 'Shared' : 'Private'} tone={e.visibility === 'shared' ? 'gold' : 'soft'} /></Row>
            ))}
          </Stack>
        </DeenCard>
      ) : null}
      <DeenSection title="Upcoming Islamic occasions" subtitle="Calculated dates. Local moon sighting or authority may differ by a day.">
        {d.upcoming.map((o) => (
          <DeenCard key={o.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{o.name}</Text><Text variant="small" muted>{o.about}</Text><Text variant="caption" muted>{o.start} · {o.source}</Text></Stack>
              <Pill label={o.inDays === 0 ? 'Today' : `in ${o.inDays}d`} tone="surface" />
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Add a personal event" subtitle="Quran study, family gathering, lecture, Hajj preparation, charity activity…">
        <TextField label="Event title" value={title} onChangeText={setTitle} placeholder="Family iftar" maxLength={120} />
        <Toggle label="Use a recurring Hijri date" hint="Otherwise choose a Gregorian date." value={hijriMode} onChange={setHijriMode} />
        {hijriMode ? (
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><Select label="Hijri month" value={hijriMonth} onChange={setHijriMonth} options={['Muharram', 'Safar', "Rabi' al-Awwal", "Rabi' al-Thani", 'Jumada al-Ula', 'Jumada al-Akhirah', 'Rajab', "Sha'ban", 'Ramadan', 'Shawwal', "Dhu al-Qa'dah", 'Dhu al-Hijjah'].map((m, i) => ({ value: String(i + 1), label: m }))} /></View>
            <View style={{ flex: 1 }}><TextField label="Hijri day (1–30)" value={hijriDay} onChangeText={setHijriDay} keyboardType="number-pad" /></View>
          </Row>
        ) : <DateField label="Gregorian day" value={eventDay} onChange={setEventDay} />}
        <Select label="Visibility" value={visibility} onChange={(v) => setVisibility(v)} options={[{ value: 'private', label: 'Private — only me' }, { value: 'shared', label: 'Shared with my spouse' }]} />
        <TextField label="Note (optional)" value={note} onChangeText={setNote} placeholder="Anything to remember" maxLength={500} />
        <Toggle label="Repeats yearly" value={yearly} onChange={setYearly} />
        <Button label="Add event" icon="add-circle-outline" loading={add.isPending} disabled={!title.trim()} onPress={() => add.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Your events" subtitle="Private events stay visible only to you.">
        {d.events.length === 0 ? <Text variant="small" muted>No personal events yet.</Text> : d.events.map((e) => (
          <DeenCard key={e.id}>
            <Row gap={space.sm}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold">{e.title}</Text>
                <Text variant="caption" muted>{e.day ?? `Hijri ${e.hijriDay}/${e.hijriMonth}${e.yearly ? ' yearly' : ''}`} · {e.visibility === 'shared' ? 'Shared' : 'Private'}{e.note ? ` · ${e.note}` : ''}</Text>
              </Stack>
              <IconButton icon="trash-outline" size={36} label={`Delete ${e.title}`} onPress={() => setConfirmDelete(e.id)} />
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <Dialog visible={Boolean(confirmDelete)} title="Delete this event?" confirmLabel="Delete" destructive onConfirm={() => confirmDelete && remove.mutate(confirmDelete)} onClose={() => setConfirmDelete(null)} />
    </Stack>
  );
}

// ---- Learning collections -------------------------------------------------------------------------------------
export function LearningScreen() {
  const c = useDeenColors();
  const params = useLocalSearchParams<{ key?: string }>();
  const list = useQuery({ queryKey: ['deen', 'learning', 'list'], queryFn: api.deen.learning.list });
  const collection = useQuery({ queryKey: ['deen', 'learning', 'collection', params.key], queryFn: () => api.deen.learning.collection(params.key!), enabled: Boolean(params.key) });
  if (params.key) {
    if (collection.isLoading) return <Loading layout="cards" />;
    if (collection.isError || !collection.data) return <ErrorState message={errorText(collection.error)} onRetry={() => void collection.refetch()} />;
    const { collection: col, lessons, notice } = collection.data;
    return (
      <Stack gap={space.md}>
        <DeenHero variant="learn" eyebrow={col.category.toUpperCase()} title={col.title} body={col.description} />
        <DeenNotice>{notice}</DeenNotice>
        {lessons.map((l) => (
          <DeenCard key={l.id} onPress={() => router.push({ pathname: '/deen/lesson', params: { id: l.id } })} label={`Open lesson ${l.title}`}>
            <Row gap={space.sm}>
              <View style={[styles.numBadge, { backgroundColor: l.completedAt ? c.emerald : c.soft }]}><Text variant="caption" weight="bold" color={l.completedAt ? '#FFFDF7' : c.emerald}>{l.position + 1}</Text></View>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle">{l.title}</Text>
                <Text variant="small" muted numberOfLines={2}>{l.summary}</Text>
                <Text variant="caption" muted>{l.estimatedMinutes} min · {l.classification} · {l.completedAt ? 'Completed' : l.saved ? 'Saved' : 'Not started'}</Text>
              </Stack>
              <Icon name="chevron-forward" size={18} color={c.muted} />
            </Row>
          </DeenCard>
        ))}
        <Button variant="secondary" label="Back to collections" icon="arrow-back-outline" onPress={() => router.replace('/deen/learning')} />
      </Stack>
    );
  }
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="learn" eyebrow="KNOWLEDGE LIBRARY" title="Islamic learning" body="Short, clearly labelled lessons for a merciful, peaceful marriage." />
      <DeenNotice>{list.data.notice}</DeenNotice>
      <DeenNotice icon="shield-checkmark-outline">These collections are editorial relationship education, not religious rulings or therapy. Coercion, abuse, surveillance or fear are never part of a healthy marriage; if you feel unsafe, seek trusted or professional support.</DeenNotice>
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="primary" icon="compass-outline" label="Islamic Discovery" onPress={() => router.push('/deen/discovery')} />
        <Button size="sm" variant="secondary" icon="leaf-outline" label="Sunnah-inspired activities" onPress={() => router.push('/deen/activities')} />
        <Button size="sm" variant="secondary" icon="images-outline" label="Reflection cards" onPress={() => router.push('/deen/reflection-cards')} />
      </Row>
      {list.data.items.map((col) => (
        <DeenCard key={col.id} onPress={() => router.push({ pathname: '/deen/learning', params: { key: col.key } })} label={`Open collection ${col.title}`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="label" color={c.gold}>{col.category.toUpperCase()}</Text>
              <DeenPill label={col.reviewStatus === 'editorial_approved' ? 'Editorial guidance' : 'Reviewed'} tone="soft" />
            </Row>
            <Text variant="headline">{col.title}</Text>
            <Text variant="small" muted>{col.description}</Text>
            <ProgressBarRow value={col.lessonCount ? col.completedCount / col.lessonCount : 0} label={`${col.completedCount}/${col.lessonCount} lessons`} color={c.emerald} />
            <Text variant="caption" muted>{col.lessonCount} lessons · {col.savedCount} saved</Text>
          </Stack>
        </DeenCard>
      ))}
    </Stack>
  );
}

function ProgressBarRow({ value, label, color }: { value: number; label: string; color: string }) {
  const c = useDeenColors();
  return (
    <Row gap={space.xs}>
      <View style={[styles.progressTrack, { backgroundColor: c.soft }]}><View style={[styles.progressFill, { width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, backgroundColor: color }]} /></View>
      <Text variant="caption" muted>{label}</Text>
    </Row>
  );
}

export function LessonScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const lesson = useQuery({ queryKey: ['deen', 'learning', 'lesson', id], queryFn: () => api.deen.learning.lesson(id), enabled: Boolean(id) });
  const [reflection, setReflection] = useState('');
  const [inited, setInited] = useState(false);
  useEffect(() => { if (lesson.data && !inited) { setInited(true); setReflection(lesson.data.lesson.reflection ?? ''); } }, [lesson.data, inited]);
  const save = useAction(async (b: { saved?: boolean; completed?: boolean; reflection?: string | null; shared?: boolean }) => api.deen.learning.saveProgress(id, b), { invalidate: [['deen', 'learning']], onDone: () => toast({ message: 'Lesson progress saved.', tone: 'success' }) });
  if (lesson.isLoading) return <Loading layout="cards" />;
  if (lesson.isError || !lesson.data) return <ErrorState message={errorText(lesson.error)} onRetry={() => void lesson.refetch()} />;
  const l = lesson.data.lesson;
  return (
    <Stack gap={space.md}>
      <DeenCard>
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between' }}>
            <DeenPill label={l.classification === 'editorial' ? 'Editorial guidance' : l.classification} tone="gold" />
            <Text variant="caption" muted>{l.estimatedMinutes} min read</Text>
          </Row>
          <Text variant="headline">{l.title}</Text>
          <Text variant="small" muted>{l.summary}</Text>
          <Text color={c.text} style={{ lineHeight: 26, fontSize: 16 }}>{l.body}</Text>
          {l.citations.length ? <Text variant="caption" muted>Citations: {l.citations.join(' · ')}</Text> : <Text variant="caption" muted>Original NOOR editorial writing · no religious ruling claim.</Text>}
          <Text variant="caption" muted>Review status: {l.reviewStatus}</Text>
        </Stack>
      </DeenCard>
      {l.reflectionQuestions?.length || l.discussionPrompts?.length ? (
        <DeenCard>
          <Stack gap={space.sm}>
            {l.reflectionQuestions?.length ? (
              <Stack gap={4}>
                <Text variant="label" color={c.gold}>OPTIONAL REFLECTION QUESTIONS</Text>
                {l.reflectionQuestions.map((q) => <Text key={q} variant="small" color={c.text}>• {q}</Text>)}
              </Stack>
            ) : null}
            {l.discussionPrompts?.length ? (
              <Stack gap={4}>
                <Text variant="label" color={c.emerald}>DISCUSS TOGETHER (OPTIONAL)</Text>
                {l.discussionPrompts.map((q) => <Text key={q} variant="small" color={c.text}>• {q}</Text>)}
              </Stack>
            ) : null}
            <Button size="sm" variant="secondary" icon="people-outline" label="Shared session ideas" onPress={() => router.push('/deen/ramadan-sessions')} />
          </Stack>
        </DeenCard>
      ) : null}
      <DeenCard>
        <Stack gap={space.sm}>
          <TextField label="Private reflection (optional)" value={reflection} onChangeText={setReflection} placeholder="What do you want to remember or try this week?" multiline maxLength={2000} />
          <Row wrap gap={space.xs}>
            <Button size="sm" variant={l.saved ? 'primary' : 'secondary'} label={l.saved ? 'Saved' : 'Save lesson'} icon={l.saved ? 'bookmark' : 'bookmark-outline'} onPress={() => save.mutate({ saved: !l.saved })} />
            <Button size="sm" variant={l.completedAt ? 'primary' : 'secondary'} label={l.completedAt ? 'Completed' : 'Mark complete'} icon="checkmark-circle-outline" onPress={() => save.mutate({ completed: !l.completedAt })} />
            <Button size="sm" variant="secondary" label="Save reflection" icon="save-outline" loading={save.isPending} onPress={() => save.mutate({ reflection: reflection.trim() || null })} />
            {l.reflection ? <Button size="sm" variant={l.sharedReflection ? 'primary' : 'outline'} label={l.sharedReflection ? 'Reflection shared' : 'Share reflection'} icon="people-outline" onPress={() => save.mutate({ reflection: reflection.trim() || null, shared: !l.sharedReflection })} /> : null}
          </Row>
          <DeenNotice>Reflections are private by default. Sharing a reflection makes only that reflection visible to your spouse. Completing a lesson never guarantees any outcome and is not a substitute for qualified counselling or religious advice.</DeenNotice>
        </Stack>
      </DeenCard>
    </Stack>
  );
}

// ---- Sunnah-inspired activities -------------------------------------------------------------------------------
export function ActivitiesScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const list = useQuery({ queryKey: ['deen', 'activities'], queryFn: api.deen.activities.list });
  const [reflectionKey, setReflectionKey] = useState<string | null>(null);
  const [reflection, setReflection] = useState('');
  const act = useAction(async ({ key, action, reflection: ref }: { key: string; action: 'save' | 'unsave' | 'suggest' | 'accept' | 'decline' | 'complete' | 'reset'; reflection?: string | null }) => api.deen.activities.action(key, { action, reflection: ref }), { invalidate: [['deen', 'activities'], ['deen', 'dashboard']], onDone: () => { setReflectionKey(null); setReflection(''); toast({ message: 'Activity updated.', tone: 'success' }); } });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="learn" eyebrow="KINDNESS, GENTLY" title="Sunnah-inspired activities" body="Practical ideas for care and connection. Only verified, reviewed items are labelled Sunnah." />
      <DeenNotice>{list.data.notice}</DeenNotice>
      {list.data.items.map((a) => (
        <DeenCard key={a.key}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text variant="cardTitle" style={{ flex: 1 }}>{a.title}</Text>
              <DeenPill label={a.classification === 'sunnah' ? 'Sunnah (sourced)' : a.classification === 'beneficial' ? 'Beneficial idea' : 'Editorial'} tone={a.classification === 'sunnah' ? 'gold' : 'soft'} />
            </Row>
            <Text variant="small" muted>{a.description}</Text>
            {a.source ? <Text variant="caption" color={c.gold}>Source: {a.source}</Text> : null}
            <Text variant="caption" muted>Status: {a.statusForCouple}{a.saved ? ' · saved' : ''}{a.completedAt ? ` · completed ${new Date(a.completedAt).toLocaleDateString()}` : ''}</Text>
            {a.reflection ? <Text variant="caption" color={c.emerald}>Reflection: {a.reflection}</Text> : null}
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" label={a.saved ? 'Unsave' : 'Save'} icon={a.saved ? 'bookmark' : 'bookmark-outline'} onPress={() => act.mutate({ key: a.key, action: a.saved ? 'unsave' : 'save' })} />
              {a.statusForCouple === 'available' || a.statusForCouple === 'saved' ? <Button size="sm" variant="secondary" label="Suggest to spouse" icon="paper-plane-outline" onPress={() => act.mutate({ key: a.key, action: 'suggest' })} /> : null}
              {a.statusForCouple === 'suggested' ? (
                <>
                  <Button size="sm" label="Accept" icon="checkmark-circle-outline" onPress={() => act.mutate({ key: a.key, action: 'accept' })} />
                  <Button size="sm" variant="outline" label="Decline" onPress={() => act.mutate({ key: a.key, action: 'decline' })} />
                </>
              ) : null}
              {['accepted', 'saved', 'available'].includes(a.statusForCouple) ? <Button size="sm" variant="secondary" label="Complete" icon="checkmark-done-outline" onPress={() => setReflectionKey(a.key)} /> : null}
              {a.statusForCouple === 'completed' ? <Button size="sm" variant="outline" label="Reset" onPress={() => act.mutate({ key: a.key, action: 'reset' })} /> : null}
            </Row>
            {reflectionKey === a.key ? (
              <Stack gap={space.xs}>
                <TextField label="Optional reflection" value={reflection} onChangeText={setReflection} placeholder="How did it feel? What did you notice?" multiline maxLength={1200} />
                <Button size="sm" label="Save as complete" loading={act.isPending} onPress={() => act.mutate({ key: a.key, action: 'complete', reflection: reflection.trim() || null })} />
              </Stack>
            ) : null}
          </Stack>
        </DeenCard>
      ))}
      <DeenNotice>No photo proof, spouse verification or religious merit score is required. Completing an activity is a personal marker only.</DeenNotice>
    </Stack>
  );
}

// ---- Hajj & Umrah planning ------------------------------------------------------------------------------------
export function PilgrimageScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const me = useMe();
  const overview = useQuery({ queryKey: ['deen', 'pilgrimage'], queryFn: api.deen.pilgrimage.overview });
  const [kind, setKind] = useState<'hajj' | 'umrah'>('umrah');
  const [title, setTitle] = useState('');
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [itemLabel, setItemLabel] = useState('');
  const [itemOwner, setItemOwner] = useState<'shared' | 'mine'>('shared');
  const [checklist, setChecklist] = useState<{ id: string; label: string; done: boolean; owner: 'shared' | 'mine' }[]>([]);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const create = useAction(async () => api.deen.pilgrimage.createPlan({ kind, title: title.trim(), targetDate, notes: notes.trim() || null, checklist }), { invalidate: [['deen', 'pilgrimage']], onDone: () => { setTitle(''); setNotes(''); setChecklist([]); setTargetDate(null); toast({ message: 'Pilgrimage plan saved.', tone: 'success' }); } });
  const update = useAction(async ({ id, checklist: list }: { id: string; checklist: { id: string; label: string; done: boolean; owner: 'shared' | 'mine' | 'partner' }[] }) => api.deen.pilgrimage.updatePlan(id, { checklist: list }), { invalidate: [['deen', 'pilgrimage']] });
  const remove = useAction(async (id: string) => api.deen.pilgrimage.deletePlan(id), { invalidate: [['deen', 'pilgrimage']], onDone: () => setConfirmId(null) });
  const addChecklistItem = () => { if (!itemLabel.trim()) return; setChecklist((l) => [...l, { id: `${Date.now()}-${l.length}`, label: itemLabel.trim(), done: false, owner: itemOwner }]); setItemLabel(''); };
  if (overview.isLoading) return <Loading layout="cards" />;
  if (overview.isError || !overview.data) return <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />;
  const d = overview.data;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dashboard" eyebrow="A MEANINGFUL JOURNEY" title="Hajj & Umrah Together" body="Prepare practically, learn gently and plan side by side — without fabricated rituals or costs." />
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="primary" icon="airplane-outline" label="Open travel mode" onPress={() => router.push('/deen/pilgrimage-travel')} />
        <Button size="sm" variant="secondary" icon="wallet-outline" label="Savings goals" onPress={() => router.push('/deen/savings')} />
      </Row>
      <DeenNotice tone="gold">{d.notice}</DeenNotice>
      {me.data?.couple?.status !== 'paired' ? <DeenNotice icon="people-outline">A couple space is needed to save a shared pilgrimage plan.</DeenNotice> : null}
      <DeenSection title="Your plans">
        {d.plans.length === 0 ? <Text variant="small" muted>No Hajj or Umrah plan yet. Create one below.</Text> : d.plans.map((p) => (
          <DeenCard key={p.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle">{p.title}</Text><Text variant="caption" muted>{p.kind === 'hajj' ? 'Hajj' : 'Umrah'} · {p.targetDate ?? (p.targetYear ? `${p.targetYear}` : 'date not set')} · {p.status}</Text></Stack>
                <IconButton icon="trash-outline" size={36} label={`Delete ${p.title}`} onPress={() => setConfirmId(p.id)} />
              </Row>
              {p.checklist.map((item) => (
                <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} onPress={() => update.mutate({ id: p.id, checklist: p.checklist.map((x) => ({ ...x, done: x.id === item.id ? !x.done : x.done, owner: x.owner ?? 'shared' })) })}
                  style={[styles.checkRow, { backgroundColor: c.soft }]}>
                  <Icon name={item.done ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={item.done ? c.emerald : c.muted} />
                  <Text variant="small" style={{ flex: 1, textDecorationLine: item.done ? 'line-through' : 'none' }}>{item.label}</Text>
                  <Text variant="caption" muted>{item.owner === 'shared' ? 'Shared' : item.owner === 'mine' ? 'Mine' : 'Spouse'}</Text>
                </Pressable>
              ))}
              {p.notes ? <Text variant="small" muted>{p.notes}</Text> : null}
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      {me.data?.couple?.status === 'paired' ? (
        <DeenSection title="Create a plan" subtitle="Documents, packing, preparation and reminders — all user-entered.">
          <Select label="Pilgrimage" value={kind} onChange={(v) => setKind(v)} options={[{ value: 'umrah', label: 'Umrah' }, { value: 'hajj', label: 'Hajj' }]} />
          <TextField label="Plan title" value={title} onChangeText={setTitle} placeholder="Our first Umrah" maxLength={120} />
          <DateField label="Target travel date (optional)" value={targetDate} onChange={setTargetDate} />
          <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Travel documents, itinerary notes, important contacts you entered…" multiline maxLength={2000} />
          <Row gap={space.sm}>
            <View style={{ flex: 2 }}><TextField label="Checklist item" value={itemLabel} onChangeText={setItemLabel} placeholder="Passports" /></View>
            <View style={{ flex: 1 }}><Select label="Owner" value={itemOwner} onChange={(v) => setItemOwner(v)} options={[{ value: 'shared', label: 'Shared' }, { value: 'mine', label: 'Personal' }]} /></View>
          </Row>
          <Button size="sm" variant="secondary" label="Add checklist item" icon="add-circle-outline" onPress={addChecklistItem} />
          {checklist.map((item) => <Text key={item.id} variant="caption" muted>• {item.label} ({item.owner === 'shared' ? 'shared' : 'personal to you'})</Text>)}
          <Button label="Save pilgrimage plan" icon="save-outline" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
        </DeenSection>
      ) : null}
      <DeenSection title="Reviewed pilgrimage guides" subtitle="Only content that passes qualified religious review is published.">
        {d.guides.length ? d.guides.map((g) => <DeenCard key={g.id}><Text variant="cardTitle">{g.title}</Text><Text variant="caption" muted>Review status: {g.reviewStatus}</Text></DeenCard>) : (
          <DeenNotice icon="time-outline">No reviewed ritual guide is published yet. {d.pendingGuides.length} draft guide{d.pendingGuides.length === 1 ? '' : 's'} remain unpublished pending qualified scholarly review. Nothing here invents religious requirements or steps.</DeenNotice>
        )}
      </DeenSection>
      <DeenSection title="Official resources" subtitle="Always check current official information — requirements and costs change.">
        {d.resources.map((r) => (
          <DeenCard key={r.url} onPress={() => void Linking.openURL(r.url).catch(() => undefined)} label={`Open ${r.name}`}>
            <Row gap={space.sm}><Icon name="globe-outline" size={20} color={c.emerald} /><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{r.name}</Text><Text variant="caption" muted>{r.note}</Text></Stack><Icon name="open-outline" size={16} color={c.muted} /></Row>
          </DeenCard>
        ))}
      </DeenSection>
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="wallet-outline" label="Pilgrimage savings" onPress={() => router.push('/deen/savings')} />
        <Button size="sm" variant="secondary" icon="heart-outline" label="Relevant duas" onPress={() => router.push('/deen/duas')} />
      </Row>
      <Dialog visible={Boolean(confirmId)} title="Delete this pilgrimage plan?" confirmLabel="Delete" destructive onConfirm={() => confirmId && remove.mutate(confirmId)} onClose={() => setConfirmId(null)} />
    </Stack>
  );
}

export function SavingsScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const goals = useQuery({ queryKey: ['deen', 'savings'], queryFn: api.deen.pilgrimage.savings });
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<'hajj' | 'umrah' | 'other'>('umrah');
  const [target, setTarget] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const [contribGoal, setContribGoal] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const create = useAction(async () => api.deen.pilgrimage.createSavingsGoal({ kind, title: title.trim(), targetMinor: toMinor(target), currency: currency.toUpperCase(), targetDate }), { invalidate: [['deen', 'savings']], onDone: () => { setTitle(''); setTarget(''); toast({ message: 'Savings goal created.', tone: 'success' }); } });
  const add = useAction(async (goalId: string) => api.deen.pilgrimage.addContribution(goalId, { amountMinor: toMinor(amount), note: privateNote.trim() || null, visibility }), { invalidate: [['deen', 'savings']], onDone: () => { setAmount(''); setPrivateNote(''); setContribGoal(null); toast({ message: visibility === 'shared' ? 'Shared contribution recorded.' : 'Private contribution recorded.', tone: 'success' }); } });
  const removeContrib = useAction(async (id: string) => api.deen.pilgrimage.deleteContribution(id), { invalidate: [['deen', 'savings']] });
  if (goals.isLoading) return <Loading layout="cards" />;
  if (goals.isError || !goals.data) return <ErrorState message={errorText(goals.error)} onRetry={() => void goals.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="dashboard" eyebrow="MANUAL PLANNING ONLY" title="Pilgrimage savings" body="No bank connection, no money movement, no stored banking credentials." />
      <DeenNotice tone="gold">All amounts are user-entered estimates. Individual contributions are private unless you explicitly share them. Shared progress only adds contributions marked shared.</DeenNotice>
      <DeenSection title="Create a savings goal">
        <Select label="Goal kind" value={kind} onChange={(v) => setKind(v)} options={[{ value: 'umrah', label: 'Umrah' }, { value: 'hajj', label: 'Hajj' }, { value: 'other', label: 'Other' }]} />
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Umrah fund" maxLength={120} />
        <Row gap={space.sm}>
          <View style={{ flex: 2 }}><TextField label="Target amount" value={target} onChangeText={setTarget} placeholder="5000" keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><TextField label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} /></View>
        </Row>
        <DateField label="Target date (optional)" value={targetDate} onChange={setTargetDate} />
        <Button label="Create savings goal" icon="wallet-outline" loading={create.isPending} disabled={!title.trim() || toMinor(target) <= 0} onPress={() => create.mutate(undefined as never)} />
      </DeenSection>
      {goals.data.items.length === 0 ? <EmptyState art="goals" title="No savings goals yet" body="A simple manual tracker for a future pilgrimage — no bank links." /> : goals.data.items.map((g) => (
        <DeenCard key={g.id}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle">{g.title}</Text><DeenPill label={g.kind} tone="gold" /></Row>
            <Text variant="small" muted>Shared progress: {money(g.totalSharedMinor, g.currency)} of {money(g.targetMinor, g.currency)}{g.targetDate ? ` · by ${g.targetDate}` : ''}</Text>
            <Text variant="small" color={c.emerald}>Your personal total: {money(g.myContributionMinor, g.currency)}</Text>
            <ProgressBarRow value={g.totalSharedMinor / g.targetMinor} label={`${Math.min(100, Math.round((g.totalSharedMinor / g.targetMinor) * 100))}% shared`} color={c.emerald} />
            {g.contributions.map((ct) => (
              <Row key={ct.id} style={[styles.subRow, { backgroundColor: c.soft }]}>
                <Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold">{ct.mine ? 'You' : 'Your spouse'} · {money(ct.amountMinor, g.currency)}</Text><Text variant="caption" muted>{ct.visibility === 'shared' ? 'Shared' : 'Private'}{ct.note ? ` · ${ct.note}` : ''} · {new Date(ct.createdAt).toLocaleDateString()}</Text></Stack>
                {ct.mine ? <IconButton icon="trash-outline" size={32} label="Delete contribution" onPress={() => removeContrib.mutate(ct.id)} /> : null}
              </Row>
            ))}
            {contribGoal === g.id ? (
              <Stack gap={space.xs}>
                <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="100" /></View></Row>
                <TextField label="Note (optional)" value={privateNote} onChangeText={setPrivateNote} maxLength={300} />
                <Segmented value={visibility} onChange={setVisibility} label="Contribution privacy" options={[{ value: 'private', label: 'Private', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Shared', icon: 'people-outline' }]} />
                <DeenNotice>{visibility === 'shared' ? 'This amount and note will be visible to your spouse and added to shared progress.' : 'This amount stays visible only to you and is not added to shared progress.'}</DeenNotice>
                <Button size="sm" label="Save contribution" loading={add.isPending} disabled={toMinor(amount) <= 0} onPress={() => add.mutate(g.id)} />
              </Stack>
            ) : <Button size="sm" variant="secondary" label="Add contribution" icon="add-circle-outline" onPress={() => { setContribGoal(g.id); setVisibility('private'); }} />}
          </Stack>
        </DeenCard>
      ))}
      <DeenNotice>App integration with shared finance arrives in a later phase. Nothing here connects to a bank or moves money.</DeenNotice>
    </Stack>
  );
}

// ---- Sadaqah Together -----------------------------------------------------------------------------------------
export function CharityScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const overview = useQuery({ queryKey: ['deen', 'charity'], queryFn: api.deen.charity.overview });
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('sadaqah');
  const [target, setTarget] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('shared');
  const [note, setNote] = useState('');
  const [intentionId, setIntentionId] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [contribNote, setContribNote] = useState('');
  const [contribVisibility, setContribVisibility] = useState<'private' | 'shared'>('private');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const createIntention = useAction(async () => api.deen.charity.createIntention({ title: title.trim(), category, currency: currency.toUpperCase(), targetMinor: target.trim() ? toMinor(target) : null, visibility, note: note.trim() || null }), { invalidate: [['deen', 'charity']], onDone: () => { setTitle(''); setTarget(''); setNote(''); toast({ message: 'Charity intention saved.', tone: 'success' }); } });
  const addContribution = useAction(async () => api.deen.charity.createContribution({ intentionId, amountMinor: toMinor(amount), currency: currency.toUpperCase(), note: contribNote.trim() || null, visibility: contribVisibility }), { invalidate: [['deen', 'charity']], onDone: () => { setAmount(''); setContribNote(''); toast({ message: contribVisibility === 'shared' ? 'Contribution shared.' : 'Contribution kept private.', tone: 'success' }); } });
  const removeContribution = useAction(async (id: string) => api.deen.charity.deleteContribution(id), { invalidate: [['deen', 'charity']] });
  if (overview.isLoading) return <Loading layout="cards" />;
  if (overview.isError || !overview.data) return <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />;
  const d = overview.data;
  const activeCurrency = currency.toUpperCase();
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="duas" eyebrow="SADAQAH TOGETHER" title="Giving, quietly" body="A private and shared planning journal. No donations are processed here, and nothing is compared." />
      <DeenNotice tone="gold">{d.notice}</DeenNotice>
      <DeenNotice>We do not claim any contribution has been accepted, and amounts are never compared between spouses or rewarded with coins. Individual contributions stay private unless you share them.</DeenNotice>
      <DeenSection title="Create a charity intention">
        <TextField label="Intention title" value={title} onChangeText={setTitle} placeholder="Sadaqah jar for the mosque fund" maxLength={120} />
        <Select label="Category" value={category} onChange={(v) => setCategory(v)} options={['sadaqah', 'zakat_foundation', 'ramadan', 'orphans', 'food', 'education', 'health', 'family', 'other'].map((x) => ({ value: x, label: x.replace('_', ' ') }))} />
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Target (optional)" value={target} onChangeText={setTarget} placeholder="500" keyboardType="decimal-pad" /></View>
          <View style={{ width: 90 }}><TextField label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} /></View>
        </Row>
        <Segmented value={visibility} onChange={setVisibility} label="Intention visibility" options={[{ value: 'private', label: 'Private', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Shared with spouse', icon: 'people-outline' }]} />
        <TextField label="Note (optional)" value={note} onChangeText={setNote} maxLength={600} />
        <Button label="Save charity intention" icon="hand-left-outline" loading={createIntention.isPending} disabled={!title.trim()} onPress={() => createIntention.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Contributions" subtitle="Record voluntary contributions in your own words and amounts.">
        <Select label="For intention (optional)" value={intentionId} onChange={setIntentionId} options={d.intentions.map((i) => ({ value: i.id, label: i.title, description: i.visibility === 'private' ? 'Private' : 'Shared' }))} />
        <Row gap={space.sm}>
          <View style={{ flex: 2 }}><TextField label="Amount" value={amount} onChangeText={setAmount} placeholder="25" keyboardType="decimal-pad" /></View>
          <View style={{ flex: 1 }}><TextField label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} /></View>
        </Row>
        <TextField label="Note (optional)" value={contribNote} onChangeText={setContribNote} placeholder="Given on Friday" maxLength={300} />
        <Segmented value={contribVisibility} onChange={setContribVisibility} label="Contribution visibility" options={[{ value: 'private', label: 'Private (only me)', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
        <DeenNotice>{contribVisibility === 'shared' ? `This amount (${activeCurrency}) and note will be visible to your spouse and included in the shared total.` : 'This contribution is completely private: your spouse cannot see its amount or note.'}</DeenNotice>
        <Button label="Record contribution" icon="add-circle-outline" loading={addContribution.isPending} disabled={toMinor(amount) <= 0} onPress={() => addContribution.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Charity intentions">
        {d.intentions.length === 0 ? <Text variant="small" muted>No charity intentions yet.</Text> : d.intentions.map((i) => (
          <DeenCard key={i.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle">{i.title}</Text><DeenPill label={i.visibility === 'shared' ? 'Shared' : 'Private'} tone={i.visibility === 'shared' ? 'gold' : 'soft'} /></Row>
              <Text variant="caption" muted>{i.category} · {i.currency}{i.targetMinor ? ` target ${money(i.targetMinor, i.currency)}` : ''} · {i.active ? 'Active' : 'Paused'}</Text>
              {i.note ? <Text variant="small" muted>{i.note}</Text> : null}
              <Text variant="small" color={c.emerald}>Shared total: {money(i.totalSharedMinor, i.currency)} · Your total (private): {money(i.myContributionMinor, i.currency)}</Text>
              {i.targetMinor ? <ProgressBarRow value={i.totalSharedMinor / i.targetMinor} label="Shared progress" color={c.emerald} /> : null}
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Contribution records">
        {d.contributions.length === 0 ? <Text variant="small" muted>No contributions recorded yet.</Text> : d.contributions.map((ct) => (
          <DeenCard key={ct.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text weight="semibold">{ct.mine ? 'You' : 'Your spouse'} · {money(ct.amountMinor, ct.currency)}</Text>
                <Text variant="caption" muted>{ct.contributedOn} · {ct.visibility === 'shared' ? 'Shared' : 'Private'}{ct.note ? ` · ${ct.note}` : ''}</Text>
              </Stack>
              {ct.mine ? <IconButton icon="trash-outline" size={36} label="Delete contribution" onPress={() => setConfirmDelete(ct.id)} /> : null}
            </Row>
          </DeenCard>
        ))}
      </DeenSection>
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="calculator-outline" label="Zakat planning foundation" onPress={() => router.push('/deen/zakat')} />
      </Row>
      <Dialog visible={Boolean(confirmDelete)} title="Delete this contribution?" body="Your own record will be removed. If it was shared, it will be removed from shared progress." confirmLabel="Delete" destructive onConfirm={() => { if (confirmDelete) removeContribution.mutate(confirmDelete); setConfirmDelete(null); }} onClose={() => setConfirmDelete(null)} />
    </Stack>
  );
}

// ---- Zakat foundation -----------------------------------------------------------------------------------------
export function ZakatScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const plans = useQuery({ queryKey: ['deen', 'zakat'], queryFn: () => api.deen.zakat.list() });
  const [yearLabel, setYearLabel] = useState('1448');
  const [currency, setCurrency] = useState('USD');
  const [cash, setCash] = useState('');
  const [debts, setDebts] = useState('');
  const [basis, setBasis] = useState<'gold' | 'silver' | 'custom'>('silver');
  const [goldPrice, setGoldPrice] = useState('');
  const [silverPrice, setSilverPrice] = useState('');
  const [rate, setRate] = useState('2.5');
  const [notes, setNotes] = useState('');
  const [shared, setShared] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const create = useAction(async () => api.deen.zakat.createPlan({
    yearLabel: yearLabel.trim(), currency: currency.toUpperCase(),
    assets: [{ category: 'cash', label: 'Cash and bank balances (entered by you)', valueMinor: toMinor(cash) }],
    liabilities: [{ label: 'Debts entered by you', valueMinor: toMinor(debts) }],
    assumptions: { nisabBasis: basis, goldPriceMinor: goldPrice ? toMinor(goldPrice) : null, silverPriceMinor: silverPrice ? toMinor(silverPrice) : null, ratePercent: Number(rate) || 2.5, notes: notes.trim() },
    shared,
  }), { invalidate: [['deen', 'zakat']], onDone: () => { toast({ message: 'Educational Zakat draft saved privately.', tone: 'success' }); }, });
  const remove = useAction(async (id: string) => api.deen.zakat.deletePlan(id), { invalidate: [['deen', 'zakat']], onDone: () => setConfirmDelete(null) });
  if (plans.isLoading) return <Loading layout="cards" />;
  if (plans.isError || !plans.data) return <ErrorState message={errorText(plans.error)} onRetry={() => void plans.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="calendar" eyebrow="EDUCATIONAL FOUNDATION" title="Zakat planning" body="A simple worksheet for your own estimates — not a calculator ruling." />
      <DeenNotice tone="gold">{plans.data.notice}</DeenNotice>
      <DeenNotice>Zakat rules depend on the type of wealth, liabilities, the lunar year, nisab and scholarly interpretation. This page stores only figures you type and does not fetch gold or silver prices. It requires scholarly and technical review before it could ever be treated as authoritative.</DeenNotice>
      <DeenSection title="Create a planning draft">
        <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Year label" value={yearLabel} onChangeText={setYearLabel} /></View><View style={{ width: 90 }}><TextField label="Currency" value={currency} onChangeText={setCurrency} autoCapitalize="characters" maxLength={3} /></View></Row>
        <TextField label="Cash / bank balances (your estimate)" value={cash} onChangeText={setCash} placeholder="10000" keyboardType="decimal-pad" />
        <TextField label="Debts (your estimate)" value={debts} onChangeText={setDebts} placeholder="0" keyboardType="decimal-pad" />
        <Select label="Nisab basis (your assumption)" value={basis} onChange={setBasis} options={[{ value: 'silver', label: 'Silver basis (commonly 595 g)' }, { value: 'gold', label: 'Gold basis (commonly 85 g)' }, { value: 'custom', label: 'Custom — review with a scholar' }]} />
        {basis === 'gold' ? <TextField label="Your gold price per gram (in currency)" value={goldPrice} onChangeText={setGoldPrice} placeholder="75" keyboardType="decimal-pad" /> : null}
        {basis === 'silver' ? <TextField label="Your silver price per gram (in currency)" value={silverPrice} onChangeText={setSilverPrice} placeholder="1" keyboardType="decimal-pad" /> : null}
        <TextField label="Rate percentage (commonly 2.5%)" value={rate} onChangeText={setRate} keyboardType="decimal-pad" />
        <TextField label="Assumptions / notes" value={notes} onChangeText={setNotes} placeholder="What you included, what you excluded, questions to ask a scholar…" multiline maxLength={800} />
        <Toggle label="Share this planning draft with my spouse (optional)" value={shared} onChange={setShared} hint="Off by default. Financial information is private unless you share." />
        <Button label="Save educational draft" icon="save-outline" loading={create.isPending} disabled={!yearLabel.trim()} onPress={() => create.mutate(undefined as never)} />
      </DeenSection>
      <DeenSection title="Saved drafts">
        {plans.data.items.length === 0 ? <Text variant="small" muted>No Zakat planning drafts yet.</Text> : plans.data.items.map((p) => (
          <DeenCard key={p.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle">{p.yearLabel} · {p.currency}</Text><DeenPill label={p.shared ? 'Shared with spouse' : 'Private'} tone={p.shared ? 'gold' : 'soft'} /></Row>
              <Text variant="small" muted>Assets entered: {money(p.assets.reduce((s, a) => s + a.valueMinor, 0), p.currency)} · Liabilities: {money(p.liabilities.reduce((s, l) => s + l.valueMinor, 0), p.currency)}</Text>
              <Text variant="small" color={c.emerald}>Educational estimate from your own assumptions: {p.estimateMinor !== null ? money(p.estimateMinor, p.currency) : 'Not calculated — add your nisab price basis.'}</Text>
              <Text variant="caption" muted>{p.assumptions.nisabBasis} basis · {p.assumptions.ratePercent}% · {p.assumptions.notes}</Text>
              <Button size="sm" variant="outline" label="Delete draft" icon="trash-outline" onPress={() => setConfirmDelete(p.id)} />
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>
      <Dialog visible={Boolean(confirmDelete)} title="Delete this Zakat draft?" confirmLabel="Delete" destructive onConfirm={() => { if (confirmDelete) remove.mutate(confirmDelete); }} onClose={() => setConfirmDelete(null)} />
    </Stack>
  );
}

// ---- Islamic audio library index ------------------------------------------------------------------------------
export function AudioLibraryScreen() {
  const c = useDeenColors();
  const audio = useQuery({ queryKey: ['deen', 'audio'], queryFn: api.deen.audio });
  if (audio.isLoading) return <Loading layout="cards" />;
  if (audio.isError || !audio.data) return <ErrorState message={errorText(audio.error)} onRetry={() => void audio.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="quran" eyebrow="LICENSED LISTENING" title="Islamic audio" body="Licensed recitations, adhkar and educational audio — only with clear rights." />
      <Row wrap gap={space.xs}>
        <Button size="sm" label="Quran recitations" icon="headset-outline" onPress={() => router.push('/deen/recitations')} />
        <Button size="sm" variant="secondary" label="Listen together" icon="people-outline" onPress={() => router.push('/deen/listen')} />
      </Row>
      <DeenNotice>{audio.data.notice}</DeenNotice>
      <DeenSection title="Published audio content" subtitle="Lectures, adhkar and educational audio appear only after rights and content review.">
        {audio.data.items.length === 0 ? <DeenNotice icon="time-outline">No lecture or educational audio is published yet. Recitations stream through the Quran audio player when Quran Foundation credentials are configured.</DeenNotice> : audio.data.items.map((item) => (
          <DeenCard key={item.id}><Stack gap={4}><Text variant="cardTitle">{item.title}</Text><Text variant="small" muted>{item.body}</Text><Text variant="caption" muted>{item.sourceReference}</Text></Stack></DeenCard>
        ))}
      </DeenSection>
      <DeenSection title="Reciter catalogue">
        {audio.data.reciters.length === 0 ? <Text variant="small" muted>No reciters are cached yet. Configure Quran Foundation credentials on the server to load the licensed reciter catalogue.</Text> : audio.data.reciters.map((r) => (
          <DeenCard key={r.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{r.name}</Text><Text variant="caption" muted>{r.style ?? 'Reciter'} · {r.license}</Text></Stack><Icon name="checkmark-circle-outline" size={18} color={c.emerald} /></Row></DeenCard>
        ))}
      </DeenSection>
    </Stack>
  );
}

const styles = StyleSheet.create({
  dayCell: { width: '13.2%', aspectRatio: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  numBadge: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  progressTrack: { flex: 1, height: 6, borderRadius: radius.pill, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: radius.pill },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.md, padding: space.xs },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.md, padding: space.xs },
});
