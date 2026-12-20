/** Memory calendar, On This Day, memory map, travel books, voice memories, search, storage and privacy. */
import { formatBytes, monthGrid } from '@noor-together/memories';
import { radius, space } from '@noor-together/design-tokens';
import type { MemoryCalendarDayDto, MemoryDto, TravelCollectionDto } from '@noor-together/types';
import {
  Button, Chip, DateField, Dialog, ErrorState, Icon, IconButton, Loading, MemoryMotif, MemoryPattern, Row, SearchField, Select, Sheet, Stack, Surface,
  Text, TextField, Toggle, useToast,
} from '@noor-together/ui';
import * as FileSystem from 'expo-file-system/legacy';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import {
  dayLabel, downloadAndShareMedia, formatClock, MemoriesHero, MemoryCard, MemoryImage, MemoryVoicePlayer, pickAndUploadImage, PrivacyNote, shortDay,
  uploadAudioUri, useInvalidateMemories, useMemorialColors, useMemoryQuery, useVoiceRecorder, VisibilityBadge, VisibilityControl,
} from './shared';

/* ------------------------------------------------------------------------------------------------------------ Calendar */

function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + delta;
  const ny = Math.floor(total / 12); const nm = (total % 12) + 1;
  return `${String(ny).padStart(4, '0')}-${String(nm).padStart(2, '0')}`;
}

export function MemoryCalendarScreen() {
  const c = useMemorialColors();
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const today = `${currentMonth}-${String(now.getDate()).padStart(2, '0')}`;
  const [month, setMonth] = useState(currentMonth);
  const [selected, setSelected] = useState(today);
  const cal = useMemoryQuery(['calendar', month], () => api.memories.calendar(month));
  const cells = useMemo(() => monthGrid(month), [month]);
  const day = cal.data?.days[selected];

  return (
    <Stack gap={space.md}>
      <MemoriesHero eyebrow="MEMORY CALENDAR" title="Days worth returning to." body="See when memories happened, when they were saved, and which anniversaries, milestones and time capsules are coming." />
      <Surface tone="surface" style={[styles.calendarCard, { borderColor: c.line }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton icon="chevron-back" label="Previous month" variant="tonal" size={38} onPress={() => { const m = shiftMonth(month, -1); setMonth(m); setSelected(`${m}-01`); }} />
          <Stack gap={0} style={{ alignItems: 'center' }}>
            <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>{cal.data ? new Date(`${month}-02T00:00:00Z`).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' }) : month}</Text>
            {cal.data?.hijri ? <Text variant="caption" color={c.gold}>{cal.data.hijri} (estimated display)</Text> : null}
          </Stack>
          <IconButton icon="chevron-forward" label="Next month" variant="tonal" size={38} onPress={() => { const m = shiftMonth(month, 1); setMonth(m); setSelected(`${m}-01`); }} />
        </Row>
        <Row style={styles.weekHeader}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Text key={d} variant="caption" color={c.inkMuted} center style={{ flex: 1 }}>{d}</Text>)}</Row>
        <View style={styles.calendarGrid}>
          {cells.map((cell) => {
            const info = cal.data?.days[cell.date];
            const active = cell.date === selected;
            return (
              <Pressable key={cell.date} accessibilityRole="button" accessibilityLabel={`${cell.date}${info?.memories.length ? `, ${info.memories.length} memories` : ''}${info?.anniversaries.length ? ', anniversary' : ''}${info?.milestones.length ? ', milestone' : ''}${info?.capsules.length ? ', capsule' : ''}`} onPress={() => setSelected(cell.date)}
                style={[styles.calendarCell, { backgroundColor: active ? c.rose : 'transparent', opacity: cell.inMonth ? 1 : 0.32 }]}>
                <Text variant="small" weight={active ? 'bold' : 'medium'} color={active ? '#FFF' : cell.date === today ? c.rose : c.ink}>{cell.day}</Text>
                <Row gap={2} style={{ minHeight: 6 }}>
                  {info?.memories.slice(0, 3).map((m) => <View key={m.id} style={[styles.dotSmall, { backgroundColor: active ? '#FFF' : c.gold }]} />)}
                  {info?.anniversaries.length ? <View style={[styles.dotSmall, { backgroundColor: active ? '#FFF' : c.rose }]} /> : null}
                  {info?.milestones.length ? <View style={[styles.dotSmall, { backgroundColor: active ? '#FFF' : c.navy }]} /> : null}
                </Row>
              </Pressable>
            );
          })}
        </View>
        <Text variant="caption" color={c.inkMuted}>Gold marks memories · rose marks anniversaries · navy marks milestones. Event dates are shown separately from the day a memory was saved.</Text>
      </Surface>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>{shortDay(selected)}</Text>
        {cal.isLoading ? <Loading layout="list" /> : cal.isError ? <ErrorState message={errorText(cal.error)} onRetry={() => void cal.refetch()} /> : day && (day.memories.length || day.milestones.length || day.anniversaries.length || day.capsules.length) ? (
          <Stack gap={space.sm}>
            {day.anniversaries.map((a, i) => (
              <Surface key={i} tone="primarySoft" style={{ gap: 2 }}>
                <Text variant="label" color={c.rose}>ANNIVERSARY</Text>
                <Text variant="cardTitle" color={c.ink}>{a.title}{a.years ? ` · ${a.years} year${a.years === 1 ? '' : 's'}` : ''}</Text>
              </Surface>
            ))}
            {day.milestones.map((m) => (
              <Surface key={m.id} tone="surface" style={{ borderColor: c.line }} onPress={() => router.push('/memories/story')} label={m.title}>
                <Row gap={space.sm}><MemoryMotif motif={m.isFirst ? 'lantern' : 'arch'} width={42} height={42} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{m.title}</Text><Text variant="caption" color={c.gold}>{m.isFirst ? 'A First' : m.category.replaceAll('_', ' ')}</Text></Stack><Icon name="chevron-forward" size={18} color={c.inkMuted} /></Row>
              </Surface>
            ))}
            {day.capsules.map((cap) => (
              <Surface key={cap.id} tone="surface" style={{ borderColor: c.line }} onPress={() => router.push({ pathname: '/memories/capsule', params: { id: cap.id } })} label={cap.title}>
                <Row gap={space.sm}><Icon name="mail-open-outline" size={22} color={c.gold} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{cap.title}</Text><Text variant="caption" color={c.inkMuted}>Time capsule · {cap.status}</Text></Stack></Row>
              </Surface>
            ))}
            {day.memories.map((m) => <MemoryCard key={m.id} memory={m} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />)}
          </Stack>
        ) : (
          <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.lg }}><Icon name="calendar-outline" size={26} color={c.gold} /><Text variant="small" color={c.inkMuted}>Nothing saved for this day. You can add a memory with any date.</Text><Button size="sm" variant="secondary" label="Add a memory" onPress={() => router.push('/memories/create')} /></Surface>
        )}
        {cal.data ? <Text variant="caption" color={c.inkMuted}>Times shown in {cal.data.timeZone}.</Text> : null}
      </Stack>
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ On This Day */

export function OnThisDayScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const otd = useMemoryQuery(['onThisDay'], () => api.memories.onThisDay());
  const albums = useMemoryQuery(['albums', 'list'], () => api.memories.albums().list());
  const [excludeOpen, setExcludeOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (otd.isLoading) return <Loading layout="cards" />;
  if (otd.isError || !otd.data) return <ErrorState message={errorText(otd.error)} onRetry={() => void otd.refetch()} />;
  const d = otd.data;
  const setPrefs = async (patch: Record<string, boolean>) => {
    try { await api.memories.updatePreferences(patch); await invalidate(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const hide = async (id: string) => {
    try { await api.memories.hideFromOnThisDay(id); await invalidate(); toast({ message: 'Hidden from your On This Day.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const toggleAlbum = async (albumId: string, excluded: boolean) => {
    setBusy(true);
    try { await api.memories.excludeAlbumFromOnThisDay(albumId, excluded); await invalidate(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="ON THIS DAY" title="A look back, only if you want it." body="Deterministic memories from this date in earlier years. Hide anything you would rather not revisit, or pause resurfacing completely." />
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
        <Toggle label="Memory resurfacing" hint="Master switch for On This Day recommendations." value={d.preferences.resurfacingEnabled} onChange={(v) => void setPrefs({ resurfacingEnabled: v })} />
        <Toggle label="Show On This Day" value={d.preferences.onThisDayEnabled} onChange={(v) => void setPrefs({ onThisDayEnabled: v })} />
        <Button size="sm" variant="outline" icon="albums-outline" label="Choose albums to exclude" onPress={() => setExcludeOpen(true)} />
      </Surface>
      {!d.preferences.resurfacingEnabled || !d.preferences.onThisDayEnabled ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.xl }}><Icon name="eye-off-outline" size={30} color={c.gold} /><Text variant="cardTitle" color={c.ink}>Resurfacing is paused</Text><Text variant="small" color={c.inkMuted} center>Your memories are still safe. Turn resurfacing back on whenever you would like to revisit them.</Text></Surface>
      ) : d.groups.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.xl }}><MemoryMotif motif="anniversary" width={66} height={66} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /><Text variant="editorial" color={c.ink}>Nothing from this day yet</Text><Text variant="small" color={c.inkMuted} center>As you add memories, earlier years will quietly appear here on the same date.</Text></Surface>
      ) : (
        <Stack gap={space.lg}>
          {d.groups.map((group) => (
            <Stack key={group.key} gap={space.sm}>
              <Text variant="editorial" color={c.gold} style={{ fontSize: 26 }}>{group.label}</Text>
              {group.items.map((m) => (
                <Stack key={m.id} gap={4}>
                  <MemoryCard memory={m} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />
                  <Row gap={space.xs}>
                    <Button size="sm" variant="outline" icon="eye-off-outline" label="Hide this memory" onPress={() => void hide(m.id)} />
                    <Button size="sm" variant="tertiary" label="Open" onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />
                  </Row>
                </Stack>
              ))}
            </Stack>
          ))}
        </Stack>
      )}
      <PrivacyNote>Deleted, private (unless your own) and excluded memories never resurface. We never assume every past memory is a happy one, so hiding is always one tap away.</PrivacyNote>
      <Sheet visible={excludeOpen} title="Exclude albums" subtitle="Memories in excluded albums will not appear in On This Day." onClose={() => setExcludeOpen(false)}>
        <Stack gap={space.xs}>
          {(albums.data?.items ?? []).map((a) => (
            <Toggle key={a.id} label={a.name} hint={`${a.mediaCount} items`} value={d.excludedAlbumIds.includes(a.id)} onChange={(v) => void toggleAlbum(a.id, v)} disabled={busy} />
          ))}
          {(albums.data?.items ?? []).length === 0 ? <Text variant="small" color={c.inkMuted}>You have no albums yet.</Text> : null}
        </Stack>
      </Sheet>
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Memory Map */

export function MemoryMapScreen() {
  const c = useMemorialColors();
  const map = useMemoryQuery(['map'], () => api.memories.map());
  if (map.isLoading) return <Loading layout="cards" />;
  if (map.isError || !map.data) return <ErrorState message={errorText(map.error)} onRetry={() => void map.refetch()} />;
  const m = map.data;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="MEMORY MAP" title="Places that hold a piece of us." body="A private, voluntary map of approximate places — city or country labels you chose to attach to memories." />
      <PrivacyNote icon="location-outline">{m.notice}</PrivacyNote>
      <View style={[styles.mapIllustration, { backgroundColor: c.paperAlt, borderColor: c.line }]}>
        <MemoryPattern patternKey="map" palette={[c.paperAlt, c.gold, c.rose, c.ink]} width={340} height={180} opacity={0.8} />
        <Row wrap gap={space.xs} style={{ padding: space.md }}>
          {m.places.slice(0, 12).map((p) => (
            <View key={`${p.city}-${p.country}`} style={[styles.mapPin, { backgroundColor: c.paper, borderColor: c.rose }]}>
              <Icon name="location" size={14} color={c.rose} />
              <Text variant="caption" weight="semibold" color={c.ink}>{[p.city, p.country].filter(Boolean).join(', ') || 'A place'}</Text>
              <Text variant="caption" color={c.inkMuted}>{p.count}</Text>
            </View>
          ))}
          {m.places.length === 0 ? <Text variant="small" color={c.inkMuted}>No places yet. Add an optional city or country when creating a memory.</Text> : null}
        </Row>
      </View>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Pinned memories</Text>
        {m.pins.map((p) => (
          <Surface key={p.memoryId} tone="surface" style={[styles.pinRow, { borderColor: c.line }]} onPress={() => router.push({ pathname: '/memories/memory', params: { id: p.memoryId } })} label={p.title}>
            <Row gap={space.sm}>
              {p.coverMediaId ? <MemoryImage mediaId={p.coverMediaId} variant="thumbnail" style={styles.pinThumb} rounded label={p.title} /> : <View style={[styles.pinThumb, { backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' }]}><Icon name="location-outline" size={22} color={c.rose} /></View>}
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="cardTitle" color={c.ink} numberOfLines={1}>{p.title}</Text>
                <Text variant="caption" color={c.inkMuted}>{p.placeLabel ? `${p.placeLabel} · ` : ''}{[p.city, p.country].filter(Boolean).join(', ') || p.precision} · {shortDay(p.happenedOn)}</Text>
              </Stack>
              <Icon name="chevron-forward" size={18} color={c.inkMuted} />
            </Row>
          </Surface>
        ))}
        {m.pins.length === 0 ? <Text variant="small" color={c.inkMuted}>Memories with a city or country appear here. Precise GPS coordinates are never stored or published.</Text> : null}
      </Stack>
      <Stack gap={space.sm}>
        <Row style={{ justifyContent: 'space-between' }}><Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Travel journals</Text><Button size="sm" variant="secondary" icon="add-circle-outline" label="New trip" onPress={() => router.push('/memories/travel')} /></Row>
        {m.travel.map((t) => (
          <Surface key={t.id} tone="surface" style={{ borderColor: c.line }} onPress={() => router.push({ pathname: '/memories/travel-detail', params: { id: t.id } })} label={t.title}>
            <Row gap={space.sm}><Icon name="airplane-outline" size={20} color={c.gold} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{t.title}</Text><Text variant="caption" color={c.inkMuted}>{t.destination}{t.startDate ? ` · ${shortDay(t.startDate)}${t.endDate ? ` – ${shortDay(t.endDate)}` : ''}` : ''}</Text></Stack><Icon name="chevron-forward" size={18} color={c.inkMuted} /></Row>
          </Surface>
        ))}
      </Stack>
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Travel */

export function TravelScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const trips = useMemoryQuery(['travel'], () => api.memories.travel());
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [destination, setDestination] = useState('');
  const [country, setCountry] = useState('');
  const [startDate, setStartDate] = useState<string | null>(null);
  const [endDate, setEndDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const create = async () => {
    if (!title.trim() || !destination.trim()) { toast({ message: 'Add a trip title and destination.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const trip = await api.memories.createTravel({ title: title.trim(), destination: destination.trim(), country: country.trim() || null, startDate, endDate, notes: notes.trim() || null });
      await invalidate(); setOpen(false); setTitle(''); setDestination(''); setCountry(''); setNotes(''); setStartDate(null); setEndDate(null);
      toast({ message: 'Travel journal created.', tone: 'success' });
      router.push({ pathname: '/memories/travel-detail', params: { id: trip.id } });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };
  if (trips.isLoading) return <Loading layout="cards" />;
  if (trips.isError || !trips.data) return <ErrorState message={errorText(trips.error)} onRetry={() => void trips.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="TRAVEL MEMORY BOOKS" title="Every journey, a chapter." body="Collect the photographs, notes and little moments of a trip into a structured travel journal you can export as a book. No location tracking is ever needed.">
        <Button size="sm" icon="add-circle-outline" label="New travel journal" onPress={() => setOpen(true)} style={{ alignSelf: 'flex-start', marginTop: space.sm }} />
      </MemoriesHero>
      {trips.data.items.length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}><Icon name="airplane-outline" size={32} color={c.gold} /><Text variant="editorial" color={c.ink}>Nowhere saved yet</Text><Text variant="small" color={c.inkMuted} center>Create a trip and add memories to it — or simply give it a title and dates for now.</Text><Button size="sm" label="Create a travel journal" onPress={() => setOpen(true)} /></Surface>
      ) : (
        <Stack gap={space.sm}>
          {trips.data.items.map((t) => (
            <Surface key={t.id} tone="surface" style={{ borderColor: c.line }} onPress={() => router.push({ pathname: '/memories/travel-detail', params: { id: t.id } })} label={t.title}>
              <Row gap={space.sm}>
                {t.coverMediaId ? <MemoryImage mediaId={t.coverMediaId} variant="thumbnail" style={styles.tripThumb} rounded label={t.title} /> : <View style={[styles.tripThumb, { backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' }]}><Icon name="airplane-outline" size={24} color={c.gold} /></View>}
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="cardTitle" color={c.ink}>{t.title}</Text>
                  <Text variant="caption" color={c.gold}>{t.destination}{t.country ? `, ${t.country}` : ''}</Text>
                  <Text variant="caption" color={c.inkMuted}>{t.startDate ? `${shortDay(t.startDate)}${t.endDate ? ` – ${shortDay(t.endDate)}` : ''} · ` : ''}{t.memoryCount} memor{t.memoryCount === 1 ? 'y' : 'ies'}</Text>
                </Stack>
                <Icon name="chevron-forward" size={18} color={c.inkMuted} />
              </Row>
            </Surface>
          ))}
        </Stack>
      )}
      <Sheet visible={open} title="New travel journal" subtitle="A trip is a collection of memories with dates and a destination." onClose={() => setOpen(false)} footer={<Button label="Create travel journal" loading={busy} onPress={() => void create()} />}>
        <Stack gap={space.md}>
          <TextField label="Trip title" value={title} onChangeText={setTitle} placeholder="Our honeymoon week" maxLength={120} />
          <TextField label="Destination" value={destination} onChangeText={setDestination} placeholder="Kandy" maxLength={120} />
          <TextField label="Country (optional)" value={country} onChangeText={setCountry} placeholder="Sri Lanka" maxLength={100} />
          <DateField label="Start date" value={startDate} onChange={setStartDate} />
          <DateField label="End date" value={endDate} onChange={setEndDate} />
          <TextField label="Travel notes" value={notes} onChangeText={setNotes} multiline maxLength={4000} placeholder="Places to remember, small stories, favorite meals…" />
        </Stack>
      </Sheet>
    </Stack>
  );
}

export function TravelDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const trip = useMemoryQuery(['travel', id ?? ''], () => api.memories.getTravel(id!), { enabled: Boolean(id) });
  const memories = useMemoryQuery(['list', 'travel-add'], () => api.memories.list({ limit: 60 }));
  const [addOpen, setAddOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  if (!id) return <ErrorState message="No travel journal selected." onRetry={() => router.replace('/memories/travel')} />;
  if (trip.isLoading) return <Loading layout="cards" />;
  if (trip.isError || !trip.data) return <ErrorState message={errorText(trip.error)} onRetry={() => void trip.refetch()} />;
  const t = trip.data;
  const existing = new Set((t.memories ?? []).map((m) => m.id));
  const add = async (memoryId: string) => {
    setBusy(memoryId);
    try { await api.memories.addTravelMemory(t.id, memoryId); await invalidate(); await trip.refetch(); setAddOpen(false); toast({ message: 'Memory added to this travel journal.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const remove = async (memoryId: string) => {
    setBusy(memoryId);
    try { await api.memories.removeTravelMemory(t.id, memoryId); await invalidate(); await trip.refetch(); toast({ message: 'Removed from trip. The memory is kept.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const exportBook = async () => {
    setBusy('export');
    try {
      const job = await api.memories.exportTravelBook(t.id);
      if (job.resultMediaId) { const ok = await downloadAndShareMedia(job.resultMediaId, 'application/pdf', `${t.title}.pdf`).catch(() => false); toast({ message: ok ? 'Travel book ready to share or save.' : 'Travel book exported.', tone: 'success' }); }
      router.push('/memories/exports');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const removeTrip = async () => {
    try { await api.memories.deleteTravel(t.id); await invalidate(); setDeleteOpen(false); toast({ message: 'Travel journal deleted. Memories are kept.', tone: 'success' }); router.replace('/memories/travel'); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <Text variant="label" color={c.gold}>TRAVEL JOURNAL</Text>
        <Text variant="display" color={c.ink}>{t.title}</Text>
        <Text color={c.gold} style={{ fontSize: 17 }}>{t.destination}{t.country ? `, ${t.country}` : ''}</Text>
        {t.startDate ? <Text variant="small" color={c.inkMuted}>{shortDay(t.startDate)}{t.endDate ? ` – ${shortDay(t.endDate)}` : ''}</Text> : null}
        {t.notes ? <Text color={c.ink} style={{ lineHeight: 24, marginTop: space.xs }}>{t.notes}</Text> : null}
      </Stack>
      <Row gap={space.xs} wrap>
        <Button size="sm" icon="add-circle-outline" label="Add memory" onPress={() => setAddOpen(true)} />
        <Button size="sm" variant="secondary" icon="download-outline" label={busy === 'export' ? 'Exporting…' : 'Export travel book'} loading={busy === 'export'} onPress={() => void exportBook()} />
        <Button size="sm" variant="danger" icon="trash-outline" label="Delete journal" onPress={() => setDeleteOpen(true)} />
      </Row>
      {(t.memories ?? []).length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.sm, padding: space.xl }}><MemoryMotif motif="travel-compass" width={64} height={64} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /><Text variant="editorial" color={c.ink}>No memories in this journey yet</Text><Text variant="small" color={c.inkMuted} center>Add a memory to begin the trip timeline.</Text><Button size="sm" label="Add a memory" onPress={() => setAddOpen(true)} /></Surface>
      ) : (
        <Stack gap={space.sm}>
          {(t.memories ?? []).map((m) => (
            <Stack key={m.id} gap={4}>
              {m.location?.city || m.location?.country ? <Text variant="caption" color={c.gold}>{[m.location.city, m.location.country].filter(Boolean).join(', ').toUpperCase()}</Text> : null}
              <MemoryCard memory={m} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />
              <Button size="sm" variant="tertiary" label="Remove from trip" onPress={() => void remove(m.id)} />
            </Stack>
          ))}
        </Stack>
      )}
      <Sheet visible={addOpen} title="Add a memory to this trip" onClose={() => setAddOpen(false)}>
        <Stack gap={space.xs}>
          {(memories.data?.items ?? []).filter((m) => !existing.has(m.id)).map((m) => <Button key={m.id} variant="outline" icon="add-circle-outline" label={`${m.title} · ${dayLabel(m.happenedOn)}`} loading={busy === m.id} onPress={() => void add(m.id)} />)}
          {(memories.data?.items ?? []).filter((m) => !existing.has(m.id)).length === 0 ? <Text variant="small" color={c.inkMuted}>Every available memory is already in this journal.</Text> : null}
        </Stack>
      </Sheet>
      <Dialog visible={deleteOpen} title="Delete this travel journal?" body="The journal and its ordering will be removed. The memories inside it are kept." confirmLabel="Delete journal" destructive onConfirm={() => void removeTrip()} onClose={() => setDeleteOpen(false)} />
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Voice */

export function VoiceMemoriesScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const voices = useMemoryQuery(['voice-list'], () => api.memories.voiceMemories());
  const recorder = useVoiceRecorder();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const [busy, setBusy] = useState(false);
  const nowLocal = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  const attach = async () => {
    if (!title.trim()) { toast({ message: 'Give this voice memory a title.', tone: 'error' }); return; }
    if (!recorder.local) { toast({ message: 'Record something first.', tone: 'error' }); return; }
    setBusy(true);
    try {
      const uploaded = await uploadAudioUri(recorder.local.uri, recorder.local.durationMs);
      if (!uploaded) throw new Error('upload');
      await api.memories.createVoiceMemory({ title: title.trim(), description: notes.trim() || null, happenedOn: date ?? nowLocal(), visibility, media: [{ mediaId: uploaded.id, role: 'voice' }] });
      await invalidate();
      recorder.setLocal(null); setTitle(''); setNotes(''); setDate(null);
      toast({ message: visibility === 'shared' ? 'Voice memory saved and shared.' : 'Voice memory saved privately.', tone: 'success' });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(false);
  };

  if (voices.isLoading) return <Loading layout="cards" />;
  if (voices.isError || !voices.data) return <ErrorState message={errorText(voices.error)} onRetry={() => void voices.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="VOICE MEMORIES" title="The sound of the people we love." body="Record a dua, a message for a future anniversary, a laugh, or a family story. Every recording stays private until you choose to share it." />
      <PrivacyNote icon="mic-outline">{voices.data.notice} Microphone access is requested only when you press Record, and recording stops when you leave this screen.</PrivacyNote>
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.sm }}>
        <Text variant="cardTitle" color={c.ink}>Record a new voice memory</Text>
        <TextField label="Title" value={title} onChangeText={setTitle} placeholder="A dua for our anniversary" maxLength={140} />
        <DateField label="Date" value={date} onChange={setDate} />
        <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={4000} placeholder="What is this recording about?" />
        <VisibilityControl value={visibility} onChange={setVisibility} partnerExists />
        {recorder.recording ? (
          <Surface tone="primarySoft" style={{ gap: space.xs }}>
            <Text variant="cardTitle" color={c.ink}>{recorder.paused ? 'Paused' : 'Recording'} · {formatClock(recorder.seconds * 1000)}</Text>
            <Row gap={space.xs}>
              <Button size="sm" variant="outline" icon={recorder.paused ? 'play-outline' : 'pause-outline'} label={recorder.paused ? 'Resume' : 'Pause'} onPress={recorder.pause} />
              <Button size="sm" icon="stop-outline" label="Stop" onPress={() => void recorder.stop()} />
            </Row>
          </Surface>
        ) : recorder.local ? (
          <Row gap={space.xs} wrap>
            <Button size="sm" icon="cloud-upload-outline" label={busy ? 'Saving…' : 'Save voice memory'} loading={busy} onPress={() => void attach()} />
            <Button size="sm" variant="outline" label="Record again" onPress={() => recorder.setLocal(null)} />
          </Row>
        ) : (
          <Button variant="secondary" icon="mic-outline" label="Start recording" onPress={async () => { const err = await recorder.start(); if (err) toast({ message: err, tone: 'error' }); }} />
        )}
      </Surface>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Saved voice memories</Text>
        {voices.data.items.length === 0 ? <Text variant="small" color={c.inkMuted}>No voice memories yet. Record a short message above.</Text> : voices.data.items.map((m) => {
          const audio = m.media.find((x) => x.kind === 'audio');
          return (
            <Surface key={m.id} tone="surface" style={{ borderColor: c.line, gap: space.sm }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle" color={c.ink}>{m.title}</Text><Text variant="caption" color={c.inkMuted}>{dayLabel(m.happenedOn)} · {m.media.find((x) => x.kind === 'audio')?.durationMs ? formatClock(m.media.find((x) => x.kind === 'audio')!.durationMs!) : 'Voice memory'}</Text></Stack>
                <VisibilityBadge visibility={m.visibility} mine={m.mine} />
              </Row>
              {audio ? <MemoryVoicePlayer mediaId={audio.id} label={m.title} /> : null}
              {m.description ? <Text variant="small" color={c.inkMuted}>{m.description}</Text> : null}
              <Row gap={space.xs} wrap>
                <Button size="sm" variant="outline" icon="open-outline" label="Open memory" onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />
                {audio ? <Button size="sm" variant="outline" icon="download-outline" label="Download" onPress={async () => { const ok = await downloadAndShareMedia(audio.id, audio.mime, `${m.title}.m4a`).catch(() => false); if (!ok) toast({ message: 'Could not prepare this download right now.', tone: 'error' }); }} /> : null}
              </Row>
            </Surface>
          );
        })}
      </Stack>
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Search */

export function MemorySearchScreen() {
  const c = useMemorialColors();
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [filters, setFilters] = useState(false);
  const [kind, setKind] = useState<'' | 'photo' | 'video' | 'voice'>('');
  const [category, setCategory] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const categories = useMemoryQuery(['categories'], api.memories.categories);
  useEffect(() => { const timer = setTimeout(() => setDebounced(query.trim()), 300); return () => clearTimeout(timer); }, [query]);
  const results = useMemoryQuery(['search', debounced, kind, category, favorite ? '1' : '0', from ?? '', to ?? ''], () => api.memories.search({ q: debounced || undefined, kind: kind || undefined, category: category || undefined, favorite: favorite ? '1' : undefined, from: from ?? undefined, to: to ?? undefined, limit: 40 }));
  const filtered = Boolean(debounced || kind || category || favorite || from || to);
  return (
    <Stack gap={space.md}>
      <Text variant="editorial" color={c.ink} style={{ fontSize: 30, lineHeight: 36 }}>Find a memory</Text>
      <SearchField value={query} onChangeText={setQuery} placeholder="Search titles, descriptions, tags, places…" />
      <Row style={{ justifyContent: 'space-between' }}>
        <Button size="sm" variant="outline" icon="options-outline" label={filters ? 'Hide filters' : 'Filters'} onPress={() => setFilters((f) => !f)} />
        {filtered ? <Button size="sm" variant="tertiary" label="Clear" onPress={() => { setQuery(''); setDebounced(''); setKind(''); setCategory(''); setFavorite(false); setFrom(null); setTo(null); }} /> : null}
      </Row>
      {filters ? (
        <Surface tone="surface" style={{ borderColor: c.line, gap: space.sm }}>
          <Row wrap gap={space.xs}>
            {([['', 'All media'], ['photo', 'Photographs'], ['video', 'Videos'], ['voice', 'Voice']] as const).map(([v, label]) => <Chip key={v} label={label} selected={kind === v} onPress={() => setKind(v as typeof kind)} />)}
            <Chip label="Favorites" icon="heart-outline" selected={favorite} onPress={() => setFavorite((f) => !f)} />
          </Row>
          <Select label="Category" value={category} options={[{ value: '', label: 'All categories' }, ...(categories.data?.items ?? []).map((x) => ({ value: x.key, label: x.name }))]} onChange={setCategory} />
          <Row gap={space.sm}>
            <View style={{ flex: 1 }}><DateField label="From date" value={from} onChange={setFrom} /></View>
            <View style={{ flex: 1 }}><DateField label="To date" value={to} onChange={setTo} /></View>
          </Row>
        </Surface>
      ) : null}
      {results.isLoading ? <Loading layout="cards" /> : results.isError ? <ErrorState message={errorText(results.error)} onRetry={() => void results.refetch()} /> : (results.data?.items ?? []).length === 0 ? (
        <Surface tone="surface" style={{ alignItems: 'center', gap: space.xs, padding: space.xl }}><Icon name="search-outline" size={28} color={c.gold} /><Text variant="cardTitle" color={c.ink}>{filtered ? 'No memories match' : 'Your memories will appear here'}</Text><Text variant="small" color={c.inkMuted} center>Search only looks inside memories you and your spouse have shared with each other. No facial recognition or external AI classification is used.</Text></Surface>
      ) : (
        <Stack gap={space.sm}>
          <Text variant="caption" color={c.inkMuted}>{results.data!.total} memor{results.data!.total === 1 ? 'y' : 'ies'} found</Text>
          <Row wrap gap={space.sm}>
            {(results.data?.items ?? []).map((m) => <MemoryCard key={m.id} memory={m} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />)}
          </Row>
        </Stack>
      )}
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Storage */

export function MemoryStorageScreen() {
  const c = useMemorialColors();
  const toast = useToast();
  const invalidate = useInvalidateMemories();
  const storage = useMemoryQuery(['storage'], () => api.memories.storage());
  const deleted = useMemoryQuery(['mediaDeleted'], () => api.memories.media.deleted());
  const [busy, setBusy] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [cacheCleared, setCacheCleared] = useState<string | null>(null);

  if (storage.isLoading) return <Loading layout="cards" />;
  if (storage.isError || !storage.data) return <ErrorState message={errorText(storage.error)} onRetry={() => void storage.refetch()} />;
  const s = storage.data.storage;
  const pct = Math.min(100, s.percentUsed);
  const restore = async (id: string) => {
    setBusy(id);
    try { await api.memories.media.restore(id); await invalidate(); await Promise.all([storage.refetch(), deleted.refetch()]); toast({ message: 'Media restored.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const purge = async () => {
    if (!removeId) return;
    setBusy(removeId);
    try { await api.memories.media.removePermanent(removeId); await invalidate(); await Promise.all([storage.refetch(), deleted.refetch()]); setRemoveId(null); toast({ message: 'Media permanently deleted.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const reconcile = async () => {
    setBusy('reconcile');
    try { await api.memories.reconcileStorage(); await invalidate(); await storage.refetch(); toast({ message: 'Storage usage recalculated.', tone: 'success' }); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
    setBusy(null);
  };
  const clearLocalCache = async () => {
    try {
      const dir = FileSystem.cacheDirectory;
      if (!dir) return;
      const files = await FileSystem.readDirectoryAsync(dir);
      let count = 0;
      for (const f of files) if (f.startsWith('noor-memory-')) { await FileSystem.deleteAsync(`${dir}${f}`, { idempotent: true }); count++; }
      setCacheCleared(`Cleared ${count} temporary downloaded file${count === 1 ? '' : 's'} from this device. Your cloud memories are untouched.`);
    } catch { setCacheCleared('Could not clear temporary files on this device.'); }
  };

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="STORAGE" title="Cloud storage, clearly shown." body="Your shared cloud allowance and the files that use it. Original memories are never deleted automatically because a plan changes." />
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.sm }}>
        <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" color={c.ink}>{s.plus ? 'NOOR Together Plus' : 'Free shared storage'}</Text><Text variant="small" color={c.gold}>{s.percentUsed}% used</Text></Row>
        <View style={[styles.progressTrack, { backgroundColor: c.paperAlt }]}><View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: pct >= 95 ? c.rose : c.gold }]} /></View>
        <Text variant="small" color={c.inkMuted}>{formatBytes(s.usedBytes)} used of {formatBytes(s.limitBytes)} · {formatBytes(s.reservedBytes)} reserved for uploads · {formatBytes(s.availableBytes)} available</Text>
        {s.warning ? <Text variant="small" color={c.rose}>{s.warning}</Text> : null}
        <Stack gap={4}>
          {([['Photographs', s.byKind.image, 'image-outline'], ['Videos', s.byKind.video, 'videocam-outline'], ['Voice recordings', s.byKind.audio, 'mic-outline'], ['Exported keepsakes', s.byKind.exports, 'download-outline'], ['Other', s.byKind.other, 'folder-outline']] as const).map(([label, bytes, icon]) => (
            <Row key={label} style={{ justifyContent: 'space-between' }}><Row gap={6}><Icon name={icon} size={16} color={c.gold} /><Text variant="small" color={c.ink}>{label}</Text></Row><Text variant="small" color={c.inkMuted}>{formatBytes(bytes)}</Text></Row>
          ))}
        </Stack>
        <Row gap={space.xs} wrap><Button size="sm" variant="outline" icon="refresh-outline" label={busy === 'reconcile' ? 'Recalculating…' : 'Reconcile usage'} loading={busy === 'reconcile'} onPress={() => void reconcile()} /><Button size="sm" variant="outline" icon="trash-outline" label="Clear temporary downloads" onPress={() => void clearLocalCache()} /></Row>
        {cacheCleared ? <Text variant="caption" color={c.inkMuted}>{cacheCleared}</Text> : null}
        <Text variant="caption" color={c.inkMuted}>Pending uploads: {s.pendingUploads} · Recently deleted: {formatBytes(s.recentlyDeletedBytes)} · Recovery window {s.policy.recentlyDeletedDays} days. After an entitlement expires, memories remain readable and exportable during a {s.policy.graceDays}-day grace period.</Text>
      </Surface>

      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Recently deleted</Text>
        {(deleted.data?.items ?? []).length === 0 ? <Text variant="small" color={c.inkMuted}>Nothing here. Deleted media you uploaded stays recoverable for a short period.</Text> : (deleted.data?.items ?? []).map((item) => (
          <Surface key={item.id} tone="surface" style={{ borderColor: c.line }}>
            <Row gap={space.sm}>
              {item.kind === 'image' ? <MemoryImage mediaId={item.id} variant="thumbnail" style={styles.deletedThumb} rounded label="Deleted image" /> : <View style={[styles.deletedThumb, { backgroundColor: c.paperAlt, alignItems: 'center', justifyContent: 'center' }]}><Icon name={item.kind === 'video' ? 'videocam-outline' : 'mic-outline'} size={22} color={c.gold} /></View>}
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="small" weight="semibold" color={c.ink}>{item.originalName ?? (item.kind === 'video' ? 'Video' : item.kind === 'audio' ? 'Voice recording' : 'Photograph')}</Text>
                <Text variant="caption" color={c.inkMuted}>{formatBytes(item.bytes)} · recover until {new Date(item.deleteAfter).toLocaleDateString()} · {item.referenced ? 'Still referenced' : 'No active references'}</Text>
              </Stack>
            </Row>
            <Row gap={space.xs} style={{ marginTop: space.xs }}>
              <Button size="sm" variant="secondary" label="Restore" loading={busy === item.id} onPress={() => void restore(item.id)} />
              <Button size="sm" variant="outline" icon="trash-outline" label="Delete permanently" onPress={() => setRemoveId(item.id)} />
            </Row>
          </Surface>
        ))}
      </Stack>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Recent storage activity</Text>
        {storage.data.transactions.slice(0, 12).map((tx) => (
          <Row key={tx.id} style={{ justifyContent: 'space-between' }}><Stack gap={0} style={{ flex: 1 }}><Text variant="small" color={c.ink}>{tx.note ?? tx.kind}</Text><Text variant="caption" color={c.inkMuted}>{new Date(tx.createdAt).toLocaleString()}</Text></Stack><Text variant="caption" color={tx.bytes < 0 ? c.rose : c.gold}>{tx.bytes > 0 ? '+' : ''}{formatBytes(Math.abs(tx.bytes))}</Text></Row>
        ))}
      </Stack>
      <PrivacyNote>Local device storage is separate from cloud storage. Clearing temporary downloads only removes cached copies on this phone. Original media is not deleted without your explicit confirmation.</PrivacyNote>
      <Dialog visible={Boolean(removeId)} title="Permanently delete this file?" body="This cannot be undone. If the file is still used by a memory, album, scrapbook or display, remove those references first." confirmLabel="Delete permanently" destructive loading={Boolean(busy)} onConfirm={() => void purge()} onClose={() => setRemoveId(null)} />
    </Stack>
  );
}

/* ------------------------------------------------------------------------------------------------------------ Privacy */

export function MemoriesPrivacyScreen() {
  const c = useMemorialColors();
  const invalidate = useInvalidateMemories();
  const privacy = useMemoryQuery(['privacy'], () => api.memories.privacy());
  const toast = useToast();
  if (privacy.isLoading) return <Loading layout="cards" />;
  if (privacy.isError || !privacy.data) return <ErrorState message={errorText(privacy.error)} onRetry={() => void privacy.refetch()} />;
  const p = privacy.data;
  const setPrefs = async (patch: Record<string, boolean>) => {
    try { await api.memories.updatePreferences(patch); await invalidate(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow="PRIVACY & SHARING" title="Yours, until you choose otherwise." body="Memories are private by default. Every read and every media file is authorized on the server — not just hidden in the app." />
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.xs }}>
        <Text variant="cardTitle" color={c.ink}>Your preferences</Text>
        <Toggle label="Memory resurfacing" value={p.preferences.resurfacingEnabled} onChange={(v) => void setPrefs({ resurfacingEnabled: v })} />
        <Toggle label="On This Day" value={p.preferences.onThisDayEnabled} onChange={(v) => void setPrefs({ onThisDayEnabled: v })} />
        <Toggle label="Anniversary reminders" value={p.preferences.anniversariesEnabled} onChange={(v) => void setPrefs({ anniversariesEnabled: v })} />
        <Toggle label="Time capsule reminders" value={p.preferences.capsuleRemindersEnabled} onChange={(v) => void setPrefs({ capsuleRemindersEnabled: v })} />
        <Toggle label="Export completed notifications" value={p.preferences.exportNotificationsEnabled} onChange={(v) => void setPrefs({ exportNotificationsEnabled: v })} />
      </Surface>
      <Surface tone="surface" style={{ borderColor: c.line, gap: space.sm }}>
        <Text variant="cardTitle" color={c.ink}>How NOOR protects your memories</Text>
        <Row gap={6} align="flex-start"><Icon name="lock-closed-outline" size={16} color={c.gold} /><Text variant="small" color={c.ink} style={{ flex: 1 }}>{p.policy.defaultVisibility}</Text></Row>
        <Text variant="small" color={c.inkMuted}>Private: {p.policy.privateContent.join(', ')}.</Text>
        <Text variant="small" color={c.inkMuted}>Shared only when authorized: {p.policy.sharedOnlyWhenAuthorized.join(', ')}.</Text>
        <Text variant="small" color={c.inkMuted}>{p.policy.sealedCapsuleNotice}</Text>
        <Text variant="small" color={c.inkMuted}>{p.policy.unlinkBehavior}</Text>
        <Text variant="small" color={c.inkMuted}>{p.policy.deletionBehavior}</Text>
        <Row wrap gap={space.xs}>
          <Chip label={`Transport encryption: ${p.policy.transportEncryption ? 'yes' : 'no'}`} selected onPress={() => undefined} />
          <Chip label={`End-to-end encryption: ${p.policy.endToEndEncryption ? 'yes' : 'not implemented'}`} onPress={() => undefined} />
          <Chip label="Admin access to private content: no" selected onPress={() => undefined} />
          <Chip label="External AI processing: no" selected onPress={() => undefined} />
          <Chip label="Location tracking: never" selected onPress={() => undefined} />
        </Row>
      </Surface>
      <Stack gap={space.sm}>
        <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>Recent sharing changes</Text>
        {p.events.length === 0 ? <Text variant="small" color={c.inkMuted}>No sharing changes recorded yet.</Text> : p.events.map((ev) => (
          <Row key={ev.id} style={{ justifyContent: 'space-between' }}><Text variant="small" color={c.ink}>{ev.resourceType} · {ev.action}</Text><Text variant="caption" color={c.inkMuted}>{new Date(ev.createdAt).toLocaleString()}</Text></Row>
        ))}
      </Stack>
      <PrivacyNote>Deleting a memory never deletes your spouse’s independently owned original files. You can revoke sharing at any time; access stops on the next request. Exports you have already downloaded or shared outside NOOR Together cannot be recalled.</PrivacyNote>
    </Stack>
  );
}

const styles = StyleSheet.create({
  calendarCard: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.xl, gap: space.sm },
  weekHeader: { justifyContent: 'space-between', marginTop: space.xs },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  calendarCell: { width: '14.28%', minHeight: 48, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 4 },
  dotSmall: { width: 4, height: 4, borderRadius: 2 },
  mapIllustration: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden', minHeight: 170, justifyContent: 'center' },
  mapPin: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: radius.pill, borderWidth: 1.5, paddingHorizontal: 8, paddingVertical: 4 },
  pinRow: { borderWidth: StyleSheet.hairlineWidth * 2, borderRadius: radius.lg },
  pinThumb: { width: 54, height: 54, borderRadius: radius.md },
  tripThumb: { width: 58, height: 58, borderRadius: radius.md },
  progressTrack: { height: 10, borderRadius: 5, overflow: 'hidden' },
  progressFill: { height: 10, borderRadius: 5 },
  deletedThumb: { width: 52, height: 52, borderRadius: radius.md },
});
