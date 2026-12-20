/** Collaborative travel planner: trips, invitations, itinerary, packing lists, reservations and estimated vs actual budgets. */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Icon, IconButton, Pill, ProgressBar, Row, Screen, Segmented, Select, Stack, Surface, Text, TextField, Toggle, useTheme, useToast, OurLifeArt } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, moneyInputMinor, shortDay, todayIso, useLifeColors } from './shared';

const CURRENCIES = ['USD', 'AED', 'SAR', 'GBP', 'EUR', 'LKR', 'INR', 'PKR', 'MYR', 'IDR', 'CAD', 'AUD', 'SGD'].map((c) => ({ value: c, label: c }));
const BUDGET_CATEGORIES = ['transportation', 'accommodation', 'food', 'activities', 'shopping', 'emergency', 'other'];

export function LifeTravelScreen() {
  const toast = useToast();
  const c = useLifeColors('travel');
  const [title, setTitle] = useState(''); const [destination, setDestination] = useState(''); const [startDate, setStartDate] = useState(''); const [endDate, setEndDate] = useState(''); const [budget, setBudget] = useState(''); const [currency, setCurrency] = useState('USD'); const [templateKey, setTemplateKey] = useState(''); const [visibility, setVisibility] = useState<'shared' | 'private'>('shared');
  const [formOpen, setFormOpen] = useState(false);
  const trips = useQuery({ queryKey: ['life', 'trips'], queryFn: () => api.life.travel.trips({}) });
  const templates = useQuery({ queryKey: ['life', 'travel', 'packing-templates'], queryFn: api.life.travel.packingTemplates });
  const create = useAction(async () => api.life.travel.createTrip({ title: title.trim(), destination: destination.trim() || null, startDate: startDate.trim() || null, endDate: endDate.trim() || null, estimatedBudgetMinor: budget.trim() ? moneyInputMinor(budget) : null, currency, templateKey: templateKey || undefined, visibility }), { invalidate: [['life']], onDone: (trip) => { setTitle(''); setDestination(''); setStartDate(''); setEndDate(''); setBudget(''); setTemplateKey(''); setFormOpen(false); toast({ message: 'Trip created. Reservations are never booked by the app.', tone: 'success' }); router.push({ pathname: '/future/trip', params: { id: trip.id } }); } });
  if (trips.isLoading) return <LifeLoading />;
  if (trips.isError || !trips.data) return <LifeError message={errorText(trips.error)} onRetry={() => void trips.refetch()} />;
  const items = trips.data.items as Array<{ id: string; title: string; destination: string | null; startDate: string | null; endDate: string | null; status: string; estimatedBudgetMinor: number | null; currency: string; coverArtKey: string | null; visibility: string; version: number }>;
  return (
    <Screen title="Travel Planner" subtitle="Plan journeys together — itinerary, packing and budget." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="travel" eyebrow="JOURNEYS" title="Our travels" body="Dream destinations, day-by-day itineraries, shared packing lists and a travel budget. Nothing is booked automatically." art="travel" variant={1}>
          <Row wrap gap={space.xs}><Button size="sm" label={formOpen ? 'Close' : 'Plan a trip'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} /><Button size="sm" variant="secondary" label="Travel journals" icon="book-outline" onPress={() => router.push('/memories/travel')} /></Row>
        </LifeHero>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Trip title" value={title} onChangeText={setTitle} placeholder="Umrah journey, weekend by the sea…" />
              <TextField label="Destination" value={destination} onChangeText={setDestination} placeholder="City or region" />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} /></View><View style={{ flex: 1 }}><TextField label="End (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} /></View></Row>
              <Row gap={space.sm}><View style={{ flex: 2 }}><TextField label="Estimated budget (optional)" value={budget} onChangeText={setBudget} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><Select label="Currency" value={currency} onChange={setCurrency} options={CURRENCIES} /></View></Row>
              <Select label="Start packing from a template" value={templateKey} onChange={setTemplateKey} options={[{ value: '', label: 'No packing list yet' }, ...(templates.data?.items ?? []).map((t) => ({ value: t.key, label: t.title }))]} />
              <Segmented value={visibility} onChange={setVisibility} label="Trip visibility" options={[{ value: 'shared', label: 'Shared & invite spouse', icon: 'people-outline' }, { value: 'private', label: 'Only me', icon: 'lock-closed-outline' }]} />
              <Button label="Create trip" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        {templates.data?.items.length ? (
          <LifeSection title="Packing list templates" subtitle="Editable checklists only — always verify official travel, visa and health requirements yourself.">
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
              {templates.data.items.map((tpl, i) => (
                <LifeCard key={tpl.key} style={{ width: 170 }} label={`${tpl.title} packing template`}>
                  <Stack gap={4}><OurLifeArt category="travel" variant={i} width="100%" height={70} rounded={radius.md} /><Text weight="semibold" numberOfLines={2}>{tpl.title}</Text><Text variant="caption" muted>{tpl.items.length} items</Text></Stack>
                </LifeCard>
              ))}
            </ScrollView>
            <LifeNotice>{templates.data.notice}</LifeNotice>
          </LifeSection>
        ) : null}
        <LifeSection title="Our trips">
          {items.length === 0 ? <LifeNotice>No trips planned yet. Even a local day trip can be a journey.</LifeNotice> : items.map((trip, i) => (
            <LifeCard key={trip.id} onPress={() => router.push({ pathname: '/future/trip', params: { id: trip.id } })} label={`Open trip ${trip.title}`}>
              <Row gap={space.sm} align="flex-start">
                <OurLifeArt category="travel" variant={i} size={68} rounded={radius.md} />
                <Stack gap={2} style={{ flex: 1 }}>
                  <Row style={{ justifyContent: 'space-between' }}><Text variant="cardTitle" style={{ flex: 1 }}>{trip.title}</Text><PrivacyPill visibility={trip.visibility} mine /></Row>
                  <Text variant="small" muted>{trip.destination ?? 'Destination to decide'}{trip.startDate ? ` · ${shortDay(trip.startDate)}${trip.endDate ? ` – ${shortDay(trip.endDate)}` : ''}` : ''}</Text>
                  <Row wrap gap={4}><Pill label={trip.status.replaceAll('_', ' ')} tone="primarySoft" />{trip.estimatedBudgetMinor !== null ? <Pill label={`Budget ${trip.currency} ${(trip.estimatedBudgetMinor / 100).toFixed(2)}`} tone="surfaceMuted" /> : null}</Row>
                </Stack>
                <Icon name="chevron-forward" size={18} color={c.muted} />
              </Row>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeNotice tone="privacy">Trip budgets show estimated categories and actual shared expenses only. Personal expenses linked to a trip remain private to their owner. No payment, booking or bank connection happens here.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeTripScreen() {
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('travel');
  const { colors } = useTheme();
  const trip = useQuery({ queryKey: ['life', 'trip', id], queryFn: () => api.life.travel.trip(id), enabled: Boolean(id) });
  const templates = useQuery({ queryKey: ['life', 'travel', 'packing-templates'], queryFn: api.life.travel.packingTemplates });
  const [day, setDay] = useState(todayIso()); const [startTime, setStartTime] = useState('09:00'); const [endTime, setEndTime] = useState(''); const [itemTitle, setItemTitle] = useState(''); const [location, setLocation] = useState(''); const [transport, setTransport] = useState(''); const [toCalendar, setToCalendar] = useState(true);
  const [packingTitle, setPackingTitle] = useState(''); const [packingKind, setPackingKind] = useState<'shared' | 'individual'>('shared'); const [packingTemplate, setPackingTemplate] = useState(''); const [newPackingFor, setNewPackingFor] = useState<string | null>(null); const [packingItemName, setPackingItemName] = useState(''); const [packingQty, setPackingQty] = useState('1');
  const [resLabel, setResLabel] = useState(''); const [resRef, setResRef] = useState(''); const [resKind, setResKind] = useState('hotel');
  const [placeName, setPlaceName] = useState(''); const [placeNotes, setPlaceNotes] = useState('');
  const [budgetCat, setBudgetCat] = useState('transportation'); const [budgetAmount, setBudgetAmount] = useState('');
  const [notes, setNotes] = useState('');
  const addItinerary = useAction(async () => api.life.travel.addItinerary(id, { dayDate: day, startTime: startTime.trim() || null, endTime: endTime.trim() || null, title: itemTitle.trim(), location: location.trim() || null, transportationNotes: transport.trim() || null, addToCalendar: toCalendar }), { invalidate: [['life']], onDone: () => { setItemTitle(''); setLocation(''); setTransport(''); setEndTime(''); } });
  const updateItinerary = useAction(async ({ itemId, patch }: { itemId: string; patch: Record<string, unknown> }) => api.life.travel.updateItinerary(itemId, patch), { invalidate: [['life']] });
  const removeItinerary = useAction(async (itemId: string) => api.life.travel.removeItinerary(itemId), { invalidate: [['life']] });
  const reorder = useAction(async ({ dayDate, itemIds }: { dayDate: string; itemIds: string[] }) => api.life.travel.reorderItinerary(id, dayDate, itemIds), { invalidate: [['life']] });
  const respond = useAction(async (response: 'accepted' | 'declined') => api.life.travel.respond(id, response), { invalidate: [['life']] });
  const createList = useAction(async () => packingTemplate ? api.life.travel.packingFromTemplate(id, { templateKey: packingTemplate, kind: packingKind }) : api.life.travel.createPackingList(id, { title: packingTitle.trim(), kind: packingKind }), { invalidate: [['life']], onDone: () => { setPackingTitle(''); setPackingTemplate(''); } });
  const addPacking = useAction(async (listId: string) => { await api.life.travel.addPackingItem(listId, { name: packingItemName.trim(), quantity: Math.max(1, Number(packingQty) || 1) }); setPackingItemName(''); setPackingQty('1'); setNewPackingFor(null); }, { invalidate: [['life']] });
  const updatePacking = useAction(async ({ itemId, patch }: { itemId: string; patch: Record<string, unknown> }) => api.life.travel.updatePackingItem(itemId, patch), { invalidate: [['life']] });
  const removePacking = useAction(async (itemId: string) => api.life.travel.removePackingItem(itemId), { invalidate: [['life']] });
  const addReservation = useAction(async () => api.life.travel.addReservation(id, { label: resLabel.trim(), reference: resRef.trim(), kind: resKind }), { invalidate: [['life']], onDone: () => { setResLabel(''); setResRef(''); } });
  const addPlace = useAction(async () => api.life.travel.addPlace(id, { name: placeName.trim(), notes: placeNotes.trim() || null }), { invalidate: [['life']], onDone: () => { setPlaceName(''); setPlaceNotes(''); } });
  const setBudget = useAction(async () => api.life.travel.setBudget(id, { category: budgetCat, estimatedMinor: moneyInputMinor(budgetAmount), currency: trip.data?.currency ?? 'USD' }), { invalidate: [['life']], onDone: () => setBudgetAmount('') });
  const patchTrip = useAction(async (patch: Record<string, unknown>) => api.life.travel.updateTrip(id, patch), { invalidate: [['life']] });
  if (trip.isLoading) return <LifeLoading />;
  if (trip.isError || !trip.data) return <LifeError message={errorText(trip.error)} onRetry={() => void trip.refetch()} />;
  const t = trip.data;
  const myMember = t.members.find((m) => m.userId === me?.user.id);
  const itineraryByDay = new Map<string, typeof t.itinerary>();
  for (const item of t.itinerary) { const list = itineraryByDay.get(item.dayDate) ?? []; list.push(item); itineraryByDay.set(item.dayDate, list); }
  const estimated = t.budgetItems.reduce((s, b) => s + b.estimatedMinor, 0);
  return (
    <Screen title={t.title} subtitle={[t.destination, t.startDate ? `${shortDay(t.startDate)}${t.endDate ? ` – ${shortDay(t.endDate)}` : ''}` : null].filter(Boolean).join(' · ') || 'Trip plan'} onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/travel'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="travel" eyebrow="TRIP PLANNER" title={t.title} body={t.notes ?? 'A shared plan. The app does not make bookings — save the references you enter yourself.'} art="travel" variant={t.title.length}>
          <Row wrap gap={space.xs}>
            <Pill label={t.status.replaceAll('_', ' ')} tone="primarySoft" />
            <PrivacyPill visibility={t.visibility} mine />
            {t.startDate ? <Pill label={`${formatDate(t.startDate)}${t.endDate ? ` – ${formatDate(t.endDate)}` : ''}`} tone="surfaceMuted" icon="calendar-outline" /> : null}
          </Row>
        </LifeHero>
        {myMember?.status === 'invited' ? (
          <LifeCard tone={c.soft}>
            <Stack gap={space.xs}><Text weight="semibold">You were invited to this trip</Text><Row gap={space.xs}><Button size="sm" label="Join trip" onPress={() => respond.mutate('accepted')} /><Button size="sm" variant="secondary" label="Decline" onPress={() => respond.mutate('declined')} /></Row></Stack>
          </LifeCard>
        ) : null}
        <LifeCard>
          <Stack gap={space.xs}>
            <Text variant="label" muted>TRAVELERS</Text>
            <Row wrap gap={space.xs}>{t.members.map((m) => <Pill key={m.userId} label={`${m.userId === me?.user.id ? 'You' : me?.couple?.partner?.displayName ?? 'Spouse'} · ${m.status}${m.role === 'owner' ? ' · planner' : ''}`} tone={m.status === 'accepted' ? 'successSoft' : 'surfaceMuted'} />)}</Row>
          </Stack>
        </LifeCard>

        <LifeSection title="Itinerary" subtitle="Day by day. Reorder with the arrow buttons; entries can also be copied to your shared calendar.">
          {[...itineraryByDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, list]) => (
            <LifeCard key={date}>
              <Stack gap={space.xs}>
                <Text variant="cardTitle">{formatDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}</Text>
                {list.map((item, idx) => (
                  <Surface key={item.id} tone="surfaceMuted">
                    <Stack gap={4}>
                      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <Stack gap={1} style={{ flex: 1 }}>
                          <Text weight="semibold">{item.startTime ? `${item.startTime}${item.endTime ? `–${item.endTime}` : ''} · ` : ''}{item.title}</Text>
                          {item.location ? <Text variant="caption" muted>{item.location}</Text> : null}
                          {item.transportationNotes ? <Text variant="caption" muted>Transport: {item.transportationNotes}</Text> : null}
                          <Row wrap gap={4}>{item.mealPlan ? <Pill label={item.mealPlan} tone="surfaceMuted" /> : null}{item.estimatedCostMinor !== null ? <Pill label={`Est. ${item.currency ?? t.currency} ${(item.estimatedCostMinor / 100).toFixed(2)}`} tone="surfaceMuted" /> : null}{item.reservationReferenceId ? <Pill label="Reservation linked" tone="primarySoft" /> : null}</Row>
                        </Stack>
                        <Row gap={4}>
                          <IconButton size={30} icon="arrow-up-outline" label="Move earlier" disabled={idx === 0} onPress={() => reorder.mutate({ dayDate: date, itemIds: [item.id, ...list.filter((x) => x.id !== item.id).map((x) => x.id)] })} />
                          <IconButton size={30} icon="arrow-down-outline" label="Move later" disabled={idx === list.length - 1} onPress={() => reorder.mutate({ dayDate: date, itemIds: [...list.filter((x) => x.id !== item.id).map((x) => x.id), item.id] })} />
                          <IconButton size={30} icon="trash-outline" label={`Remove ${item.title}`} onPress={() => removeItinerary.mutate(item.id)} />
                        </Row>
                      </Row>
                    </Stack>
                  </Surface>
                ))}
              </Stack>
            </LifeCard>
          ))}
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">Add itinerary item</Text>
              <TextField label="Title" value={itemTitle} onChangeText={setItemTitle} placeholder="Airport transfer, museum visit…" />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Day (YYYY-MM-DD)" value={day} onChangeText={setDay} /></View><View style={{ flex: 1 }}><TextField label="Start HH:MM" value={startTime} onChangeText={setStartTime} /></View><View style={{ flex: 1 }}><TextField label="End HH:MM" value={endTime} onChangeText={setEndTime} /></View></Row>
              <TextField label="Location (optional)" value={location} onChangeText={setLocation} />
              <TextField label="Transportation notes (optional)" value={transport} onChangeText={setTransport} />
              <Toggle label="Copy to our shared calendar" value={toCalendar} onChange={setToCalendar} />
              <Button label="Add to itinerary" loading={addItinerary.isPending} disabled={!itemTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(day)} onPress={() => addItinerary.mutate(undefined as never)} />
              <Text variant="caption" muted>Travel time is whatever you enter; we never fabricate opening hours, availability or visa requirements.</Text>
            </Stack>
          </LifeCard>
        </LifeSection>

        <LifeSection title="Packing lists" subtitle="Individual lists are visible only to their owner.">
          {t.packingLists.map((list) => (
            <LifeCard key={list.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="cardTitle">{list.title}</Text><Text variant="caption" muted>{list.kind === 'individual' ? 'Personal list' : 'Shared list'}{list.templateKey ? ` · from ${list.templateKey} template` : ''} · {list.items.filter((i) => i.packed).length}/{list.items.length} packed</Text></Stack><Icon name="briefcase-outline" size={20} color={c.pal.primary} /></Row>
                <ProgressBar value={list.items.length ? list.items.filter((i) => i.packed).length / list.items.length : 0} label={`${list.title} packed`} color={c.pal.primary} />
                {list.items.map((item) => (
                  <Row key={item.id} gap={space.xs}>
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.packed }} accessibilityLabel={`${item.name}, ${item.packed ? 'packed' : 'not packed'}`} onPress={() => updatePacking.mutate({ itemId: item.id, patch: { packed: !item.packed } })} hitSlop={6} style={[styles.check, { borderColor: item.packed ? c.pal.primary : c.line, backgroundColor: item.packed ? c.pal.primary : 'transparent' }]}>{item.packed ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}</Pressable>
                    <Text variant="small" style={{ flex: 1, textDecorationLine: item.packed ? 'line-through' : 'none' }} color={item.packed ? c.muted : undefined}>{item.name}{item.quantity > 1 ? ` × ${item.quantity}` : ''}{item.note ? ` · ${item.note}` : ''}</Text>
                    <IconButton size={28} icon="close-outline" label={`Remove ${item.name}`} onPress={() => removePacking.mutate(item.id)} />
                  </Row>
                ))}
                {newPackingFor === list.id ? (
                  <Row gap={space.xs}>
                    <View style={{ flex: 2 }}><TextField label="Item" value={packingItemName} onChangeText={setPackingItemName} /></View>
                    <View style={{ flex: 1 }}><TextField label="Qty" value={packingQty} onChangeText={setPackingQty} keyboardType="number-pad" /></View>
                    <Button size="md" label="Add" disabled={!packingItemName.trim()} onPress={() => addPacking.mutate(list.id)} />
                  </Row>
                ) : null}
                <Button size="sm" variant="secondary" label="Add packing item" icon="add-outline" onPress={() => setNewPackingFor(newPackingFor === list.id ? null : list.id)} />
              </Stack>
            </LifeCard>
          ))}
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">New packing list</Text>
              <TextField label="List title" value={packingTitle} onChangeText={setPackingTitle} placeholder="Our shared suitcase" />
              <Select label="Or use a template" value={packingTemplate} onChange={setPackingTemplate} options={[{ value: '', label: 'No template' }, ...(templates.data?.items ?? []).map((tpl) => ({ value: tpl.key, label: `${tpl.title} (${tpl.items.length} items)` }))]} />
              <Segmented value={packingKind} onChange={setPackingKind} label="List kind" options={[{ value: 'shared', label: 'Shared', icon: 'people-outline' }, { value: 'individual', label: 'Only mine', icon: 'lock-closed-outline' }]} />
              <Button label="Create packing list" loading={createList.isPending} disabled={!packingTemplate && !packingTitle.trim()} onPress={() => createList.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        </LifeSection>

        <LifeSection title="Reservations & saved places" subtitle="References you enter yourself. The app never claims a reservation was made.">
          {t.reservations.map((r) => <LifeCard key={r.id}><Stack gap={1}><Text weight="semibold">{r.label}</Text><Text variant="small" muted>{r.kind} · {r.reference}</Text></Stack></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Save a reservation reference</Text><TextField label="Label" value={resLabel} onChangeText={setResLabel} placeholder="Hotel, train…" /><TextField label="Reference" value={resRef} onChangeText={setResRef} /><Select label="Kind" value={resKind} onChange={setResKind} options={['hotel', 'flight', 'train', 'car', 'activity', 'other'].map((k) => ({ value: k, label: k }))} /><Button size="sm" label="Save reference" loading={addReservation.isPending} disabled={!resLabel.trim() || !resRef.trim()} onPress={() => addReservation.mutate(undefined as never)} /></Stack></LifeCard>
          {t.savedPlaces.map((p) => <LifeCard key={p.id}><Stack gap={1}><Text weight="semibold">{p.name}</Text>{p.notes ? <Text variant="small" muted>{p.notes}</Text> : null}</Stack></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Save a place</Text><TextField label="Place name" value={placeName} onChangeText={setPlaceName} /><TextField label="Notes (optional)" value={placeNotes} onChangeText={setPlaceNotes} /><Button size="sm" label="Save place" loading={addPlace.isPending} disabled={!placeName.trim()} onPress={() => addPlace.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>

        <LifeSection title="Travel budget" subtitle={`Estimated ${t.currency} ${(estimated / 100).toFixed(2)}${t.estimatedBudgetMinor !== null ? ` · target ${(t.estimatedBudgetMinor / 100).toFixed(2)}` : ''} · actual shared ${t.actualSpendMinor !== null ? `${t.currency} ${(t.actualSpendMinor / 100).toFixed(2)}` : '—'}`}>
          <LifeCard>
            <Stack gap={space.xs}>
              {t.budgetItems.map((b) => <Row key={b.id} style={{ justifyContent: 'space-between' }}><Text variant="small">{b.category.replaceAll('_', ' ')}</Text><Text variant="small" weight="semibold">{b.currency} {(b.estimatedMinor / 100).toFixed(2)}</Text></Row>)}
              <ProgressBar value={estimated > 0 ? Math.min(1, (t.actualSpendMinor ?? 0) / estimated) : 0} label="Trip budget used by shared expenses" color={c.pal.accent} />
              <Row gap={space.xs}><View style={{ flex: 1 }}><Select label="Category" value={budgetCat} onChange={setBudgetCat} options={BUDGET_CATEGORIES.map((k) => ({ value: k, label: k }))} /></View><View style={{ flex: 1 }}><TextField label="Estimated amount" value={budgetAmount} onChangeText={setBudgetAmount} keyboardType="decimal-pad" /></View></Row>
              <Button size="sm" variant="secondary" label="Save budget line" loading={setBudget.isPending} disabled={!budgetAmount.trim()} onPress={() => setBudget.mutate(undefined as never)} />
              <Text variant="caption" muted>Link shared expenses to this trip in Our Finances. Private expenses stay hidden from your spouse and from this total.</Text>
              <Button size="sm" variant="tertiary" label="Open Our Finances" onPress={() => router.push('/future/finances')} />
            </Stack>
          </LifeCard>
        </LifeSection>

        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Trip notes & status</Text>
            <TextField label="Notes" value={notes} onChangeText={setNotes} placeholder={t.notes ?? 'Accommodation ideas, questions to check…'} multiline />
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" label="Save notes" loading={patchTrip.isPending} onPress={() => patchTrip.mutate({ notes: notes.trim() || null })} />
              {t.status === 'planning' ? <Button size="sm" variant="secondary" label="Mark confirmed by us" onPress={() => patchTrip.mutate({ status: 'confirmed_by_user' })} /> : null}
              {t.status !== 'completed' ? <Button size="sm" variant="tertiary" label="Mark completed" onPress={() => patchTrip.mutate({ status: 'completed' })} /> : null}
            </Row>
          </Stack>
        </LifeCard>
        <LifeNotice tone="privacy">Emergency contacts you enter stay visible only to trip members. Individual packing lists are filtered by the server for each spouse.</LifeNotice>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
