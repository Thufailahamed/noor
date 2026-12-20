/** Digital Gifts: pressure-free keepsake gifts, sealed scheduling, delivery, opening and cancellation. */
import { GIFT_ARCHETYPES, GIFT_POLICY_NOTICE, giftArchetype, validateGiftAssembly, type GiftItemInput } from '@noor-together/creative';
import { radius, space } from '@noor-together/design-tokens';
import type { DigitalGiftDto, GiftItemDto, MemoryDto } from '@noor-together/types';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Row, Segmented, Sheet, Stack, Surface, Text, TextField, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api, errorText } from '../../lib/api';
import { useMe } from '../../lib/hooks';
import { dayLabel, MemoryImage, MemoryVoicePlayer } from '../memories/shared';
import { Notice, PrivacyNote, StudioHero, StudioSection, useStudioColors } from './shared';

function localTimeZone(): string {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

const STATUS_COPY: Record<DigitalGiftDto['status'], string> = {
  draft: 'Draft', scheduled: 'Scheduled · sealed', sent: 'Delivered', opened: 'Opened', cancelled: 'Cancelled',
};

function GiftItemCard({ item }: { item: GiftItemDto }) {
  const c = useStudioColors();
  return (
    <View style={[styles.giftItem, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
      {item.mediaId ? <View style={styles.giftItemMedia}><MemoryImage mediaId={item.mediaId} variant="gallery" style={StyleSheet.absoluteFill as never} label={item.title ?? 'Gift photograph'} /></View> : null}
      <Stack gap={2} style={{ flex: 1 }}>
        <Row gap={4}>
          <Icon name={item.kind === 'photo' ? 'image-outline' : item.kind === 'voice' ? 'mic-outline' : item.kind === 'letter' ? 'mail-outline' : item.kind === 'memory' ? 'bookmark-outline' : item.kind === 'postcard' ? 'albums-outline' : 'flower-outline'} size={15} color={c.gold} />
          <Text variant="caption" color={c.gold}>{item.kind.replaceAll('_', ' ').toUpperCase()}</Text>
        </Row>
        {item.title ? <Text variant="cardTitle" color={c.ink} style={{ fontSize: 16 }}>{item.title}</Text> : null}
        {item.note ? <Text variant="small" color={c.ink} style={{ lineHeight: 20 }}>{item.note}</Text> : null}
        {item.kind === 'voice' && (item.voiceMediaId || item.mediaId) ? <MemoryVoicePlayer mediaId={(item.voiceMediaId ?? item.mediaId)!} label={item.title ?? 'Voice note'} compact /> : null}
        {item.memoryId ? <Button size="sm" variant="outline" label="Open linked memory" onPress={() => router.push({ pathname: '/memories/memory', params: { id: item.memoryId! } })} /> : null}
      </Stack>
    </View>
  );
}

export function DigitalGiftsScreen() {
  const c = useStudioColors();
  const toast = useToast();
  const me = useMe().data;
  const [box, setBox] = useState<'all' | 'received' | 'sent'>('all');
  const [composeOpen, setComposeOpen] = useState(false);
  const [archetypeKey, setArchetypeKey] = useState(GIFT_ARCHETYPES[0]!.key);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [items, setItems] = useState<GiftItemInput[]>([]);
  const [customTitle, setCustomTitle] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [scheduleMode, setScheduleMode] = useState<'now' | 'scheduled'>('now');
  const [scheduleDate, setScheduleDate] = useState(() => { const d = new Date(Date.now() + 86_400_000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; });
  const [busy, setBusy] = useState<string | null>(null);
  const [activeGift, setActiveGift] = useState<DigitalGiftDto | null>(null);
  const [deleteGift, setDeleteGift] = useState<DigitalGiftDto | null>(null);
  const partnerId = me?.couple?.partner?.id ?? null;

  const giftsQuery = useQuery({ queryKey: ['creative', 'gifts', box], queryFn: () => api.creative.gifts.list({ box, limit: 40 }) });
  const memoriesQuery = useQuery({ queryKey: ['memories', 'list', 'gift-picker'], queryFn: () => api.memories.list({ limit: 60 }), enabled: composeOpen });
  const archetype = giftArchetype(archetypeKey)!;
  const tz = localTimeZone();

  const deliverAt = useMemo(() => {
    if (scheduleMode !== 'scheduled') return null;
    const parsed = Date.parse(`${scheduleDate}T09:00:00`);
    return Number.isFinite(parsed) && parsed > Date.now() ? parsed : null;
  }, [scheduleMode, scheduleDate]);

  const validation = validateGiftAssembly({
    archetypeKey, title, message: message || null, recipientId: partnerId, items: items.map((i) => ({ ...i, authorized: true })), deliverAt, timezone: tz,
  }, Date.now());

  const resetCompose = () => { setTitle(''); setMessage(''); setItems([]); setCustomTitle(''); setCustomNote(''); setScheduleMode('now'); };

  const addMemoryAsItem = (memory: MemoryDto) => {
    const supports = (kind: GiftItemInput['kind']) => archetype.itemKinds.includes(kind);
    const cover = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image')?.id ?? null;
    const voice = memory.media.find((m) => m.kind === 'audio');
    const note = memory.description?.slice(0, 2000) ?? null;
    let item: GiftItemInput | null = null;
    if (supports('photo') && cover) item = { id: `giftitem-${Date.now()}-${items.length}`, kind: 'photo', mediaId: cover, memoryId: memory.id, title: memory.title, note };
    else if (supports('voice') && voice) item = { id: `giftitem-${Date.now()}-${items.length}`, kind: 'voice', voiceMediaId: voice.id, memoryId: memory.id, title: memory.title, note };
    else if (supports('memory')) item = { id: `giftitem-${Date.now()}-${items.length}`, kind: 'memory', memoryId: memory.id, title: memory.title, note };
    else if (supports('postcard') && cover) item = { id: `giftitem-${Date.now()}-${items.length}`, kind: 'postcard', mediaId: cover, memoryId: memory.id, title: memory.title, note };
    else if (supports('letter')) item = { id: `giftitem-${Date.now()}-${items.length}`, kind: 'letter', memoryId: memory.id, title: memory.title, note: note ?? memory.title };
    if (!item) { toast({ message: `${archetype.label} cannot hold this memory's kinds (${archetype.itemKinds.join(', ')}).`, tone: 'info' }); return; }
    if (items.length >= archetype.maxItems) { toast({ message: `${archetype.label} holds up to ${archetype.maxItems} items.`, tone: 'error' }); return; }
    if (items.some((i) => i.memoryId === memory.id)) { toast({ message: 'That memory is already in this gift.', tone: 'info' }); return; }
    setItems((prev) => [...prev, item!]);
  };

  const addCustomNote = () => {
    if (!customNote.trim()) { toast({ message: 'Write a note or letter first.', tone: 'error' }); return; }
    const kind: GiftItemInput['kind'] | null = archetype.itemKinds.includes('letter') ? 'letter' : archetype.itemKinds.includes('dua_letter') ? 'dua_letter' : null;
    if (!kind) { toast({ message: `${archetype.label} holds ${archetype.itemKinds.join(', ')} — notes are not one of them.`, tone: 'info' }); return; }
    if (items.length >= archetype.maxItems) { toast({ message: `${archetype.label} holds up to ${archetype.maxItems} items.`, tone: 'error' }); return; }
    setItems((prev) => [...prev, { id: `giftitem-${Date.now()}-${prev.length}`, kind, title: customTitle.trim() || null, note: customNote.trim() }]);
    setCustomTitle(''); setCustomNote('');
  };

  const createGift = async () => {
    if (!partnerId) { toast({ message: 'Your spouse must join before a gift can be addressed.', tone: 'error' }); return; }
    if (!validation.ok) { toast({ message: validation.errors[0]!, tone: 'error' }); return; }
    setBusy('create');
    try {
      const created = await api.creative.gifts.create({
        archetypeKey, title: title.trim(), message: message.trim() || null, recipientId: partnerId,
        items: items.map((i) => ({ id: i.id, kind: i.kind, mediaId: i.mediaId ?? null, voiceMediaId: i.voiceMediaId ?? null, memoryId: i.memoryId ?? null, title: i.title ?? null, note: i.note ?? null })),
        deliverAt, timezone: tz, clientId: `gift-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      });
      setComposeOpen(false); resetCompose(); setActiveGift(created);
      await giftsQuery.refetch();
      toast({ message: deliverAt ? 'Gift saved as a sealed scheduled gift. Send it to start delivery.' : 'Gift saved as a private draft. Send it when you are ready.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const openGift = async (gift: DigitalGiftDto) => {
    setBusy(`open-${gift.id}`);
    try {
      const fresh = gift.recipientId === me?.user.id && gift.status === 'sent' ? await api.creative.gifts.open(gift.id) : await api.creative.gifts.get(gift.id);
      setActiveGift(fresh);
      await giftsQuery.refetch();
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const sendGift = async (gift: DigitalGiftDto) => {
    setBusy('send');
    try {
      const sent = await api.creative.gifts.send(gift.id, { deliverAt: gift.deliverAt ?? null, timezone: gift.timezone || tz });
      setActiveGift(sent);
      await giftsQuery.refetch();
      toast({ message: sent.status === 'scheduled' ? 'Gift scheduled. Your spouse only sees a sealed notice until delivery.' : 'Gift delivered to your spouse.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const cancelGift = async (gift: DigitalGiftDto) => {
    setBusy('cancel');
    try {
      const cancelled = await api.creative.gifts.cancel(gift.id);
      setActiveGift(cancelled);
      await giftsQuery.refetch();
      toast({ message: 'Gift cancelled. Sealed contents stay hidden and delivery stops.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const removeGift = async () => {
    if (!deleteGift) return;
    setBusy('delete');
    try {
      await api.creative.gifts.remove(deleteGift.id);
      if (activeGift?.id === deleteGift.id) setActiveGift(null);
      setDeleteGift(null);
      await giftsQuery.refetch();
      toast({ message: 'Draft gift deleted.', tone: 'success' });
    } catch (error) { toast({ message: errorText(error), tone: 'error' }); }
    setBusy(null);
  };

  const items0 = giftsQuery.data?.items ?? [];

  return (
    <Stack gap={space.lg}>
      <StudioHero eyebrow="DIGITAL GIFTS" title="A little package of memories, chosen by hand." body="Assemble a box of memories, a bouquet of photographs, a letter collection, a miniature scrapbook, an anniversary chest, a photo frame, a travel collection or a dua letter collection. Send now or schedule a sealed delivery for a future day.">
        <Row wrap gap={space.xs} style={{ marginTop: space.sm }}>
          <Button size="sm" icon="gift-outline" label="Create a gift" disabled={!partnerId} onPress={() => { resetCompose(); setComposeOpen(true); }} />
          <Button size="sm" variant="outline" icon="home-outline" label="Memory Room" onPress={() => router.push('/memories/memory-room')} />
        </Row>
      </StudioHero>
      <PrivacyNote>Gifts are personal keepsakes — never paid randomized rewards, loot boxes or gambling mechanics. Before a scheduled delivery time, your spouse sees only a sealed gift notice, never the title, message or items. Private media stays inaccessible until delivery.</PrivacyNote>
      {!partnerId ? <Notice tone="warning">Your spouse must join your couple space before you can create or send a digital gift.</Notice> : null}

      {activeGift ? (
        <StudioSection title={`Gift · ${STATUS_COPY[activeGift.status]}`} subtitle={activeGift.sealed ? 'This gift is sealed until its delivery date. Contents are hidden on the server.' : activeGift.isSender ? 'Your gift as your spouse will receive it.' : 'A gift for you.'}>
          <Surface tone="surface" style={[styles.detail, { backgroundColor: c.panel, borderColor: c.line }]}>
            {activeGift.sealed ? (
              <Stack gap={space.sm} style={{ alignItems: 'center', paddingVertical: space.md }}>
                <View style={[styles.sealedIcon, { backgroundColor: c.panelAlt }]}><Icon name="lock-closed-outline" size={30} color={c.gold} /></View>
                <Text variant="editorial" color={c.ink} style={{ fontSize: 24 }}>A gift is waiting for you</Text>
                <Text variant="small" color={c.muted} center>
                  {activeGift.scheduledDelivery?.deliverAt ? `It will open on ${new Date(activeGift.scheduledDelivery.deliverAt).toLocaleString()}.` : 'It will open when its delivery date arrives.'} Contents stay private until then.
                </Text>
              </Stack>
            ) : (
              <>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={c.gold}>{giftArchetype(activeGift.archetypeKey)?.label ?? activeGift.archetypeKey}</Text>
                    <Text variant="editorial" color={c.ink} style={{ fontSize: 26, lineHeight: 31 }}>{activeGift.title ?? (activeGift.status === 'cancelled' ? 'Cancelled gift' : 'Gift')}</Text>
                    {activeGift.message ? <Text variant="small" color={c.ink} style={{ lineHeight: 21 }}>{activeGift.message}</Text> : null}
                    <Text variant="caption" color={c.muted}>
                      {activeGift.isSender ? 'From you' : 'For you'}{activeGift.senderId === me?.user.id && activeGift.status === 'draft' ? ' · not sent yet' : ''}{activeGift.deliverAt ? ` · delivery ${new Date(activeGift.deliverAt).toLocaleString()}` : ''}
                      {activeGift.sentAt ? ` · sent ${dayLabel(new Date(activeGift.sentAt).toISOString().slice(0, 10))}` : ''}{activeGift.openedAt ? ` · opened ${new Date(activeGift.openedAt).toLocaleString()}` : ''}
                    </Text>
                  </Stack>
                  <IconButton icon="close-outline" label="Close gift panel" size={34} onPress={() => setActiveGift(null)} />
                </Row>
                {activeGift.scheduledDelivery ? <Notice tone="info">Scheduled delivery is {activeGift.scheduledDelivery.status}{activeGift.scheduledDelivery.status === 'queued' ? ` for ${new Date(activeGift.scheduledDelivery.deliverAt).toLocaleString()} (${activeGift.scheduledDelivery.timezone}). Attempts: ${activeGift.scheduledDelivery.attempts}.` : '.'} Delivery is checked by the server; nothing is delivered while the couple is unlinked or the gift is cancelled.</Notice> : null}
                {activeGift.items?.length ? <Stack gap={space.xs}>{activeGift.items.map((item) => <GiftItemCard key={item.id} item={item} />)}</Stack> : null}
                {activeGift.senderId !== me?.user.id && activeGift.status === 'sent' ? <Button icon="gift-outline" label="Open this gift" loading={busy === `open-${activeGift.id}`} onPress={() => void openGift(activeGift)} /> : null}
              </>
            )}
            <Row wrap gap={space.xs}>
              {activeGift.isSender && activeGift.status === 'draft' ? <Button size="sm" icon="paper-plane-outline" label="Send gift" loading={busy === 'send'} onPress={() => void sendGift(activeGift)} /> : null}
              {activeGift.isSender && activeGift.status === 'scheduled' ? <Button size="sm" variant="secondary" icon="paper-plane-outline" label="Send now instead" loading={busy === 'send'} onPress={() => void sendGift({ ...activeGift, deliverAt: null })} /> : null}
              {activeGift.isSender && ['draft', 'scheduled'].includes(activeGift.status) ? <Button size="sm" variant="outline" label="Cancel gift" loading={busy === 'cancel'} onPress={() => void cancelGift(activeGift)} /> : null}
              {activeGift.isSender && ['draft', 'cancelled'].includes(activeGift.status) ? <Button size="sm" variant="outline" icon="trash-outline" label="Delete draft" onPress={() => setDeleteGift(activeGift)} /> : null}
            </Row>
          </Surface>
        </StudioSection>
      ) : null}

      <StudioSection title="Your gifts" subtitle="Sent, scheduled, received and opened gifts." action={undefined}>
        <Row wrap gap={space.xs}>
          {(['all', 'received', 'sent'] as const).map((b) => <Chip key={b} label={b === 'all' ? 'All' : b === 'received' ? 'Received' : 'Sent'} selected={box === b} onPress={() => setBox(b)} />)}
        </Row>
        {giftsQuery.isLoading ? <Loading layout="cards" /> : giftsQuery.isError ? <ErrorState message={errorText(giftsQuery.error)} onRetry={() => void giftsQuery.refetch()} /> : items0.length === 0 ? (
          <Notice tone="info">No gifts here yet. Create one for your spouse — you can keep it as a draft, schedule it, or send it now.</Notice>
        ) : (
          <Stack gap={space.xs}>
            {items0.map((gift) => {
              const sender = gift.isSender;
              return (
                <Pressable key={gift.id} accessibilityRole="button" accessibilityLabel={`${gift.sealed ? 'Sealed gift' : gift.title ?? 'Gift'}, ${STATUS_COPY[gift.status]}`} onPress={() => void openGift(gift)}
                  style={[styles.giftRow, { borderColor: c.line, backgroundColor: c.panel }]}>
                  <View style={[styles.giftRowIcon, { backgroundColor: c.panelAlt }]}>
                    <Icon name={gift.sealed ? 'lock-closed-outline' : gift.status === 'opened' ? 'gift-outline' : gift.status === 'cancelled' ? 'close-circle-outline' : 'gift-outline'} size={21} color={gift.status === 'cancelled' ? c.muted : c.gold} />
                  </View>
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{gift.sealed ? 'A sealed gift is waiting' : gift.title ?? (gift.status === 'cancelled' ? 'Cancelled gift' : 'Gift')}</Text>
                    <Text variant="caption" color={c.muted}>
                      {gift.sealed ? 'Sealed until delivery' : STATUS_COPY[gift.status]} · {sender ? 'from you' : 'for you'}
                      {!gift.sealed && gift.itemCount ? ` · ${gift.itemCount} item${gift.itemCount === 1 ? '' : 's'}` : ''}
                      {gift.deliverAt ? ` · ${new Date(gift.deliverAt).toLocaleDateString()}` : ''}
                    </Text>
                  </Stack>
                  <Icon name="chevron-forward" size={16} color={c.muted} />
                </Pressable>
              );
            })}
          </Stack>
        )}
      </StudioSection>
      <Text variant="caption" color={c.muted}>{GIFT_POLICY_NOTICE}</Text>

      <Sheet visible={composeOpen} title="Create a digital gift" subtitle="Only the items you explicitly add are included." onClose={() => setComposeOpen(false)} footer={<Button label={validation.scheduled ? 'Save scheduled gift' : 'Save gift draft'} loading={busy === 'create'} onPress={() => void createGift()} />}>
        <Stack gap={space.sm}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs }}>
            {GIFT_ARCHETYPES.map((arch) => <Chip key={arch.key} label={arch.label.replace(/^A |^An /, '')} selected={archetypeKey === arch.key} onPress={() => { setArchetypeKey(arch.key); setItems([]); }} />)}
          </ScrollView>
          <Text variant="caption" color={c.muted}>{archetype.description} Holds {archetype.itemKinds.join(', ')} (up to {archetype.maxItems}).</Text>
          <TextField label="Gift title" value={title} onChangeText={setTitle} maxLength={160} placeholder="A box for your birthday" />
          <TextField label="Message (optional)" value={message} onChangeText={setMessage} multiline maxLength={2000} placeholder="A few words for when you open this…" />
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Items in this gift ({items.length}/{archetype.maxItems})</Text>
            {items.length === 0 ? <Text variant="caption" color={c.muted}>No items yet. Add a memory below or write a short letter.</Text> : items.map((item, index) => (
              <View key={item.id} style={[styles.itemRoster, { borderColor: c.line, backgroundColor: c.panelAlt }]}>
                <Icon name={item.kind === 'photo' ? 'image-outline' : item.kind === 'voice' ? 'mic-outline' : item.kind === 'letter' ? 'mail-outline' : item.kind === 'dua_letter' ? 'flower-outline' : item.kind === 'postcard' ? 'albums-outline' : 'bookmark-outline'} size={16} color={c.gold} />
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="caption" weight="semibold" color={c.ink} numberOfLines={1}>{item.title || item.kind.replaceAll('_', ' ')}</Text>
                  <Text variant="caption" color={c.muted} numberOfLines={1}>{item.kind.replaceAll('_', ' ')}{item.note ? ` · ${item.note.slice(0, 60)}` : ''}</Text>
                </Stack>
                <IconButton icon="close-circle-outline" label={`Remove item ${index + 1}`} size={28} onPress={() => setItems((prev) => prev.filter((i) => i.id !== item.id))} />
              </View>
            ))}
          </Stack>
          {archetype.itemKinds.includes('letter') || archetype.itemKinds.includes('dua_letter') ? (
            <Surface tone="surface" style={[styles.subPanel, { backgroundColor: c.panelAlt, borderColor: c.line }]}>
              <Text variant="small" weight="semibold" color={c.ink}>{archetype.itemKinds.includes('dua_letter') && !archetype.itemKinds.includes('letter') ? 'Write a dua in your own words' : 'Write a letter or note'}</Text>
              <TextField label="Title (optional)" value={customTitle} onChangeText={setCustomTitle} maxLength={120} placeholder="For you" />
              <TextField label="Note" value={customNote} onChangeText={setCustomNote} multiline maxLength={2000} placeholder="Your own words…" />
              <Button size="sm" variant="outline" icon="add-outline" label="Add note to gift" onPress={addCustomNote} />
            </Surface>
          ) : null}
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Add from your memories</Text>
            {memoriesQuery.isLoading ? <Loading layout="list" /> : (memoriesQuery.data?.items ?? []).length === 0 ? <Text variant="caption" color={c.muted}>No memories yet. Add a memory or write a note above.</Text> : (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingBottom: 4 }}>
                {(memoriesQuery.data?.items ?? []).map((memory) => {
                  const added = items.some((i) => i.memoryId === memory.id);
                  const cover = memory.coverMediaId ?? memory.media.find((m) => m.kind === 'image')?.id ?? null;
                  return (
                    <Pressable key={memory.id} accessibilityRole="button" accessibilityLabel={`${added ? 'Already added' : 'Add'} memory ${memory.title}`} onPress={() => addMemoryAsItem(memory)}
                      style={[styles.memoryPick, { borderColor: added ? c.gold : c.line, backgroundColor: c.panel }]}>
                      <View style={styles.memoryPickArt}>{cover ? <MemoryImage mediaId={cover} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={memory.title} /> : <View style={styles.memoryPickEmpty}><Icon name="mic-outline" size={22} color={c.gold} /></View>}</View>
                      <Text variant="caption" color={c.ink} numberOfLines={2} style={{ padding: 5 }}>{memory.title}</Text>
                      {added ? <Text variant="caption" color={c.gold} style={{ paddingHorizontal: 5, paddingBottom: 4 }}>Added</Text> : null}
                    </Pressable>
                  );
                })}
              </ScrollView>
            )}
          </Stack>
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" color={c.ink}>Delivery</Text>
            <Segmented value={scheduleMode} onChange={(v) => setScheduleMode(v as 'now' | 'scheduled')} label="Gift delivery" options={[{ value: 'now', label: 'Send immediately when sent' }, { value: 'scheduled', label: 'Sealed scheduled date' }]} />
            {scheduleMode === 'scheduled' ? (
              <>
                <TextField label="Delivery date (YYYY-MM-DD, 9:00 local time)" value={scheduleDate} onChangeText={setScheduleDate} maxLength={10} placeholder="2026-12-24" />
                <Text variant="caption" color={c.muted}>{deliverAt ? `Sealed until ${new Date(deliverAt).toLocaleString()} (${tz}). You can cancel before delivery.` : 'Enter a future date to schedule delivery.'} Your spouse only sees a sealed notice until then.</Text>
              </>
            ) : <Text variant="caption" color={c.muted}>You still choose the exact moment to tap “Send gift”. Saving creates a private draft.</Text>}
          </Stack>
          {validation.errors.map((err) => <Notice key={err} tone="warning">{err}</Notice>)}
          {validation.notices.map((note) => <Notice key={note} tone="info">{note}</Notice>)}
        </Stack>
      </Sheet>

      <Dialog visible={Boolean(deleteGift)} title="Delete this gift draft?" body="The draft and its item references are removed. Your memories, photographs and letters stay untouched." confirmLabel="Delete draft" destructive loading={busy === 'delete'} onConfirm={() => void removeGift()} onClose={() => setDeleteGift(null)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  detail: { gap: space.sm, padding: space.md, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  sealedIcon: { width: 62, height: 62, borderRadius: 31, alignItems: 'center', justifyContent: 'center' },
  giftRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  giftRowIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  giftItem: { flexDirection: 'row', gap: space.sm, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.lg, padding: space.sm },
  giftItemMedia: { width: 78, height: 78, borderRadius: radius.md, overflow: 'hidden' },
  itemRoster: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, paddingHorizontal: space.xs, paddingVertical: 6 },
  subPanel: { gap: space.xs, padding: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth },
  memoryPick: { width: 106, borderRadius: radius.md, borderWidth: 1.5, overflow: 'hidden' },
  memoryPickArt: { height: 86, overflow: 'hidden' },
  memoryPickEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
