/** Couple Calendar: six views, event creation with recurrence/time-zone, invitations, sharing and revocation, ICS import/export. */
import { eventCategoryMeta, zonedTimeToUtc, type EventCategory } from '@noor-together/life';
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Calendar, Chip, Icon, IconButton, OurLifeArt, Pill, Row, Screen, Segmented, Select, Sheet, Stack, Surface, Text, TextField, Toggle, useTheme } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DayStrip, LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, addDays, dayAndWeekday, monthOf, shortDay, todayIso, useLifeColors, weekOf } from './shared';

type ViewMode = 'day' | 'week' | 'month' | 'year' | 'agenda' | 'timeline';
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

function rangeFor(mode: ViewMode, anchor: string): { from: string; to: string; fromMs: number; toMs: number } {
  if (mode === 'day') return { from: anchor, to: anchor, fromMs: Date.parse(`${anchor}T00:00:00Z`), toMs: Date.parse(`${anchor}T23:59:59Z`) };
  if (mode === 'week') {
    const week = weekOf(anchor);
    return { from: week[0]!, to: week[6]!, fromMs: Date.parse(`${week[0]}T00:00:00Z`), toMs: Date.parse(`${addDays(week[6]!, 1)}T00:00:00Z`) - 1 };
  }
  if (mode === 'month') {
    const m = monthOf(anchor);
    return { from: m.start, to: m.end, fromMs: Date.parse(`${m.start}T00:00:00Z`), toMs: Date.parse(`${addDays(m.end, 1)}T00:00:00Z`) - 1 };
  }
  if (mode === 'year') {
    const y = anchor.slice(0, 4);
    return { from: `${y}-01-01`, to: `${y}-12-31`, fromMs: Date.UTC(Number(y), 0, 1), toMs: Date.UTC(Number(y) + 1, 0, 1) - 1 };
  }
  const from = todayIso();
  const to = addDays(from, 90);
  return { from, to, fromMs: Date.parse(`${from}T00:00:00Z`), toMs: Date.parse(`${addDays(to, 1)}T00:00:00Z`) - 1 };
}

function localDate(ms: number, zone = localZone): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  } catch { return new Date(ms).toISOString().slice(0, 10); }
}

function timeLabel(ms: number, zone = localZone): string {
  try { return new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(new Date(ms)); } catch { return new Date(ms).toISOString().slice(11, 16); }
}

export function LifeCalendarScreen() {
  const me = useMe().data;
  const c = useLifeColors('calendar');
  const { colors } = useTheme();
  const [mode, setMode] = useState<ViewMode>('month');
  const [anchor, setAnchor] = useState(todayIso());
  const [selectedDay, setSelectedDay] = useState(todayIso());
  const [formOpen, setFormOpen] = useState(false);
  const [calFormOpen, setCalFormOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [shareCalId, setShareCalId] = useState<string | null>(null);
  const range = useMemo(() => rangeFor(mode, mode === 'month' || mode === 'year' ? selectedDay : anchor), [mode, anchor, selectedDay]);
  const fromMs = range.fromMs - 86_400_000 * 2; const toMs = range.toMs + 86_400_000 * 2;
  const events = useQuery({ queryKey: ['life', 'events', range.from, range.to], queryFn: () => api.life.events.list({ from: fromMs, to: toMs }) });
  const calendars = useQuery({ queryKey: ['life', 'calendars'], queryFn: api.life.calendars.list });
  const detail = useQuery({ queryKey: ['life', 'event', detailId], queryFn: () => api.life.events.get(detailId!), enabled: Boolean(detailId) });

  if (events.isLoading || calendars.isLoading) return <LifeLoading />;
  if (events.isError || calendars.isError) return <LifeError message={errorText(events.error ?? calendars.error)} onRetry={() => { void events.refetch(); void calendars.refetch(); }} />;
  const items = events.data?.items ?? [];
  const inRange = items.filter((e) => {
    const t = e.occurrenceStart ?? e.startAt;
    return t >= range.fromMs && t <= range.toMs;
  });
  const byDay = new Map<string, typeof inRange>();
  for (const e of inRange) {
    const key = localDate(e.occurrenceStart ?? e.startAt, e.timeZone || localZone);
    const list = byDay.get(key) ?? []; list.push(e); byDay.set(key, list);
  }
  const selectedEvents = byDay.get(selectedDay) ?? [];
  const sharedWithMe = calendars.data?.sharedWithMe ?? [];
  const selectedCalendar = calendars.data?.items.find((cal) => cal.id === shareCalId) ?? calendars.data?.items[0] ?? null;
  const dayEventsList = (mode === 'day' ? selectedEvents : mode === 'week' ? weekOf(anchor).flatMap((d) => byDay.get(d) ?? []) : inRange);
  const detailEvent = detail.data?.event ?? null;

  return (
    <Screen title="Couple Calendar" subtitle="Shared time and personal time, shared only when you choose." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="SHARED TIME" title="Our calendar" body="Plan dates, family days and appointments. Personal, work and medical events stay private by default." art="calendar" variant={inRange.length}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label="New event" icon="add-outline" onPress={() => setFormOpen(true)} />
            <Button size="sm" variant="secondary" label="Calendars & sharing" icon="people-outline" onPress={() => setCalFormOpen(true)} />
            <Button size="sm" variant="tertiary" label="Import / export" icon="swap-vertical-outline" onPress={() => router.push('/future/calendar-integrations')} />
          </Row>
        </LifeHero>
        <LifeNotice tone="privacy">Private events are never shared automatically. You can share a whole calendar as availability-only (busy/free), full details, or selected categories — and revoke anytime.</LifeNotice>

        <Segmented value={mode} onChange={setMode} label="Calendar view" options={[
          { value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' },
          { value: 'year', label: 'Year' }, { value: 'agenda', label: 'Agenda' }, { value: 'timeline', label: 'Timeline' },
        ]} />

        {mode === 'month' ? (
          <Surface>
            <Calendar selected={selectedDay} onSelect={(d) => { setSelectedDay(d); setAnchor(d); }} marked={[...byDay.keys()]} yearSteps />
            <Stack gap={space.xs} style={{ marginTop: space.sm }}>
              <Text variant="cardTitle">{dayAndWeekday(selectedDay)}</Text>
              {selectedEvents.length === 0 ? <Text variant="small" muted>Nothing planned on this day.</Text> : selectedEvents.map((e) => <EventRow key={`${e.id}-${e.occurrenceStart}`} event={e} onPress={() => setDetailId(e.id)} color={c.pal.primary} />)}
            </Stack>
          </Surface>
        ) : null}

        {mode === 'day' ? (
          <Stack gap={space.sm}>
            <DayStrip value={anchor} onChange={(d) => { setAnchor(d); setSelectedDay(d); }} days={7} />
            <Text variant="cardTitle">{dayAndWeekday(anchor)}</Text>
            {selectedEvents.length === 0 ? <LifeNotice>This day is open.</LifeNotice> : selectedEvents.map((e) => <EventRow key={`${e.id}-${e.occurrenceStart}`} event={e} onPress={() => setDetailId(e.id)} color={c.pal.primary} />)}
          </Stack>
        ) : null}

        {mode === 'week' ? (
          <Stack gap={space.sm}>
            <Row style={{ justifyContent: 'space-between' }}>
              <IconButton icon="chevron-back" label="Previous week" onPress={() => setAnchor(addDays(anchor, -7))} />
              <Text variant="cardTitle">{formatDate(weekOf(anchor)[0]!)} – {formatDate(weekOf(anchor)[6]!)}</Text>
              <IconButton icon="chevron-forward" label="Next week" onPress={() => setAnchor(addDays(anchor, 7))} />
            </Row>
            {weekOf(anchor).map((d) => {
              const list = byDay.get(d) ?? [];
              return (
                <Surface key={d} onPress={() => { setSelectedDay(d); setAnchor(d); setMode('day'); }} label={`${dayAndWeekday(d)}, ${list.length} events`}>
                  <Row gap={space.sm} align="flex-start">
                    <View style={{ width: 54 }}><Text variant="label" color={c.pal.primary}>{formatDate(d, { weekday: 'short' }).toUpperCase()}</Text><Text variant="headline">{Number(d.slice(8))}</Text></View>
                    <Stack gap={4} style={{ flex: 1 }}>
                      {list.length === 0 ? <Text variant="small" muted>Open</Text> : list.map((e) => <Text key={`${e.id}-${e.occurrenceStart}`} variant="small" weight="semibold">{e.allDay ? 'All day' : timeLabel(e.occurrenceStart ?? e.startAt, e.timeZone || localZone)} · {e.masked ? 'Busy' : e.title}</Text>)}
                    </Stack>
                  </Row>
                </Surface>
              );
            })}
          </Stack>
        ) : null}

        {mode === 'year' ? (
          <Stack gap={space.sm}>
            <Row style={{ justifyContent: 'space-between' }}>
              <IconButton icon="chevron-back" label="Previous year" onPress={() => setSelectedDay(`${Number(selectedDay.slice(0, 4)) - 1}${selectedDay.slice(4)}`)} />
              <Text variant="cardTitle">{selectedDay.slice(0, 4)}</Text>
              <IconButton icon="chevron-forward" label="Next year" onPress={() => setSelectedDay(`${Number(selectedDay.slice(0, 4)) + 1}${selectedDay.slice(4)}`)} />
            </Row>
            <Row wrap gap={space.xs}>
              {Array.from({ length: 12 }, (_, i) => {
                const monthKey = `${selectedDay.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`;
                const count = inRange.filter((e) => localDate(e.occurrenceStart ?? e.startAt, e.timeZone || localZone).startsWith(monthKey)).length;
                return (
                  <Pressable key={monthKey} accessibilityRole="button" accessibilityLabel={`${formatDate(`${monthKey}-01`, { month: 'long' })}, ${count} events`} onPress={() => { setSelectedDay(`${monthKey}-01`); setMode('month'); }} style={{ width: '31.5%' }}>
                    <Surface padded={false} style={{ backgroundColor: count ? c.soft : colors.surface }}>
                      <Stack gap={2} style={{ padding: space.sm, alignItems: 'center' }}>
                        <Text variant="cardTitle">{formatDate(`${monthKey}-01`, { month: 'short' })}</Text>
                        <Text variant="caption" muted>{count ? `${count} event${count === 1 ? '' : 's'}` : '—'}</Text>
                      </Stack>
                    </Surface>
                  </Pressable>
                );
              })}
            </Row>
            <Text variant="small" muted>Select a month to open its monthly view.</Text>
          </Stack>
        ) : null}

        {mode === 'agenda' || mode === 'timeline' ? (
          <Stack gap={space.sm}>
            {inRange.length === 0 ? <LifeNotice>No events in the next 90 days.</LifeNotice> : [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([day, list]) => (
              <Stack key={day} gap={6}>
                <Row gap={space.xs}><Text variant="label" color={c.pal.primary}>{dayAndWeekday(day).toUpperCase()}</Text><View style={{ flex: 1, height: 1, backgroundColor: c.line }} /></Row>
                {list.map((e) => (
                  <Row key={`${e.id}-${e.occurrenceStart}`} gap={space.sm} align="flex-start">
                    {mode === 'timeline' ? <View style={{ alignItems: 'center', width: 16 }}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.pal.primary, marginTop: 5 }} /><View style={{ width: 2, flex: 1, minHeight: 30, backgroundColor: c.line }} /></View> : null}
                    <View style={{ flex: 1 }}><EventRow event={e} onPress={() => setDetailId(e.id)} color={c.pal.primary} /></View>
                  </Row>
                ))}
              </Stack>
            ))}
          </Stack>
        ) : null}

        {mode === 'week' || mode === 'day' ? null : null}

        {calendars.data?.items.length || sharedWithMe.length ? (
          <LifeSection title="Calendars" subtitle="Shared with me is read-only according to the sharing level chosen by your spouse.">
            <Row wrap gap={space.xs}>
              {calendars.data?.items.map((cal) => <Chip key={cal.id} label={cal.name} selected={selectedCalendar?.id === cal.id} onPress={() => setShareCalId(cal.id)} />)}
            </Row>
            {selectedCalendar ? <ShareControls calendar={selectedCalendar} partnerName={me?.couple?.partner?.displayName ?? 'your spouse'} /> : null}
            {sharedWithMe.map((cal) => (
              <LifeCard key={cal.id}>
                <Row gap={space.sm}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: cal.color }} /><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{cal.name}</Text><Text variant="caption" muted>Shared with you: {cal.sharing?.level === 'availability' ? 'busy/free only' : cal.sharing?.level === 'categories' ? `selected categories (${cal.sharing.sharedCategories.join(', ') || 'none'})` : cal.sharing?.level === 'details' ? 'full details' : 'not shared'}</Text></Stack><Pill label={cal.sharing?.level === 'availability' ? 'Availability' : 'Shared'} tone="primarySoft" /></Row>
              </LifeCard>
            ))}
          </LifeSection>
        ) : null}

        <Surface tone="surfaceMuted" onPress={() => router.push('/future/calendar-integrations')} label="Open calendar import and export">
          <Row gap={space.sm}><OurLifeArt category="calendar" variant={2} size={54} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">ICS import & external calendars</Text><Text variant="small" muted>Import selected events, export your authorized calendar, and see connection status honestly.</Text></Stack><Icon name="chevron-forward" size={18} color={c.muted} /></Row>
        </Surface>
      </Stack>

      <EventFormSheet visible={formOpen} onClose={() => setFormOpen(false)} defaultDate={selectedDay} calendars={calendars.data?.items ?? []} partnerExists={Boolean(me?.couple?.partner)} />
      <CalendarFormSheet visible={calFormOpen} onClose={() => setCalFormOpen(false)} />
      <Sheet visible={Boolean(detailId)} title={detailEvent?.masked ? 'Busy time' : (detailEvent?.title ?? 'Event')} subtitle={detailEvent?.masked ? 'Availability only — details remain private.' : undefined} onClose={() => setDetailId(null)}>
        {detailEvent ? (
          <Stack gap={space.sm}>
            <Row wrap gap={space.xs}>
              <Pill label={detailEvent.allDay ? 'All day' : `${formatDate(detailEvent.occurrenceStart ?? detailEvent.startAt, { weekday: 'short', day: 'numeric', month: 'short' })} · ${timeLabel(detailEvent.occurrenceStart ?? detailEvent.startAt, detailEvent.timeZone || localZone)}`} tone="primarySoft" icon="time-outline" />
              {detailEvent.category ? <Pill label={detailEvent.category.replaceAll('_', ' ')} tone="surfaceMuted" /> : null}
              {detailEvent.masked ? <PrivacyPill visibility="private" /> : <PrivacyPill visibility={detailEvent.visibility} mine={detailEvent.ownerId === me?.user.id} />}
            </Row>
            {detailEvent.description ? <Text>{detailEvent.description}</Text> : null}
            {detailEvent.location ? <Row gap={space.xs}><Icon name="location-outline" size={16} color={c.muted} /><Text variant="small" muted>{detailEvent.location}</Text></Row> : null}
            {detailEvent.recurrence ? <Text variant="small" muted>Repeats {detailEvent.recurrence.frequency}{detailEvent.recurrence.interval > 1 ? ` every ${detailEvent.recurrence.interval}` : ''}{detailEvent.recurrence.until ? ` until ${formatDate(detailEvent.recurrence.until)}` : ''}</Text> : null}
            {detailEvent.source !== 'noor' ? <LifeNotice tone="privacy">Imported event ({detailEvent.source.replace('_', ' ')}), clearly distinct from NOOR events.</LifeNotice> : null}
            {detailEvent.participants.length ? (
              <Stack gap={4}>
                <Text variant="label" muted>INVITED</Text>
                {detailEvent.participants.map((p) => <Row key={p.userId} style={{ justifyContent: 'space-between' }}><Text variant="small">{p.userId === me?.user.id ? 'You' : me?.couple?.partner?.displayName ?? 'Spouse'}</Text><Pill label={p.status} tone={p.status === 'accepted' ? 'successSoft' : p.status === 'declined' ? 'dangerSoft' : 'surfaceMuted'} /></Row>)}
              </Stack>
            ) : null}
            {detailEvent.participants.some((p) => p.userId === me?.user.id && p.status === 'invited') ? (
              <Row gap={space.xs}>
                <Button size="sm" label="Accept" onPress={async () => { await api.life.events.respond(detailEvent.id, 'accepted'); await events.refetch(); await detail.refetch(); }} />
                <Button size="sm" variant="secondary" label="Tentative" onPress={async () => { await api.life.events.respond(detailEvent.id, 'tentative'); await events.refetch(); await detail.refetch(); }} />
                <Button size="sm" variant="outline" label="Decline" onPress={async () => { await api.life.events.respond(detailEvent.id, 'declined'); await events.refetch(); await detail.refetch(); }} />
              </Row>
            ) : null}
            {detailEvent.ownerId === me?.user.id ? <Button size="sm" variant="danger" label="Delete event" icon="trash-outline" onPress={async () => { await api.life.events.remove(detailEvent.id); setDetailId(null); await events.refetch(); }} /> : null}
          </Stack>
        ) : <Text muted>Loading…</Text>}
      </Sheet>
    </Screen>
  );
}

function EventRow({ event, onPress, color }: { event: { id: string; title: string | null; masked: boolean; startAt: number; occurrenceStart?: number; allDay: boolean; timeZone: string; category: string | null; location: string | null; visibility: string; ownerId: string | null; source: string }, onPress: () => void; color: string }) {
  const me = useMe().data;
  const start = event.occurrenceStart ?? event.startAt;
  return (
    <Surface onPress={onPress} label={event.masked ? 'Busy time' : (event.title ?? 'Event')}>
      <Row gap={space.sm} align="flex-start">
        <View style={[styles.time, { backgroundColor: color + '18' }]}><Text variant="caption" weight="bold" color={color}>{event.allDay ? 'All day' : timeLabel(start, event.timeZone || localZone)}</Text></View>
        <Stack gap={2} style={{ flex: 1 }}>
          <Text weight="semibold" color={event.masked ? undefined : undefined}>{event.masked ? 'Busy' : event.title}</Text>
          <Text variant="caption" muted>{event.masked ? 'Details stay private' : [event.category?.replaceAll('_', ' '), event.location].filter(Boolean).join(' · ') || 'Event'}{event.source !== 'noor' && !event.masked ? ' · Imported' : ''}</Text>
          {!event.masked ? <Row wrap gap={4}><PrivacyPill visibility={event.visibility} mine={event.ownerId === me?.user.id} /></Row> : null}
        </Stack>
      </Row>
    </Surface>
  );
}

function ShareControls({ calendar, partnerName }: { calendar: { id: string; name: string; defaultSharing: string; sharedCategories: string[]; color: string }; partnerName: string }) {
  const c = useLifeColors('calendar');
  const [level, setLevel] = useState<'none' | 'availability' | 'details' | 'categories'>(calendar.defaultSharing as 'none' | 'availability' | 'details' | 'categories');
  const [cats, setCats] = useState<string[]>(calendar.sharedCategories);
  const share = useAction(async () => api.life.calendars.share(calendar.id, { level, sharedCategories: level === 'categories' ? cats : [] }), { invalidate: [['life']] });
  const revoke = useAction(async () => api.life.calendars.revokeSharing(calendar.id), { invalidate: [['life']] });
  return (
    <LifeCard>
      <Stack gap={space.sm}>
        <Row gap={space.xs}><View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: calendar.color }} /><Text weight="semibold" style={{ flex: 1 }}>{calendar.name}</Text><Text variant="caption" muted>Shown to {partnerName} as</Text></Row>
        <Segmented value={level} onChange={setLevel} label={`Sharing for ${calendar.name}`} options={[
          { value: 'none', label: 'Private' }, { value: 'availability', label: 'Busy/free' }, { value: 'details', label: 'Details' }, { value: 'categories', label: 'Categories' },
        ]} />
        {level === 'categories' ? (
          <Row wrap gap={6}>
            {(Object.keys(eventCategoryMeta) as EventCategory[]).map((cat) => <Chip key={cat} label={eventCategoryMeta[cat].label} selected={cats.includes(cat)} onPress={() => setCats((prev) => prev.includes(cat) ? prev.filter((x) => x !== cat) : [...prev, cat])} />)}
          </Row>
        ) : null}
        <Text variant="small" muted>{level === 'none' ? 'Only you can see this calendar. Any previous sharing is hidden.' : level === 'availability' ? `${partnerName} sees busy/free blocks only — never titles, locations or notes.` : level === 'details' ? `${partnerName} sees full details for events on this calendar.` : `${partnerName} sees details only for the categories you choose.`}</Text>
        <Row gap={space.xs}>
          <Button size="sm" variant="secondary" label="Save sharing" loading={share.isPending} onPress={() => share.mutate(undefined as never)} />
          <Button size="sm" variant="tertiary" label="Revoke all" loading={revoke.isPending} onPress={() => revoke.mutate(undefined as never)} />
        </Row>
      </Stack>
    </LifeCard>
  );
}

function EventFormSheet({ visible, onClose, defaultDate, calendars, partnerExists }: { visible: boolean; onClose: () => void; defaultDate: string; calendars: Array<{ id: string; name: string; color: string }>; partnerExists: boolean }) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState('18:00');
  const [endTime, setEndTime] = useState('19:00');
  const [allDay, setAllDay] = useState(false);
  const [category, setCategory] = useState<EventCategory>('shared');
  const [visibility, setVisibility] = useState<'private' | 'shared' | 'availability'>('private');
  const [invitePartner, setInvitePartner] = useState(false);
  const [location, setLocation] = useState('');
  const [recurrence, setRecurrence] = useState('none');
  const [calendarId, setCalendarId] = useState('');
  const create = useAction(async () => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const [sh, sm] = startTime.split(':').map(Number) as [number, number];
    const [eh, em] = endTime.split(':').map(Number) as [number, number];
    let startAt: number; let endAt: number;
    if (allDay) { startAt = zonedTimeToUtc(y, m, d, 0, 0, localZone); endAt = zonedTimeToUtc(y, m, d, 23, 59, localZone) + 60_000; }
    else {
      startAt = zonedTimeToUtc(y, m, d, sh || 0, sm || 0, localZone);
      endAt = zonedTimeToUtc(y, m, d, eh || 0, em || 0, localZone);
      if (endAt <= startAt) endAt = startAt + 3_600_000;
    }
    return api.life.events.create({
      title: title.trim(), description: description.trim() || null, startAt, endAt, allDay, timeZone: localZone,
      location: location.trim() || null, category, visibility, invitePartner: invitePartner && visibility === 'shared' && partnerExists,
      calendarId: calendarId || undefined,
      recurrence: recurrence === 'none' ? null : { frequency: recurrence, interval: 1 },
    });
  }, { invalidate: [['life']], onDone: () => { setTitle(''); setDescription(''); setLocation(''); setInvitePartner(false); onClose(); } });
  return (
    <Sheet visible={visible} title="New event" subtitle="Personal categories default to private." onClose={onClose}>
      <Stack gap={space.sm}>
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Dinner together, dentist…" maxLength={160} />
        <TextField label="Description (optional)" value={description} onChangeText={setDescription} multiline maxLength={2000} />
        <TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} placeholder="2026-12-19" keyboardType="numbers-and-punctuation" />
        <Toggle label="All-day event" value={allDay} onChange={setAllDay} />
        {!allDay ? <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start (HH:MM)" value={startTime} onChangeText={setStartTime} /></View><View style={{ flex: 1 }}><TextField label="End (HH:MM)" value={endTime} onChangeText={setEndTime} /></View></Row> : null}
        <Select label="Category" value={category} onChange={setCategory} options={(Object.keys(eventCategoryMeta) as EventCategory[]).map((k) => ({ value: k, label: eventCategoryMeta[k].label }))} />
        <Select label="Who can see this?" value={visibility} onChange={(v) => { setVisibility(v); if (v !== 'shared') setInvitePartner(false); }} options={[
          { value: 'private', label: 'Only me (private)' }, { value: 'shared', label: 'Explicitly shared with spouse' }, { value: 'availability', label: 'Busy/free only' },
        ]} />
        {visibility === 'shared' && partnerExists ? <Toggle label={`Invite ${'spouse'}`} hint="They will be asked to accept or decline." value={invitePartner} onChange={setInvitePartner} /> : null}
        <TextField label="Location (optional)" value={location} onChangeText={setLocation} maxLength={200} />
        <Select label="Repeat" value={recurrence} onChange={setRecurrence} options={[
          { value: 'none', label: 'Does not repeat' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly' },
        ]} />
        {calendars.length > 1 ? <Select label="Calendar" value={calendarId} onChange={setCalendarId} options={[{ value: '', label: 'Default personal calendar' }, ...calendars.map((cal) => ({ value: cal.id, label: cal.name }))]} /> : null}
        <LifeNotice>Time zone: {localZone}. Recurring events keep the same local wall-clock time across daylight-saving changes.</LifeNotice>
        <Button label="Save event" icon="calendar-outline" loading={create.isPending} disabled={!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)} onPress={() => create.mutate(undefined as never)} />
      </Stack>
    </Sheet>
  );
}

function CalendarFormSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<'personal' | 'shared' | 'work' | 'family'>('personal');
  const [sharing, setSharing] = useState<'none' | 'availability' | 'details'>('none');
  const create = useAction(async () => api.life.calendars.create({ name: name.trim(), kind, defaultSharing: sharing }), { invalidate: [['life']], onDone: () => { setName(''); onClose(); } });
  return (
    <Sheet visible={visible} title="New calendar" subtitle="Personal calendars are private until you share them." onClose={onClose}>
      <Stack gap={space.sm}>
        <TextField label="Calendar name" value={name} onChangeText={setName} placeholder="Work, family, personal…" />
        <Select label="Type" value={kind} onChange={setKind} options={[{ value: 'personal', label: 'Personal' }, { value: 'shared', label: 'Shared household' }, { value: 'work', label: 'Work' }, { value: 'family', label: 'Family' }]} />
        <Select label="Default sharing with spouse" value={sharing} onChange={setSharing} options={[{ value: 'none', label: 'Private' }, { value: 'availability', label: 'Busy/free only' }, { value: 'details', label: 'Full details' }]} />
        <Button label="Create calendar" loading={create.isPending} disabled={!name.trim()} onPress={() => create.mutate(undefined as never)} />
      </Stack>
    </Sheet>
  );
}

export function LifeCalendarIntegrationsScreen() {
  const c = useLifeColors('calendar');
  const [ics, setIcs] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [exported, setExported] = useState('');
  const connections = useQuery({ queryKey: ['life', 'calendar-connections'], queryFn: api.life.calendars.connections });
  const importIcs = useAction(async () => api.life.events.importIcs({ ics, visibility, category: 'custom' }), { invalidate: [['life']], onDone: () => setIcs('') });
  const exportIcs = async () => {
    try {
      const text = await api.life.events.exportIcs({});
      setExported(text);
      await Share.share({ title: 'NOOR Together calendar', message: text });
    } catch { setExported(''); }
  };
  return (
    <Screen title="Calendar integrations" subtitle="Reliable ICS first; external accounts only with verified authorization." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/calendar'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow="CALENDAR INTEGRATIONS" title="Bring in only what you choose" body="Import selected events from an ICS file, export your authorized calendar, and keep imported events clearly marked." art="calendar" variant={4} />
        {connections.data ? (
          <LifeSection title="Connection status" subtitle="No unrestrained access. No automatic private calendar import.">
            <LifeCard>
              <Stack gap={space.xs}>
                <Row gap={space.xs} wrap><Pill label="ICS: available now" tone="successSoft" icon="checkmark-circle-outline" /><Pill label="Apple: not configured" tone="surfaceMuted" /><Pill label="Google: not configured" tone="surfaceMuted" /><Pill label="Outlook: not configured" tone="surfaceMuted" /><Pill label="Device: not configured" tone="surfaceMuted" /></Row>
                {connections.data.notConfigured.map((n) => <Text key={n.provider} variant="caption" muted>{n.provider}: {n.reason}</Text>)}
              </Stack>
            </LifeCard>
            {connections.data.items.map((conn) => (
              <LifeCard key={conn.id}>
                <Row gap={space.sm}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{conn.provider.toUpperCase()} · {conn.accountLabel}</Text><Text variant="caption" muted>{conn.status}{conn.readOnly ? ' · read-only' : ''}</Text></Stack><Button size="sm" variant="tertiary" label="Revoke" loading={false} onPress={async () => { await api.life.calendars.revokeConnection(conn.id); await connections.refetch(); }} /></Row>
              </LifeCard>
            ))}
            <Button size="sm" variant="secondary" label="Record ICS connection" icon="add-outline" onPress={async () => { await api.life.calendars.createConnection({ provider: 'ics' }); await connections.refetch(); }} />
          </LifeSection>
        ) : null}
        <LifeSection title="ICS import" subtitle="Imported events default to private and are marked as imported.">
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Paste ICS content" value={ics} onChangeText={setIcs} placeholder="BEGIN:VCALENDAR…" multiline maxLength={2_000_000} />
              <Select label="Visibility for imported events" value={visibility} onChange={setVisibility} options={[{ value: 'private', label: 'Only me (recommended)' }, { value: 'shared', label: 'Share imported events with spouse' }]} />
              <Button label="Import selected events" icon="download-outline" loading={importIcs.isPending} disabled={ics.trim().length < 10} onPress={() => importIcs.mutate(undefined as never)} />
              <Text variant="small" muted>Duplicate prevention uses external UIDs. Import up to 300 events at a time. Private calendars are never imported automatically.</Text>
            </Stack>
          </LifeCard>
        </LifeSection>
        <LifeSection title="ICS export">
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="small" muted>Exports only events you own or are explicitly authorized to see. Your spouse's private events are never included.</Text>
              <Button label="Export & share .ics" icon="share-outline" onPress={() => void exportIcs()} />
              {exported ? <Text variant="caption" muted numberOfLines={4}>{exported.slice(0, 500)}…</Text> : null}
            </Stack>
          </LifeCard>
        </LifeSection>
        <Surface style={{ backgroundColor: c.soft }}><Text variant="small" muted>Apple Calendar, Google Calendar, Microsoft Outlook and device calendars remain honestly marked not configured until their OAuth or native permissions are implemented and tested with real accounts.</Text></Surface>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  time: { borderRadius: radius.sm, paddingHorizontal: space.xs, paddingVertical: 4, minWidth: 58, alignItems: 'center' },
});
