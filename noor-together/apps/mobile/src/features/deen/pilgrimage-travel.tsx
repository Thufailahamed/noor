/** Hajj & Umrah travel mode: compact, offline-friendly planning with user-entered data only. */
import { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, ErrorState, Icon, Loading, Row, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { PilgrimagePlanDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenSection, useDeenColors } from './shared';

type Tab = 'overview' | 'checklist' | 'packing' | 'itinerary' | 'contacts' | 'expenses' | 'duas' | 'resources';

export function PilgrimageTravelScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const [largeText, setLargeText] = useState(false);
  const [tab, setTab] = useState<Tab>('overview');
  const overview = useQuery({ queryKey: ['deen', 'pilgrimage'], queryFn: api.deen.pilgrimage.overview });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PilgrimagePlanDto | null>(null);
  const [newKind, setNewKind] = useState<'hajj' | 'umrah'>('umrah');
  const [newTitle, setNewTitle] = useState('');
  const [label, setLabel] = useState('');
  const [detail, setDetail] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('USD');
  const [day, setDay] = useState('');
  const plans = overview.data?.plans ?? [];
  const current = plans.find((p) => p.id === selectedId) ?? plans[0];

  useEffect(() => {
    if (current && (!draft || draft.id !== current.id)) setDraft(JSON.parse(JSON.stringify(current)) as PilgrimagePlanDto);
  }, [current, draft]);

  const createPlan = useAction(async () => api.deen.pilgrimage.createPlan({ kind: newKind, title: newTitle.trim(), checklist: [], notes: null }), {
    invalidate: [['deen', 'pilgrimage']],
    onDone: (plan) => { setSelectedId(plan.id); setNewTitle(''); toast({ message: 'Shared pilgrimage plan created.', tone: 'success' }); },
  });
  const savePlan = useAction(async () => {
    if (!draft) return;
    return api.deen.pilgrimage.updatePlan(draft.id, {
      title: draft.title, targetDate: draft.targetDate, status: draft.status, notes: draft.notes,
      checklist: draft.checklist.map((x) => ({ ...x, owner: x.owner })), packing: draft.packing ?? [], itinerary: draft.itinerary ?? [], contacts: draft.contacts ?? [], expenses: draft.expenses ?? [],
    });
  }, { invalidate: [['deen', 'pilgrimage']], onDone: () => toast({ message: 'Travel plan saved for both spouses.', tone: 'success' }) });

  if (overview.isLoading) return <Loading layout="cards" />;
  if (overview.isError || !overview.data) return <ErrorState message={errorText(overview.error)} onRetry={() => void overview.refetch()} />;
  const o = overview.data;
  const textStyle = largeText ? { fontSize: 19, lineHeight: 29 } : { fontSize: 16, lineHeight: 24 };
  const addItem = () => {
    if (!draft || !label.trim()) return;
    if (tab === 'checklist') setDraft({ ...draft, checklist: [...draft.checklist, { id: `c-${Date.now()}`, label: label.trim(), done: false, owner: 'shared' }] });
    else if (tab === 'packing') setDraft({ ...draft, packing: [...(draft.packing ?? []), { id: `p-${Date.now()}`, label: label.trim(), done: false }] });
    else if (tab === 'itinerary') setDraft({ ...draft, itinerary: [...(draft.itinerary ?? []), { id: `i-${Date.now()}`, day: day.trim() || null, title: label.trim(), note: detail.trim() || null, done: false }] });
    else if (tab === 'contacts') setDraft({ ...draft, contacts: [...(draft.contacts ?? []), { id: `x-${Date.now()}`, label: label.trim(), detail: detail.trim() || '—' }] });
    else if (tab === 'expenses') setDraft({ ...draft, expenses: [...(draft.expenses ?? []), { id: `e-${Date.now()}`, label: label.trim(), amountMinor: Math.max(0, Math.round((Number(amount) || 0) * 100)), currency: currency.toUpperCase().slice(0, 3) || 'USD', note: detail.trim() || null }] });
    setLabel(''); setDetail(''); setAmount(''); setDay('');
  };
  const totalExpenses = (draft?.expenses ?? []).reduce((s, e) => s + e.amountMinor, 0);
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="salah" eyebrow="COMPACT TRAVEL MODE" title="Hajj & Umrah travel mode" body="A calm offline-friendly dashboard for your plans, lists, contacts, notes and duas." />
      <Toggle label="Larger accessible text" value={largeText} onChange={setLargeText} hint="Increases body text size for easier reading while travelling." />
      <DeenNotice tone="gold" icon="information-circle-outline">User-entered planning only. NOOR does not publish visa rules, restrictions, costs or ritual instructions here. Always verify current requirements with official sources (haj.gov.sa, nusuk.sa) and learn rituals from a qualified teacher. This app does not simulate or score pilgrimage completion.</DeenNotice>

      {plans.length === 0 ? (
        <DeenSection title="Create your first travel plan">
          <DeenCard>
            <Stack gap={space.sm}>
              <Select label="Journey" value={newKind} onChange={(v) => setNewKind(v as 'hajj' | 'umrah')} options={[{ value: 'umrah', label: 'Umrah' }, { value: 'hajj', label: 'Hajj' }]} />
              <TextField label="Plan title" value={newTitle} onChangeText={setNewTitle} placeholder="Our Umrah journey" maxLength={120} />
              <Button label="Create shared plan" icon="add-circle-outline" loading={createPlan.isPending} disabled={!newTitle.trim()} onPress={() => createPlan.mutate(undefined as never)} />
            </Stack>
          </DeenCard>
        </DeenSection>
      ) : null}

      {plans.length > 0 ? (
        <>
          <Row gap={space.xs} wrap>
            {plans.map((p) => <Chip key={p.id} label={`${p.kind === 'hajj' ? 'Hajj' : 'Umrah'} · ${p.title}`} selected={current?.id === p.id} onPress={() => setSelectedId(p.id)} />)}
          </Row>
          {draft ? (
            <>
              <Row gap={space.xs} wrap>
                {(['overview', 'checklist', 'packing', 'itinerary', 'contacts', 'expenses', 'duas', 'resources'] as Tab[]).map((t) => (
                  <Chip key={t} label={t === 'checklist' ? 'Checklist' : t === 'itinerary' ? 'Itinerary' : t === 'contacts' ? 'Contacts' : t === 'expenses' ? 'Expenses' : t === 'duas' ? 'Duas & bookmarks' : t === 'overview' ? 'Overview' : t === 'packing' ? 'Packing' : 'Official links'} selected={tab === t} onPress={() => setTab(t)} />
                ))}
              </Row>
              {tab === 'overview' ? (
                <DeenCard>
                  <Stack gap={space.sm}>
                    <TextField label="Plan title" value={draft.title} onChangeText={(v) => setDraft({ ...draft, title: v })} />
                    <Select label="Status" value={draft.status} onChange={(v) => setDraft({ ...draft, status: v as PilgrimagePlanDto['status'] })} options={[{ value: 'planning', label: 'Planning' }, { value: 'ready', label: 'Ready' }, { value: 'completed', label: 'Completed' }, { value: 'archived', label: 'Archived' }]} />
                    <TextField label="Travel notes (private to your plan)" value={draft.notes ?? ''} onChangeText={(v) => setDraft({ ...draft, notes: v })} placeholder="Flight ideas, reminders for official documents, questions for our teacher…" multiline maxLength={2000} />
                    <Text variant="caption" muted>Plan saved by {draft.createdBy === 'you' ? 'you' : 'your household'}. All entries are shared with your spouse.</Text>
                  </Stack>
                </DeenCard>
              ) : null}
              {tab === 'checklist' ? (
                <DeenSection title="Shared preparation checklist" subtitle="Tick items as you go. Nothing is scored.">
                  {draft.checklist.map((item) => (
                    <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} onPress={() => setDraft({ ...draft, checklist: draft.checklist.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)) })}
                      style={[styles.row, { borderColor: c.border, backgroundColor: c.card }]}>
                      <View style={[styles.check, { borderColor: item.done ? c.emerald : c.border, backgroundColor: item.done ? c.emerald : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={13} color="#FFFDF7" /> : null}</View>
                      <Text style={[textStyle, { flex: 1 }]} color={item.done ? c.muted : c.text}>{item.label}</Text>
                      <Chip label={item.owner === 'mine' ? 'Mine' : item.owner === 'partner' ? 'Spouse' : 'Shared'} selected={item.owner === 'shared'} onPress={() => setDraft({ ...draft, checklist: draft.checklist.map((x) => (x.id === item.id ? { ...x, owner: x.owner === 'shared' ? 'mine' : x.owner === 'mine' ? 'partner' : 'shared' } : x)) })} />
                    </Pressable>
                  ))}
                </DeenSection>
              ) : null}
              {tab === 'packing' ? (
                <DeenSection title="Packing list">
                  {(draft.packing ?? []).map((item) => (
                    <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} onPress={() => setDraft({ ...draft, packing: (draft.packing ?? []).map((x) => (x.id === item.id ? { ...x, done: !x.done } : x)) })}
                      style={[styles.row, { borderColor: c.border, backgroundColor: c.card }]}>
                      <View style={[styles.check, { borderColor: item.done ? c.emerald : c.border, backgroundColor: item.done ? c.emerald : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={13} color="#FFFDF7" /> : null}</View>
                      <Text style={[textStyle, { flex: 1 }]} color={item.done ? c.muted : c.text}>{item.label}</Text>
                    </Pressable>
                  ))}
                </DeenSection>
              ) : null}
              {tab === 'itinerary' ? (
                <DeenSection title="Travel itinerary notes">
                  {(draft.itinerary ?? []).map((item) => (
                    <DeenCard key={item.id}>
                      <Row gap={space.sm} align="flex-start">
                        <Stack gap={2} style={{ flex: 1 }}>
                          <Text variant="caption" color={c.gold}>{item.day || 'No date set'}</Text>
                          <Text weight="semibold" style={textStyle}>{item.title}</Text>
                          {item.note ? <Text variant="small" muted>{item.note}</Text> : null}
                        </Stack>
                        <Button size="sm" variant="outline" label="Remove" onPress={() => setDraft({ ...draft, itinerary: (draft.itinerary ?? []).filter((x) => x.id !== item.id) })} />
                      </Row>
                    </DeenCard>
                  ))}
                </DeenSection>
              ) : null}
              {tab === 'contacts' ? (
                <DeenSection title="Important contacts" subtitle="Stored in your shared plan. Avoid sensitive document numbers.">
                  {(draft.contacts ?? []).map((x) => (
                    <DeenCard key={x.id}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold" style={textStyle}>{x.label}</Text><Text variant="small" muted>{x.detail}</Text></Stack>
                        <Button size="sm" variant="outline" label="Remove" onPress={() => setDraft({ ...draft, contacts: (draft.contacts ?? []).filter((k) => k.id !== x.id) })} />
                      </Row>
                    </DeenCard>
                  ))}
                </DeenSection>
              ) : null}
              {tab === 'expenses' ? (
                <DeenSection title="Expense estimates" subtitle={`Estimated total: ${(totalExpenses / 100).toFixed(2)} (mixed currencies are not converted). Manual entries only.`}>
                  {(draft.expenses ?? []).map((x) => (
                    <DeenCard key={x.id}>
                      <Row style={{ justifyContent: 'space-between' }}>
                        <Stack gap={2} style={{ flex: 1 }}><Text weight="semibold" style={textStyle}>{x.label}</Text><Text variant="small" muted>{(x.amountMinor / 100).toFixed(2)} {x.currency}{x.note ? ` · ${x.note}` : ''}</Text></Stack>
                        <Button size="sm" variant="outline" label="Remove" onPress={() => setDraft({ ...draft, expenses: (draft.expenses ?? []).filter((k) => k.id !== x.id) })} />
                      </Row>
                    </DeenCard>
                  ))}
                  <Button size="sm" variant="secondary" icon="wallet-outline" label="Open shared savings goals" onPress={() => router.push('/deen/savings')} />
                </DeenSection>
              ) : null}
              {tab === 'duas' ? (
                <DeenSection title="Saved duas & bookmarks" subtitle="Journey-related supplications from the sourced library. Scholarly review pending.">
                  {o.duas.map((d) => (
                    <DeenCard key={d.id} onPress={() => router.push('/deen/duas')} label="Open dua library">
                      <Stack gap={4}><Text weight="semibold" style={textStyle}>{d.title}</Text><Text variant="small" muted>{d.summary ?? d.sourceReference}</Text></Stack>
                    </DeenCard>
                  ))}
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" icon="heart-outline" label="Dua library" onPress={() => router.push('/deen/duas')} />
                    <Button size="sm" variant="secondary" icon="bookmark-outline" label="Saved content" onPress={() => router.push('/deen/duas')} />
                    <Button size="sm" variant="secondary" icon="book-outline" label="Quran reader" onPress={() => router.push('/deen/quran')} />
                  </Row>
                </DeenSection>
              ) : null}
              {tab === 'resources' ? (
                <DeenSection title="Official resources" subtitle="Verify all current requirements directly with official authorities.">
                  {o.resources.map((r) => (
                    <DeenCard key={r.url}>
                      <Stack gap={space.xs}>
                        <Text weight="semibold" style={textStyle}>{r.name}</Text>
                        <Text variant="small" muted>{r.note}</Text>
                        <Button size="sm" variant="secondary" icon="open-outline" label="Open official site" onPress={() => void Linking.openURL(r.url).catch(() => toast({ message: 'Could not open that link.', tone: 'error' }))} />
                      </Stack>
                    </DeenCard>
                  ))}
                  <DeenNotice tone="gold">Reviewed ritual guides: {o.guides.length} published. Draft guides remain unpublished until qualified review. Official requirements, costs and dates change; nothing here is official guidance.</DeenNotice>
                </DeenSection>
              ) : null}

              {['checklist', 'packing', 'itinerary', 'contacts', 'expenses'].includes(tab) ? (
                <DeenCard>
                  <Stack gap={space.sm}>
                    <Text variant="cardTitle">Add to {tab}</Text>
                    <TextField label={tab === 'contacts' ? 'Name / service' : tab === 'expenses' ? 'Item' : tab === 'itinerary' ? 'Title' : 'Item'} value={label} onChangeText={setLabel} maxLength={160} />
                    {tab === 'itinerary' ? <TextField label="Date (optional YYYY-MM-DD)" value={day} onChangeText={setDay} placeholder="2027-05-02" /> : null}
                    {tab === 'itinerary' || tab === 'contacts' || tab === 'expenses' ? <TextField label={tab === 'contacts' ? 'Phone, email or note' : tab === 'expenses' ? 'Note (optional)' : 'Note (optional)'} value={detail} onChangeText={setDetail} multiline maxLength={400} /> : null}
                    {tab === 'expenses' ? (
                      <Row gap={space.sm}>
                        <View style={{ flex: 2 }}><TextField label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" /></View>
                        <View style={{ flex: 1 }}><TextField label="Currency" value={currency} onChangeText={setCurrency} maxLength={3} autoCapitalize="characters" /></View>
                      </Row>
                    ) : null}
                    <Button size="sm" variant="secondary" label="Add item" icon="add-circle-outline" disabled={!label.trim()} onPress={addItem} />
                  </Stack>
                </DeenCard>
              ) : null}

              <Button label="Save travel plan" icon="save-outline" loading={savePlan.isPending} onPress={() => savePlan.mutate(undefined as never)} />
              <DeenNotice>Saved plan data is user-entered and shared with your spouse. Offline access is provided by your device’s normal secure cache; verify downloads against the offline manifest before relying on them.</DeenNotice>
            </>
          ) : null}
        </>
      ) : null}
    </Stack>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, padding: space.sm, minHeight: 52 },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
