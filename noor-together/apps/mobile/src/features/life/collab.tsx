/** Documents, family organizer, Decision Together, Life Reviews, reminders/activity inbox and the Life Planning Room. */
import { zonedTimeToUtc } from '@noor-together/life';
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Icon, IconButton, Pill, ProgressBar, Row, Screen, Segmented, Select, Stack, Surface, Text, TextField, Toggle, useTheme, useToast, OurLifeArt, type LifeArtCategory } from '@noor-together/ui';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, shortDay, todayIso, useLifeColors } from './shared';

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const DOC_CATEGORIES = ['marriage_certificate', 'travel_document', 'insurance', 'rental_agreement', 'warranty', 'education', 'receipt', 'property', 'other'] as const;

export function LifeDocumentsScreen() {
  const c = useLifeColors('document');
  const toast = useToast();
  const [title, setTitle] = useState(''); const [category, setCategory] = useState<typeof DOC_CATEGORIES[number]>('insurance'); const [description, setDescription] = useState(''); const [expiresOn, setExpiresOn] = useState(''); const [reminder, setReminder] = useState(true); const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const docs = useQuery({ queryKey: ['life', 'documents'], queryFn: () => api.life.documents.list({}) });
  const create = useAction(async () => api.life.documents.create({ title: title.trim(), category, description: description.trim() || null, expiresOn: expiresOn.trim() || null, renewalReminderEnabled: reminder, renewalReminderDays: 30, visibility }), { invalidate: [['life']], onDone: () => { setTitle(''); setDescription(''); setExpiresOn(''); toast({ message: 'Document record saved privately.', tone: 'success' }); } });
  const share = useAction(async ({ id, v }: { id: string; v: 'private' | 'shared' }) => api.life.documents.share(id, v), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.documents.remove(id), { invalidate: [['life']] });
  if (docs.isLoading) return <LifeLoading />;
  if (docs.isError || !docs.data) return <LifeError message={errorText(docs.error)} onRetry={() => void docs.refetch()} />;
  return (
    <Screen title="Important Documents" subtitle="Private by default. Share explicitly. Revoke anytime." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="document" eyebrow="KEEP SAFE" title="Document vault" body="Keep track of important records and renewal dates. Metadata is private until you explicitly share a document with your spouse." art="planning" variant={3} />
        <LifeNotice tone="privacy">{docs.data.notice} Enabled file types: PDF, JPEG, PNG and WebP up to 15 MB through the existing private media pipeline. Files are stored in private R2 storage; this build does not claim end-to-end encryption or application-level identity-document encryption.</LifeNotice>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add a document record</Text>
            <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Home insurance, rental agreement…" />
            <Select label="Category" value={category} onChange={setCategory} options={DOC_CATEGORIES.map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
            <TextField label="Description (optional; searchable)" value={description} onChangeText={setDescription} multiline />
            <TextField label="Expiry / renewal date (optional)" value={expiresOn} onChangeText={setExpiresOn} placeholder="2027-03-01" />
            <Toggle label="Remind me before renewal" hint="Creates a private reminder through the unified reminder engine." value={reminder} onChange={setReminder} />
            <Segmented value={visibility} onChange={setVisibility} label="Document visibility" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
            <Button label="Save document record" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Documents">
          {docs.data.items.length === 0 ? <LifeNotice>No documents recorded yet. Metadata-only notes work for high-risk identity documents too.</LifeNotice> : docs.data.items.map((doc) => (
            <LifeCard key={doc.id}>
              <Stack gap={space.xs}>
                <Row gap={space.sm} align="flex-start">
                  <OurLifeArt category="room" variant={doc.category.length} size={48} rounded={radius.md} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Row wrap gap={4}><PrivacyPill visibility={doc.visibility} mine={doc.mine} /><Pill label={doc.category.replaceAll('_', ' ')} tone="surfaceMuted" />{doc.expiresOn ? <Pill label={`Expires ${shortDay(doc.expiresOn)}`} tone="rewardSoft" icon="time-outline" /> : null}{doc.mediaId ? <Pill label={doc.mime ?? 'Attached file'} tone="successSoft" icon="document-attach-outline" /> : <Pill label="Metadata only" tone="surfaceMuted" />}</Row>
                    <Text weight="semibold">{doc.title}</Text>
                    {doc.description ? <Text variant="small" muted>{doc.description}</Text> : null}
                    {doc.mine ? <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label={doc.visibility === 'shared' ? 'Revoke sharing' : 'Share with spouse'} icon={doc.visibility === 'shared' ? 'lock-closed-outline' : 'people-outline'} onPress={() => share.mutate({ id: doc.id, v: doc.visibility === 'shared' ? 'private' : 'shared' })} /><Button size="sm" variant="tertiary" label="Delete" onPress={() => remove.mutate(doc.id)} /></Row> : <Text variant="caption" muted>Shared by your spouse. Only they can edit or revoke it.</Text>}
                  </Stack>
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeNotice>High-risk identity document uploads (travel documents, marriage certificates, property papers) remain disabled in this build; keep them as private metadata notes until security requirements are satisfied. Reauthentication for sensitive actions is documented as an outstanding Phase 8.1 requirement.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeFamilyScreen() {
  const c = useLifeColors('family');
  const [name, setName] = useState(''); const [relationship, setRelationship] = useState(''); const [contactNote, setContactNote] = useState(''); const [visibility, setVisibility] = useState<'shared' | 'private'>('shared');
  const [occTitle, setOccTitle] = useState(''); const [occDate, setOccDate] = useState(''); const [occType, setOccType] = useState('birthday'); const [occContact, setOccContact] = useState(''); const [occYearly, setOccYearly] = useState(true);
  const [visitTitle, setVisitTitle] = useState(''); const [visitDate, setVisitDate] = useState('');
  const [giftTitle, setGiftTitle] = useState(''); const [giftContact, setGiftContact] = useState('');
  const [planTemplate, setPlanTemplate] = useState(''); const [planTitle, setPlanTitle] = useState(''); const [planVisibility, setPlanVisibility] = useState<'private' | 'shared'>('private');
  const family = useQuery({ queryKey: ['life', 'family'], queryFn: api.life.family.get });
  const addContact = useAction(async () => api.life.family.createContact({ name: name.trim(), relationship: relationship.trim() || null, contactNote: contactNote.trim() || null, visibility }), { invalidate: [['life']], onDone: () => { setName(''); setRelationship(''); setContactNote(''); } });
  const addOccasion = useAction(async () => api.life.family.createOccasion({ contactId: occContact || null, title: occTitle.trim(), occasionType: occType, occasionDate: occDate.trim(), yearly: occYearly, reminderEnabled: occYearly }), { invalidate: [['life']], onDone: () => { setOccTitle(''); setOccDate(''); } });
  const addVisit = useAction(async () => api.life.family.createVisit({ title: visitTitle.trim(), plannedOn: visitDate.trim() || null }), { invalidate: [['life']], onDone: () => { setVisitTitle(''); setVisitDate(''); } });
  const addGift = useAction(async () => api.life.family.createGift({ title: giftTitle.trim(), contactId: giftContact || null, visibility: 'shared' }), { invalidate: [['life']], onDone: () => setGiftTitle('') });
  const addPlan = useAction(async () => api.life.family.createPlan({ templateKey: planTemplate || null, title: planTitle.trim() || templates().find((t) => t.key === planTemplate)?.title || 'Family plan', visibility: planVisibility }), { invalidate: [['life']], onDone: () => { setPlanTitle(''); setPlanTemplate(''); } });
  const updatePlan = useAction(async ({ id, v }: { id: string; v: 'private' | 'shared' }) => api.life.family.updatePlan(id, { visibility: v }), { invalidate: [['life']] });
  const toggleItem = useAction(async ({ id, done }: { id: string; done: boolean }) => api.life.family.updatePlanItem(id, { done }), { invalidate: [['life']] });
  const setGiftStatus = useAction(async ({ id, status }: { id: string; status: string }) => api.life.family.updateGift(id, { status }), { invalidate: [['life']] });
  const templates = () => family.data?.planningTemplates ?? [];
  if (family.isLoading) return <LifeLoading />;
  if (family.isError || !family.data) return <LifeError message={errorText(family.error)} onRetry={() => void family.refetch()} />;
  const d = family.data;
  return (
    <Screen title="Family Organizer" subtitle="People, occasions, visits and thoughtful plans — entered by you." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="family" eyebrow="OUR PEOPLE" title="Family life" body="Keep family contacts and important dates private or shared. Device contacts are never read or uploaded." art="family" variant={0} />
        <LifeNotice tone="privacy">{d.notice}</LifeNotice>
        <LifeSection title="Family contacts">
          {d.contacts.map((person) => <LifeCard key={person.id}><Row gap={space.sm}><OurLifeArt category="family" variant={person.name.length} size={44} rounded={radius.md} /><Stack gap={1} style={{ flex: 1 }}><Row wrap gap={4}><Text weight="semibold">{person.name}</Text><PrivacyPill visibility={person.visibility} /></Row><Text variant="caption" muted>{[person.relationship, person.contactNote].filter(Boolean).join(' · ') || 'Family contact'}</Text></Stack></Row></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Add a contact</Text><TextField label="Name" value={name} onChangeText={setName} /><TextField label="Relationship (optional)" value={relationship} onChangeText={setRelationship} placeholder="Aunt, cousin, neighbour…" /><TextField label="Contact note (optional; never auto-uploaded)" value={contactNote} onChangeText={setContactNote} /><Select label="Visibility" value={visibility} onChange={setVisibility} options={[{ value: 'shared', label: 'Shared with spouse' }, { value: 'private', label: 'Only me' }]} /><Button size="sm" label="Save contact" loading={addContact.isPending} disabled={!name.trim()} onPress={() => addContact.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title="Occasions & reminders">
          {d.occasions.map((o) => <LifeCard key={o.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{o.title}</Text><Text variant="caption" muted>{o.occasionType} · {o.yearly ? `Yearly from ${shortDay(o.occasionDate)}` : shortDay(o.occasionDate)}{o.reminderEnabled ? ' · reminder on' : ''}</Text></Stack><PrivacyPill visibility={o.visibility} /></Row></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Add an occasion</Text><TextField label="Title" value={occTitle} onChangeText={setOccTitle} /><Select label="Contact" value={occContact} onChange={setOccContact} options={[{ value: '', label: 'No linked contact' }, ...d.contacts.map((p) => ({ value: p.id, label: p.name }))]} /><Select label="Type" value={occType} onChange={setOccType} options={['birthday', 'anniversary', 'gathering', 'visit', 'gift', 'other'].map((k) => ({ value: k, label: k }))} /><TextField label="Date (YYYY-MM-DD)" value={occDate} onChangeText={setOccDate} /><Toggle label="Repeats yearly" value={occYearly} onChange={setOccYearly} /><Button size="sm" label="Save occasion" loading={addOccasion.isPending} disabled={!occTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(occDate)} onPress={() => addOccasion.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title="Visits & gift ideas">
          {d.visits.map((v) => <LifeCard key={v.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={1}><Text weight="semibold">{v.title}</Text><Text variant="caption" muted>{v.status}{v.plannedOn ? ` · ${shortDay(v.plannedOn)}` : ''}{v.locationLabel ? ` · ${v.locationLabel}` : ''}</Text></Stack></Row></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Plan a visit</Text><TextField label="Visit title" value={visitTitle} onChangeText={setVisitTitle} /><TextField label="Date (optional YYYY-MM-DD)" value={visitDate} onChangeText={setVisitDate} /><Button size="sm" variant="secondary" label="Save visit" loading={addVisit.isPending} disabled={!visitTitle.trim()} onPress={() => addVisit.mutate(undefined as never)} /></Stack></LifeCard>
          {d.gifts.map((g) => <LifeCard key={g.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{g.title}</Text><Text variant="caption" muted>{g.status}{g.estimatedCostMinor !== null ? ` · ${g.currency ?? 'USD'} ${(g.estimatedCostMinor / 100).toFixed(2)}` : ''}</Text></Stack><Button size="sm" variant="secondary" label={g.status === 'given' ? 'Given' : 'Mark next'} disabled={g.status === 'given'} onPress={() => setGiftStatus.mutate({ id: g.id, status: g.status === 'idea' ? 'bought' : g.status === 'bought' ? 'wrapped' : 'given' })} /></Row></LifeCard>)}
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">Add a gift idea</Text><TextField label="Gift idea" value={giftTitle} onChangeText={setGiftTitle} /><Select label="For" value={giftContact} onChange={setGiftContact} options={[{ value: '', label: 'Unassigned' }, ...d.contacts.map((p) => ({ value: p.id, label: p.name }))]} /><Button size="sm" variant="secondary" label="Save gift idea" loading={addGift.isPending} disabled={!giftTitle.trim()} onPress={() => addGift.mutate(undefined as never)} /></Stack></LifeCard>
        </LifeSection>
        <LifeSection title="Family life planning" subtitle="Private by default. Optional templates; never assumes children or a particular life path.">
          {d.plans.map((plan) => (
            <LifeCard key={plan.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="cardTitle">{plan.title}</Text><Text variant="caption" muted>{plan.templateKey?.replaceAll('_', ' ') ?? 'Custom plan'} · {plan.visibility === 'shared' ? 'Shared with spouse' : 'Only you'}</Text></Stack><PrivacyPill visibility={plan.visibility} /></Row>
                <ProgressBar value={plan.items.length ? plan.items.filter((i) => i.done).length / plan.items.length : 0} label={`${plan.title} progress`} color={c.pal.primary} />
                {plan.items.map((item) => (
                  <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.done }} accessibilityLabel={item.title} onPress={() => toggleItem.mutate({ id: item.id, done: !item.done })} style={styles.rowCheck}>
                    <View style={[styles.check, { borderColor: item.done ? c.pal.primary : c.line, backgroundColor: item.done ? c.pal.primary : 'transparent' }]}>{item.done ? <Icon name="checkmark" size={12} color="#FFFFFF" /> : null}</View>
                    <Text variant="small" style={{ flex: 1, textDecorationLine: item.done ? 'line-through' : 'none' }} color={item.done ? c.muted : undefined}>{item.title}</Text>
                  </Pressable>
                ))}
                <Button size="sm" variant="secondary" label={plan.visibility === 'shared' ? 'Make private' : 'Share with spouse'} onPress={() => updatePlan.mutate({ id: plan.id, v: plan.visibility === 'shared' ? 'private' : 'shared' })} />
              </Stack>
            </LifeCard>
          ))}
          <LifeCard>
            <Stack gap={space.xs}>
              <Text variant="cardTitle">Start a planning checklist</Text>
              <Select label="Template" value={planTemplate} onChange={setPlanTemplate} options={[{ value: '', label: 'Custom checklist' }, ...d.planningTemplates.map((t) => ({ value: t.key, label: t.title }))]} />
              <TextField label="Plan title" value={planTitle} onChangeText={setPlanTitle} placeholder={templates().find((t) => t.key === planTemplate)?.title ?? 'Our plan'} />
              <Segmented value={planVisibility} onChange={setPlanVisibility} label="Plan visibility" options={[{ value: 'private', label: 'Private', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share', icon: 'people-outline' }]} />
              <Button label="Create plan" loading={addPlan.isPending} onPress={() => addPlan.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeDecisionsScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('decision');
  const { colors } = useTheme();
  const [title, setTitle] = useState(''); const [description, setDescription] = useState(''); const [votingMode, setVotingMode] = useState<'open' | 'private_until_both'>('private_until_both'); const [optionsText, setOptionsText] = useState(''); const [criteriaText, setCriteriaText] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [choice, setChoice] = useState(''); const [note, setNote] = useState(''); const [scores, setScores] = useState<Record<string, string>>({});
  const [comment, setComment] = useState(''); const [finalOption, setFinalOption] = useState('');
  const decisions = useQuery({ queryKey: ['life', 'decisions'], queryFn: () => api.life.decisions.list({}) });
  const create = useAction(async () => api.life.decisions.create({ title: title.trim(), description: description.trim() || null, votingMode, options: optionsText.split('\n').map((x) => x.trim()).filter(Boolean).map((t) => ({ title: t })), criteria: criteriaText.split('\n').map((x) => x.trim()).filter(Boolean).map((line) => { const [name, weight] = line.split(':').map((s) => s.trim()); return { name: name || line, weight: Math.max(1, Math.min(10, Number(weight) || 1)) }; }) }), { invalidate: [['life']], onDone: (d) => { setTitle(''); setDescription(''); setOptionsText(''); setCriteriaText(''); setSelectedId(d.id); toast({ message: 'Decision shared. The app will never decide for you.', tone: 'success' }); } });
  const respond = useAction(async (id: string) => api.life.decisions.respond(id, { optionId: choice || null, scores: Object.fromEntries(Object.entries(scores).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Math.max(0, Math.min(10, Number(v) || 0))])), preferenceNote: note.trim() || null }), { invalidate: [['life']], onDone: () => { setNote(''); toast({ message: 'Your preference is saved. Mutual reveal happens once you both respond.', tone: 'success' }); } });
  const finalize = useAction(async (id: string) => api.life.decisions.finalize(id, finalOption, null), { invalidate: [['life']], onDone: () => toast({ message: 'Final decision recorded.', tone: 'success' }) });
  const addComment = useAction(async (id: string) => { await api.life.decisions.comment(id, comment.trim()); setComment(''); }, { invalidate: [['life']] });
  if (decisions.isLoading) return <LifeLoading />;
  if (decisions.isError || !decisions.data) return <LifeError message={errorText(decisions.error)} onRetry={() => void decisions.refetch()} />;
  const active = decisions.data.items.find((d) => d.id === selectedId) ?? decisions.data.items[0] ?? null;
  const my = active?.responses.find((r) => r.userId === me?.user.id);
  return (
    <Screen title="Decision Together" subtitle="Compare options calmly and reveal preferences when you are both ready." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="decision" eyebrow="CHOOSE WELL" title="Decisions together" body="Homes, trips, purchases, budgets. Weight what matters, share privately if you prefer, discuss and record your choice — together." art="planning" variant={4} />
        <LifeNotice>Disagreement is not a relationship failure. Private voting stays hidden from your spouse until both of you respond, and the app never chooses for you.</LifeNotice>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Start a decision</Text>
            <TextField label="Question" value={title} onChangeText={setTitle} placeholder="Which home should we rent?" />
            <TextField label="Context (optional)" value={description} onChangeText={setDescription} multiline />
            <TextField label="Options (one per line)" value={optionsText} onChangeText={setOptionsText} multiline placeholder={'Flat A\nFlat B'} />
            <TextField label="Criteria (one per line, optional name:weight 1-10)" value={criteriaText} onChangeText={setCriteriaText} multiline placeholder={'Cost:3\nLight:2'} />
            <Segmented value={votingMode} onChange={setVotingMode} label="Voting style" options={[{ value: 'private_until_both', label: 'Private until both', icon: 'lock-closed-outline' }, { value: 'open', label: 'Open discussion', icon: 'chatbubbles-outline' }]} />
            <Button label="Create decision" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {decisions.data.items.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>{decisions.data.items.map((d) => <Chip key={d.id} label={d.title} selected={active?.id === d.id} onPress={() => { setSelectedId(d.id); setChoice(''); setFinalOption(''); }} />)}</ScrollView> : null}
        {active ? (
          <>
            <LifeCard tone={c.soft}>
              <Stack gap={space.xs}>
                <Row wrap gap={4}><Pill label={active.status} tone={active.status === 'decided' ? 'successSoft' : active.status === 'revealed' ? 'primarySoft' : 'rewardSoft'} /><Pill label={active.votingMode === 'private_until_both' ? 'Private until both respond' : 'Open'} tone="surfaceMuted" /><Pill label={active.bothResponded ? 'Both responded' : active.partnerResponded ? 'Spouse responded' : 'Waiting for responses'} tone="surfaceMuted" /></Row>
                <Text variant="headline">{active.title}</Text>
                {active.description ? <Text variant="small" muted>{active.description}</Text> : null}
              </Stack>
            </LifeCard>
            <LifeSection title="Options">
              {active.options.map((opt, i) => (
                <LifeCard key={opt.id} style={{ borderColor: active.finalOptionId === opt.id ? c.pal.primary : undefined }}>
                  <Stack gap={4}>
                    <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{opt.title}</Text>{opt.description ? <Text variant="small" muted>{opt.description}</Text> : null}{opt.estimatedCostMinor !== null ? <Text variant="caption" muted>Estimated {opt.currency ?? 'USD'} {(opt.estimatedCostMinor / 100).toFixed(2)}</Text> : null}</Stack>{active.finalOptionId === opt.id ? <Pill label="Final choice" tone="successSoft" icon="checkmark-circle-outline" /> : null}</Row>
                    {opt.advantages ? <Text variant="small" muted>+ {opt.advantages}</Text> : null}
                    {opt.disadvantages ? <Text variant="small" muted>− {opt.disadvantages}</Text> : null}
                    {active.weightedScores && active.weightedScores[opt.id] !== undefined ? <Row gap={space.xs} align="center"><ProgressBar value={Math.min(1, active.weightedScores[opt.id]! / Math.max(1, ...Object.values(active.weightedScores)))} label={`Weighted score for ${opt.title}`} color={c.pal.primary} /><Text variant="caption" muted>{active.weightedScores[opt.id]}</Text></Row> : null}
                    {active.status !== 'decided' && active.status !== 'archived' ? <Radio selected={choice === opt.id} label={`My preference: ${opt.title}`} onPress={() => setChoice(opt.id)} /> : null}
                  </Stack>
                </LifeCard>
              ))}
            </LifeSection>
            {active.status !== 'decided' && active.status !== 'archived' ? (
              <LifeSection title="Your response" subtitle={active.bothResponded ? 'Both responses are revealed.' : active.votingMode === 'private_until_both' ? 'Your spouse cannot see your choice until both respond.' : 'Responses are visible as you discuss.'}>
                <LifeCard>
                  <Stack gap={space.sm}>
                    {active.criteria.map((crit) => <TextField key={crit.id} label={`${crit.name} (0–10, weight ${crit.weight})`} value={scores[crit.id] ?? ''} onChangeText={(v) => setScores({ ...scores, [crit.id]: v })} keyboardType="decimal-pad" />)}
                    <TextField label="Preference note (optional)" value={note} onChangeText={setNote} placeholder="What matters most to you?" multiline />
                    <Button label="Save my response" loading={respond.isPending} onPress={() => respond.mutate(active.id)} />
                  </Stack>
                </LifeCard>
              </LifeSection>
            ) : null}
            {active.bothResponded || active.responses.length > 0 ? (
              <LifeSection title="Responses" subtitle={active.status === 'revealed' || active.status === 'decided' ? 'Mutually revealed' : active.votingMode === 'open' ? 'Open responses' : 'Your response only so far'}>
                {active.responses.map((r) => <LifeCard key={r.userId}><Stack gap={2}><Text weight="semibold">{r.userId === me?.user.id ? 'You' : 'Spouse'} chose {active.options.find((o) => o.id === r.optionId)?.title ?? 'no option yet'}</Text>{r.preferenceNote ? <Text variant="small" muted>“{r.preferenceNote}”</Text> : null}{active.criteria.map((crit) => r.scores[crit.id] !== undefined ? <Text key={crit.id} variant="caption" muted>{crit.name}: {r.scores[crit.id]}/10</Text> : null)}</Stack></LifeCard>)}
                {my ? <Text variant="caption" muted>Your saved response is included above.</Text> : null}
              </LifeSection>
            ) : active.votingMode === 'private_until_both' && active.partnerResponded ? <LifeNotice>Your spouse has responded. Your own response will reveal both preferences.</LifeNotice> : null}
            {active.status !== 'decided' && active.status !== 'archived' ? (
              <LifeSection title="Discussion & final choice">
                <LifeCard>
                  <Stack gap={space.sm}>
                    {active.comments.map((cm) => <Text key={cm.id} variant="small" muted>{cm.authorId === me?.user.id ? 'You' : 'Spouse'}: {cm.body}</Text>)}
                    <Row gap={space.xs}><View style={{ flex: 1 }}><TextField label="Add a thought" value={comment} onChangeText={setComment} /></View><Button size="md" variant="secondary" label="Send" disabled={!comment.trim()} onPress={() => addComment.mutate(active.id)} /></Row>
                    {(active.status === 'revealed' || active.votingMode === 'open') ? <><Select label="Final choice (when ready)" value={finalOption} onChange={setFinalOption} options={active.options.map((o) => ({ value: o.id, label: o.title }))} /><Button label="Record final decision" loading={finalize.isPending} disabled={!finalOption} onPress={() => finalize.mutate(active.id)} /></> : <Text variant="caption" muted>Final decision can be recorded after mutual reveal.</Text>}
                  </Stack>
                </LifeCard>
              </LifeSection>
            ) : null}
            {active.finalNotes ? <LifeNotice>Final notes: {active.finalNotes}</LifeNotice> : null}
          </>
        ) : <LifeNotice>No decisions yet. Start one whenever a choice needs both voices.</LifeNotice>}
      </Stack>
    </Screen>
  );
}

function Radio({ selected, onPress, label }: { selected: boolean; onPress: () => void; label: string }) {
  const c = useLifeColors('decision');
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label} onPress={onPress} style={styles.rowCheck}>
      <View style={[styles.radio, { borderColor: selected ? c.pal.primary : c.line }]}>{selected ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: c.pal.primary }} /> : null}</View>
      <Text variant="small" weight={selected ? 'bold' : 'regular'}>{selected ? 'Selected' : 'Choose'}</Text>
    </Pressable>
  );
}

interface ReviewSummary {
  events?: Array<{ id: string; title: string | null; startAt: number; category: string | null }>;
  responsibilities?: Array<{ title: string; category: string; nextDueDate: string | null }>;
  meals?: Array<{ day: string; meal: string; title: string; servings: number }>;
  shopping?: { listName: string; items: Array<{ name: string; quantity: number | null; unit: string | null }> };
  sharedExpenses?: { budgets: Array<{ name: string; currency: string; period_start: string; period_end: string }>; upcomingSharedBills: Array<{ title: string; amountMinor: number; currency: string; nextDueDate: string }> };
  goals?: Array<{ id: string; title: string; horizon: string; progress: number }>;
  dates?: Array<{ id: string; title: string; status: string; plannedFor: string | null }>;
  memories?: Array<{ id: string; title: string; happenedOn: string }>;
  privacy?: string;
}

export function LifeReviewScreen() {
  const toast = useToast();
  const c = useLifeColors('review');
  const [kind, setKind] = useState<'weekly' | 'monthly'>('weekly');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sectionKey, setSectionKey] = useState('priorities'); const [itemTitle, setItemTitle] = useState(''); const [itemBody, setItemBody] = useState(''); const [includeShared, setIncludeShared] = useState(true);
  const [notes, setNotes] = useState('');
  const reviews = useQuery({ queryKey: ['life', 'reviews'], queryFn: () => api.life.reviews.list({ limit: 30 }) });
  const create = useAction(async () => api.life.reviews.create({ kind }), { invalidate: [['life']], onDone: (s) => { setSelectedId(s.id); toast({ message: 'Planning session started. Skip any section you do not need.', tone: 'success' }); } });
  const addItem = useAction(async (id: string) => { await api.life.reviews.addItem(id, { sectionKey, title: itemTitle.trim(), body: itemBody.trim() || null, includedShared: includeShared }); setItemTitle(''); setItemBody(''); }, { invalidate: [['life']] });
  const updateItem = useAction(async ({ id, itemId, patch }: { id: string; itemId: string; patch: Record<string, unknown> }) => api.life.reviews.updateItem(id, itemId, patch), { invalidate: [['life']] });
  const refresh = useAction(async (id: string) => api.life.reviews.refresh(id), { invalidate: [['life']] });
  const complete = useAction(async (id: string) => api.life.reviews.complete(id, notes.trim() || null), { invalidate: [['life']], onDone: () => { setNotes(''); toast({ message: 'Review completed with only authorized shared information.', tone: 'success' }); } });
  if (reviews.isLoading) return <LifeLoading />;
  if (reviews.isError || !reviews.data) return <LifeError message={errorText(reviews.error)} onRetry={() => void reviews.refetch()} />;
  const active = reviews.data.items.find((r) => r.id === selectedId) ?? reviews.data.items[0] ?? null;
  const summary = (active?.summary ?? {}) as ReviewSummary;
  const sections = ['events', 'responsibilities', 'meals', 'shopping', 'expenses', 'goals', 'time', 'priorities'];
  return (
    <Screen title="Life Review" subtitle="A gentle weekly or monthly planning session — skip any part." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="review" eyebrow="WEEKLY RHYTHM" title="Weekly Life Review" body="Eight optional sections: events, household, meals, shopping, shared expenses, goals, time together and next week's priorities." art="weekly_review" variant={0}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label={`Start ${kind} review`} icon="calendar-clear-outline" loading={create.isPending} onPress={() => create.mutate(undefined as never)} />
            <Button size="sm" variant="secondary" label="Together Time" icon="heart-outline" onPress={() => router.push('/connect/together')} />
          </Row>
        </LifeHero>
        <Segmented value={kind} onChange={setKind} label="Review type" options={[{ value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
        <LifeNotice tone="privacy">Summaries include only authorized shared records. Personal calendar events, private finances and private documents are excluded automatically. You decide what to keep shared.</LifeNotice>
        {active ? (
          <>
            <LifeCard tone={c.soft}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="cardTitle">{active.kind === 'weekly' ? 'Weekly' : 'Monthly'} review · {shortDay(active.periodStart)} – {shortDay(active.periodEnd)}</Text><Text variant="caption" muted>{active.status.replaceAll('_', ' ')} · {active.items.length} notes</Text></Stack><Button size="sm" variant="secondary" label="Refresh summary" loading={refresh.isPending} onPress={() => refresh.mutate(active.id)} /></Row>
                <Row wrap gap={space.xs}>{reviews.data.items.map((r) => <Chip key={r.id} label={`${r.kind === 'weekly' ? 'W' : 'M'} ${shortDay(r.periodStart)}`} selected={active.id === r.id} onPress={() => setSelectedId(r.id)} />)}</Row>
              </Stack>
            </LifeCard>
            <LifeSection title="Authorized shared summary">
              <LifeCard>
                <Stack gap={space.xs}>
                  <Text variant="label" muted>UPCOMING SHARED EVENTS</Text>
                  {summary.events?.length ? summary.events.map((e) => <Text key={e.id} variant="small" muted>• {shortDay(new Date(e.startAt).toISOString().slice(0, 10))} · {e.title}</Text>) : <Text variant="small" muted>No shared events in this period.</Text>}
                  <Text variant="label" muted>HOUSEHOLD RESPONSIBILITIES</Text>
                  {summary.responsibilities?.length ? summary.responsibilities.slice(0, 6).map((r, i) => <Text key={i} variant="small" muted>• {r.title}{r.nextDueDate ? ` · ${shortDay(r.nextDueDate)}` : ''}</Text>) : <Text variant="small" muted>None listed.</Text>}
                  <Text variant="label" muted>PLANNED MEALS</Text>
                  {summary.meals?.length ? summary.meals.slice(0, 8).map((m, i) => <Text key={i} variant="small" muted>• {shortDay(m.day)} {m.meal}: {m.title} ({m.servings} servings)</Text>) : <Text variant="small" muted>No shared meals planned in this period.</Text>}
                  <Text variant="label" muted>SHOPPING NEEDS</Text>
                  {summary.shopping?.items?.length ? summary.shopping.items.slice(0, 8).map((s, i) => <Text key={i} variant="small" muted>• {s.name}{s.quantity ? ` · ${s.quantity}${s.unit ? ` ${s.unit}` : ''}` : ''}</Text>) : <Text variant="small" muted>Shared list is clear.</Text>}
                  <Text variant="label" muted>SHARED EXPENSES</Text>
                  {summary.sharedExpenses?.upcomingSharedBills?.length ? summary.sharedExpenses.upcomingSharedBills.map((b, i) => <Text key={i} variant="small" muted>• {b.title} · {b.currency} {(b.amountMinor / 100).toFixed(2)} due {shortDay(b.nextDueDate)}</Text>) : <Text variant="small" muted>No shared upcoming bills.</Text>}
                  <Text variant="label" muted>SHARED GOALS</Text>
                  {summary.goals?.length ? summary.goals.map((g) => <Text key={g.id} variant="small" muted>• {g.title} · {g.progress}%</Text>) : <Text variant="small" muted>No shared goals yet.</Text>}
                  <Text variant="label" muted>DATE PLANS</Text>
                  {summary.dates?.length ? summary.dates.map((d) => <Text key={d.id} variant="small" muted>• {d.title} · {d.status}{d.plannedFor ? ` · ${shortDay(d.plannedFor.slice(0, 10))}` : ''}</Text>) : <Text variant="small" muted>No date plans yet.</Text>}
                  {active.kind === 'monthly' ? (<><Text variant="label" muted>SELECTED SHARED MEMORIES</Text>{summary.memories?.length ? summary.memories.map((m) => <Text key={m.id} variant="small" muted>• {shortDay(m.happenedOn)} · {m.title}</Text>) : <Text variant="small" muted>No shared memories in this month.</Text>}</>) : null}
                  <Text variant="caption" muted>{summary.privacy}</Text>
                </Stack>
              </LifeCard>
            </LifeSection>
            <LifeSection title="Notes & decisions" subtitle="Add notes per optional section. Uncheck “include in shared summary” for anything you want to keep out of the summary.">
              {active.items.map((item) => (
                <LifeCard key={item.id}>
                  <Stack gap={space.xs}>
                    <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="label" muted>{item.sectionKey.toUpperCase()}</Text><Text weight="semibold" style={{ textDecorationLine: item.done ? 'line-through' : 'none' }}>{item.title}</Text>{item.body ? <Text variant="small" muted>{item.body}</Text> : null}</Stack><PrivacyPill visibility={item.includedShared ? 'shared' : 'private'} mine /></Row>
                    <Row gap={space.xs}>
                      <Button size="sm" variant="secondary" label={item.done ? 'Reopen' : 'Mark done'} onPress={() => updateItem.mutate({ id: active.id, itemId: item.id, patch: { done: !item.done } })} />
                      <Button size="sm" variant="tertiary" label={item.includedShared ? 'Keep private' : 'Include shared'} onPress={() => updateItem.mutate({ id: active.id, itemId: item.id, patch: { includedShared: !item.includedShared } })} />
                    </Row>
                  </Stack>
                </LifeCard>
              ))}
              <LifeCard>
                <Stack gap={space.xs}>
                  <Select label="Section" value={sectionKey} onChange={setSectionKey} options={sections.map((s) => ({ value: s, label: s }))} />
                  <TextField label="Note or decision" value={itemTitle} onChangeText={setItemTitle} placeholder="Plan a quiet Friday evening" />
                  <TextField label="Details (optional)" value={itemBody} onChangeText={setItemBody} multiline />
                  <Toggle label="Include in shared summary" value={includeShared} onChange={setIncludeShared} />
                  <Button size="sm" label="Add note" loading={addItem.isPending} disabled={!itemTitle.trim()} onPress={() => addItem.mutate(active.id)} />
                </Stack>
              </LifeCard>
            </LifeSection>
            {active.status !== 'completed' ? (
              <LifeCard>
                <Stack gap={space.sm}>
                  <TextField label="Closing reflection (optional)" value={notes} onChangeText={setNotes} multiline />
                  <Button label="Complete review" icon="checkmark-done-outline" loading={complete.isPending} onPress={() => complete.mutate(active.id)} />
                </Stack>
              </LifeCard>
            ) : <LifeNotice tone="gentle">This review is completed. No productivity or relationship score was generated.</LifeNotice>}
          </>
        ) : <LifeNotice>No reviews yet. Start a weekly or monthly review whenever it feels useful.</LifeNotice>}
      </Stack>
    </Screen>
  );
}

export function LifeRemindersScreen() {
  const toast = useToast();
  const c = useLifeColors('task');
  const [title, setTitle] = useState(''); const [category, setCategory] = useState('review'); const [date, setDate] = useState(todayIso()); const [time, setTime] = useState('09:00'); const [repeat, setRepeat] = useState('none');
  const reminders = useQuery({ queryKey: ['life', 'reminders'], queryFn: () => api.life.reminders.list({ limit: 60 }) });
  const prefs = useQuery({ queryKey: ['life', 'reminder-preferences'], queryFn: api.life.reminders.preferences });
  const activity = useQuery({ queryKey: ['life', 'activity'], queryFn: () => api.life.activity.list({ limit: 40 }) });
  const create = useAction(async () => {
    const [y, m, d] = date.split('-').map(Number) as [number, number, number];
    const [h, mi] = time.split(':').map(Number) as [number, number];
    const dueAt = zonedTimeToUtc(y, m, d, h || 0, mi || 0, localZone);
    return api.life.reminders.create({ title: title.trim(), category, dueAt, timeZone: localZone, kind: repeat === 'none' ? 'one_time' : 'recurring', recurrence: repeat === 'none' ? null : { frequency: repeat, interval: 1 } });
  }, { invalidate: [['life']], onDone: () => { setTitle(''); toast({ message: 'Reminder saved in your time zone.', tone: 'success' }); } });
  const action = useAction(async ({ id, act }: { id: string; act: 'snooze' | 'dismiss' | 'complete' | 'pause' | 'resume' }) => api.life.reminders.action(id, act, act === 'snooze' ? 30 : undefined), { invalidate: [['life']] });
  const remove = useAction(async (id: string) => api.life.reminders.remove(id), { invalidate: [['life']] });
  const setPref = useAction(async ({ cat, enabled }: { cat: string; enabled: boolean }) => api.life.reminders.setPreference({ category: cat, enabled }), { invalidate: [['life']] });
  const respondActivity = useAction(async ({ id, act }: { id: string; act: 'accepted' | 'declined' | 'archived' | 'read' }) => api.life.activity.respond(id, act), { invalidate: [['life']] });
  if (reminders.isLoading) return <LifeLoading />;
  if (reminders.isError || !reminders.data) return <LifeError message={errorText(reminders.error)} onRetry={() => void reminders.refetch()} />;
  return (
    <Screen title="Reminders & Inbox" subtitle="Gentle nudges, quiet hours and shared invitations in one place." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="task" eyebrow="GENTLE NUDGES" title="Reminders" body="One unified reminder engine for your own events, tasks, bills, maintenance, documents and reviews. Lock-screen previews stay neutral." art="weekly_review" variant={2} />
        <LifeNotice tone="privacy">Reminders are personal to you. Quiet hours defer delivery instead of dropping it, and the hourly dispatcher prevents duplicate sends.</LifeNotice>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">New reminder</Text>
            <TextField label="What should we remember?" value={title} onChangeText={setTitle} placeholder="Review the week, check a bill…" />
            <Select label="Category" value={category} onChange={setCategory} options={['calendar', 'task', 'household', 'shopping', 'meal', 'bill', 'savings', 'maintenance', 'document', 'travel', 'date', 'family', 'review'].map((k) => ({ value: k, label: k }))} />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate} /></View><View style={{ flex: 1 }}><TextField label="Time (HH:MM)" value={time} onChangeText={setTime} /></View></Row>
            <Select label="Repeat" value={repeat} onChange={setRepeat} options={[{ value: 'none', label: 'One time' }, { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' }]} />
            <Button label="Save reminder" icon="notifications-outline" loading={create.isPending} disabled={!title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date)} onPress={() => create.mutate(undefined as never)} />
            <Text variant="caption" muted>Time zone: {localZone}. Change quiet hours and personal preferences in notifications settings or below.</Text>
          </Stack>
        </LifeCard>
        <LifeSection title="Your reminders">
          {reminders.data.items.length === 0 ? <LifeNotice>No reminders yet.</LifeNotice> : reminders.data.items.map((r) => (
            <LifeCard key={r.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold" style={{ textDecorationLine: r.status === 'completed' || r.status === 'dismissed' ? 'line-through' : 'none' }}>{r.title}</Text>
                    <Text variant="caption" muted>{r.category.replace('_', ' ')} · {formatDate(r.snoozedUntil ?? r.nextTriggerAt ?? r.dueAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {r.status}{r.kind === 'recurring' ? ' · repeats' : ''}{r.snoozedUntil ? ' · snoozed' : ''}</Text>
                  </Stack>
                  {r.status === 'active' ? <Pill label="Active" tone="primarySoft" /> : <Pill label={r.status} tone="surfaceMuted" />}
                </Row>
                <Row wrap gap={space.xs}>
                  {r.status === 'active' ? <><Button size="sm" variant="secondary" label="Snooze 30m" icon="time-outline" onPress={() => action.mutate({ id: r.id, act: 'snooze' })} /><Button size="sm" variant="secondary" label="Complete" icon="checkmark-outline" onPress={() => action.mutate({ id: r.id, act: 'complete' })} /><Button size="sm" variant="tertiary" label="Dismiss" onPress={() => action.mutate({ id: r.id, act: 'dismiss' })} /></> : null}
                  {r.status === 'paused' ? <Button size="sm" variant="secondary" label="Resume" onPress={() => action.mutate({ id: r.id, act: 'resume' })} /> : r.status === 'active' ? <Button size="sm" variant="tertiary" label="Pause" onPress={() => action.mutate({ id: r.id, act: 'pause' })} /> : null}
                  <Button size="sm" variant="tertiary" label="Delete" onPress={() => remove.mutate(r.id)} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        {prefs.data ? (
          <LifeSection title="Category preferences">
            <LifeCard><Stack gap={space.xs}>{prefs.data.items.map((p) => <Toggle key={p.category} label={p.category.replace('_', ' ')} hint={p.enabled ? 'Enabled' : 'Paused for your account'} value={p.enabled} onChange={(v) => setPref.mutate({ cat: p.category, enabled: v })} />)}</Stack></LifeCard>
            <Text variant="caption" muted>Quiet hours follow your existing notification settings; reminder jobs defer during quiet hours rather than losing the reminder.</Text>
          </LifeSection>
        ) : null}
        <LifeSection title="Shared activity inbox" subtitle="Invitations and collaboration requests only — never ordinary shopping or task noise.">
          {activity.isLoading ? <LifeLoading /> : (activity.data?.items ?? []).length === 0 ? <LifeNotice>Nothing new in your inbox.</LifeNotice> : (activity.data?.items ?? []).map((item) => (
            <LifeCard key={item.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{item.title}</Text><Text variant="caption" muted>{item.kind.replaceAll('_', ' ')} · {formatDate(item.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text></Stack><Pill label={item.status} tone={item.status === 'unread' ? 'rewardSoft' : 'surfaceMuted'} /></Row>
                <Row wrap gap={space.xs}>
                  {item.route ? <Button size="sm" variant="secondary" label="Open" icon="open-outline" onPress={() => router.push(item.route as never)} /> : null}
                  {item.status === 'unread' ? <><Button size="sm" label="Accept" onPress={() => respondActivity.mutate({ id: item.id, act: 'accepted' })} /><Button size="sm" variant="secondary" label="Decline" onPress={() => respondActivity.mutate({ id: item.id, act: 'declined' })} /></> : null}
                  <Button size="sm" variant="tertiary" label="Archive" onPress={() => respondActivity.mutate({ id: item.id, act: 'archived' })} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

const ROOM_ART: Record<string, LifeArtCategory> = { wall_calendar: 'calendar', planning_desk: 'planning', dream_board: 'dream', travel_map: 'travel', noticeboard: 'weekly_review', savings_shelf: 'savings', planning_bookshelf: 'room', travel_trunk: 'travel', toolbox: 'maintenance', armchair: 'weekly_review', round_table: 'family', tea_tray: 'date', floor_lamp: 'room', potted_olive: 'dream', woven_rug: 'room', globe: 'travel', stationery_tray: 'planning', weekend_cushion: 'date', framed_print: 'dream', window_bench: 'weekly_review' };

export function LifePlanningRoomScreen() {
  const c = useLifeColors('room');
  const { colors } = useTheme();
  const [lighting, setLighting] = useState<'warm' | 'soft' | 'bright'>('warm');
  const catalogs = useQuery({ queryKey: ['life', 'catalogs'], queryFn: api.life.catalogs });
  const objects = (catalogs.data?.planningRoomObjects ?? []) as Array<{ key: string; title: string; description: string; route: string; objectKey: string; actionKey: string; position: number }>;
  const overlay = lighting === 'warm' ? 'rgba(197,164,109,0.14)' : lighting === 'soft' ? 'rgba(112,183,178,0.12)' : 'rgba(255,255,255,0.06)';
  return (
    <Screen title="Life Planning Room" subtitle="A calm planning studio inside your shared home." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <View style={[styles.room, { backgroundColor: c.hero, borderColor: c.line }]}>
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: overlay }]} />
          <Row gap={space.sm} align="center">
            <OurLifeArt category="room" variant={lighting === 'warm' ? 0 : lighting === 'soft' ? 1 : 2} size={118} rounded={radius.xl} />
            <Stack gap={4} style={{ flex: 1 }}>
              <Text variant="label" color={c.pal.primary}>LIFE PLANNING ROOM</Text>
              <Text variant="editorial">A shared studio for our everyday and our future</Text>
              <Text variant="small" muted>Large calendar, planning desk, dream board, travel map, savings shelf and comfortable seats. Only shared objects — never private balances, appointments or documents.</Text>
            </Stack>
          </Row>
          <Stack gap={space.xs}>
            <Text variant="label" muted>LIGHTING</Text>
            <Segmented value={lighting} onChange={setLighting} label="Room lighting" options={[{ value: 'warm', label: 'Warm' }, { value: 'soft', label: 'Soft' }, { value: 'bright', label: 'Bright' }]} />
            <Text variant="caption" muted>Lighting is a local cosmetic preference. Furniture and objects reuse the original Our Life artwork catalog.</Text>
          </Stack>
        </View>
        <LifeSection title="Interactive room objects" subtitle="Each object opens its planning module. Nothing private is displayed in the room itself.">
          <Row wrap gap={space.sm}>
            {objects.map((obj, i) => (
              <LifeCard key={obj.key} style={{ width: '47.5%' }} onPress={() => router.push(obj.route as never)} label={`${obj.title}: ${obj.description}`}>
                <Stack gap={4}>
                  <OurLifeArt category={ROOM_ART[obj.objectKey] ?? 'room'} variant={obj.position} width="100%" height={68} rounded={radius.md} />
                  <Text weight="semibold" numberOfLines={2}>{obj.title}</Text>
                  <Text variant="caption" muted numberOfLines={2}>{obj.description}</Text>
                </Stack>
              </LifeCard>
            ))}
          </Row>
        </LifeSection>
        <LifeNotice tone="privacy">The Life Planning Room reuses the virtual home object interaction registry. Shared objects deep-link into authorized modules; private records stay behind the same server-side permissions as elsewhere in Our Life.</LifeNotice>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  rowCheck: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 36 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  room: { borderRadius: radius.xl, borderWidth: 1.5, padding: space.lg, gap: space.md, overflow: 'hidden' },
});
