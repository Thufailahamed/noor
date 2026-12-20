/** Dua Letters: original stationery, private drafts, scheduled delivery, keepsakes and an animated opening. */
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Button, DateField, Dialog, ErrorState, Loading, Row, Select, Stack, Text, TextField, Toggle, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { DuaLetterDto, DuaLetterStationeryDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { VoicePlayer } from '../connect/voice-player';
import { DeenArabic, DeenCard, DeenHero, DeenNotice, DeenPill, DeenSection } from './shared';
import { LetterReveal, StationeryCard } from './v2-art';

const STATUS_LABELS: Record<DuaLetterDto['status'], string> = { draft: 'Private draft', scheduled: 'Scheduled', sent: 'Sent', opened: 'Opened', cancelled: 'Cancelled' };
const formatDate = (ms: number | null) => (ms ? new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

function StationeryCardFor({ item, selected, onPress }: { item: DuaLetterStationeryDto; selected?: boolean; onPress?: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: Boolean(selected) }} accessibilityLabel={`${item.name}, ${item.collection} stationery`} onPress={onPress}
      style={({ pressed }) => [{ flex: 1, opacity: pressed ? 0.88 : 1 }]}>
      <StationeryCard palette={item.palette} motif={item.motif} rounded={radius.lg} style={{ height: 96, borderWidth: selected ? 2 : 1, borderColor: selected ? '#C5A46D' : undefined }}>
        <View style={{ padding: 10, gap: 2 }} pointerEvents="none">
          <Text variant="caption" weight="semibold" style={{ color: item.palette[1] ?? '#3D3A33' }} numberOfLines={2}>{item.name}</Text>
          <Text variant="caption" style={{ color: (item.palette[1] ?? '#3D3A33') + 'AA' }} numberOfLines={1}>{item.collection}</Text>
        </View>
      </StationeryCard>
    </Pressable>
  );
}

export function DuaLettersScreen() {
  const toast = useToast();
  const list = useQuery({ queryKey: ['deen', 'dua-letters'], queryFn: api.deen.duaLetters.list });
  const stationery = useQuery({ queryKey: ['deen', 'dua-letters', 'stationery'], queryFn: api.deen.duaLetters.stationery });
  const cancelSchedule = useAction(async (id: string) => api.deen.duaLetters.cancelSchedule(id), {
    invalidate: [['deen', 'dua-letters']], onDone: () => toast({ message: 'Scheduled delivery cancelled. The letter is a private draft again.', tone: 'success' }),
  });
  const keep = useAction(async ({ id, saved }: { id: string; saved: boolean }) => api.deen.duaLetters.keepsake(id, saved), {
    invalidate: [['deen', 'dua-letters']], onDone: () => toast({ message: 'Keepsake updated.', tone: 'success' }),
  });
  const remove = useAction(async (id: string) => api.deen.duaLetters.remove(id), {
    invalidate: [['deen', 'dua-letters']], onDone: () => toast({ message: 'Draft deleted.', tone: 'success' }),
  });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  if (list.isLoading || stationery.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data || stationery.isError || !stationery.data) return <ErrorState message={errorText(list.error ?? stationery.error)} onRetry={() => { void list.refetch(); void stationery.refetch(); }} />;
  const d = list.data;
  const stationeryByKey = new Map(stationery.data.items.map((s) => [s.key, s]));
  const renderLetter = (letter: DuaLetterDto, incoming: boolean) => {
    const st = stationeryByKey.get(letter.stationeryKey);
    const isParticipantSender = letter.mine;
    return (
      <DeenCard key={letter.id}>
        <Stack gap={space.sm}>
          <StationeryCard palette={st?.palette} motif={st?.motif} rounded={radius.lg} style={{ height: 88 }}>
            <View style={{ padding: space.sm, gap: 2 }} pointerEvents="none">
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="caption" weight="semibold" style={{ color: st?.palette[1] ?? '#3D3A33' }}>{incoming ? `From your spouse` : letter.status === 'draft' ? 'PRIVATE DRAFT' : letter.status === 'scheduled' ? 'SCHEDULED LETTER' : 'SENT BY YOU'}</Text>
                <Text variant="caption" style={{ color: st?.palette[1] ?? '#3D3A33' }}>{st?.name ?? letter.stationeryKey}</Text>
              </Row>
              <Text style={{ color: st?.palette[1] ?? '#3D3A33', fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 19 }} numberOfLines={1}>{letter.title || (letter.letterKind === 'sourced_dua' ? 'A supplication for you' : 'A letter from my heart')}</Text>
            </View>
          </StationeryCard>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Stack gap={1} style={{ flex: 1 }}>
              <Text variant="small" weight="semibold">{STATUS_LABELS[letter.status]}{letter.savedKeepsake ? ' · Keepsake' : ''}</Text>
              <Text variant="caption" muted>{letter.status === 'scheduled' ? `Delivers ${formatDate(letter.scheduledFor)}` : letter.sentAt ? `Sent ${formatDate(letter.sentAt)}` : `Saved ${formatDate(letter.updatedAt)}`}</Text>
            </Stack>
            <DeenPill label={letter.letterKind === 'sourced_dua' ? 'Sourced dua' : letter.letterKind === 'mixed' ? 'Dua & note' : 'Personal note'} tone={letter.letterKind === 'personal' ? 'soft' : 'gold'} />
          </Row>
          <Row wrap gap={space.xs}>
            {incoming ? (
              <Button size="sm" label={letter.status === 'opened' ? 'Read again' : 'Open letter'} icon="mail-open-outline" onPress={() => router.push({ pathname: '/deen/dua-letter-open', params: { id: letter.id } })} />
            ) : letter.status === 'draft' || letter.status === 'scheduled' ? (
              <Button size="sm" variant="secondary" label={letter.status === 'scheduled' ? 'View letter' : 'Edit draft'} icon="create-outline" onPress={() => router.push({ pathname: '/deen/dua-letter', params: { id: letter.id } })} />
            ) : (
              <Button size="sm" variant="secondary" label="Read letter" icon="mail-open-outline" onPress={() => router.push({ pathname: '/deen/dua-letter-open', params: { id: letter.id } })} />
            )}
            {letter.status === 'scheduled' && isParticipantSender ? <Button size="sm" variant="outline" label="Cancel schedule" icon="close-circle-outline" loading={cancelSchedule.isPending} onPress={() => cancelSchedule.mutate(letter.id)} /> : null}
            {(letter.status === 'sent' || letter.status === 'opened') ? <Button size="sm" variant="secondary" icon={letter.savedKeepsake ? 'bookmark' : 'bookmark-outline'} label={letter.savedKeepsake ? 'Remove keepsake' : 'Keep as keepsake'} loading={keep.isPending} onPress={() => keep.mutate({ id: letter.id, saved: !letter.savedKeepsake })} /> : null}
            {(letter.status === 'draft' || letter.status === 'cancelled' || (letter.savedKeepsake && isParticipantSender)) ? <Button size="sm" variant="outline" icon="trash-outline" label="Delete" onPress={() => setConfirmDelete(letter.id)} /> : null}
          </Row>
        </Stack>
      </DeenCard>
    );
  };
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="duas" eyebrow="A SIGNATURE EXPERIENCE" title="Dua Letters" body="Write a personal supplication or choose a sourced dua, seal it in original stationery and send it at the right moment." />
      <DeenNotice icon="lock-closed-outline">Drafts and scheduled letters are private to you until sent. Cancel a scheduled letter any time before delivery. Personal supplications are clearly distinct from Quranic or transmitted duas, and no outcome is guaranteed.</DeenNotice>
      <Row wrap gap={space.xs}>
        <Button label="Write a Dua Letter" icon="create-outline" onPress={() => router.push('/deen/dua-letter')} />
        <Button variant="secondary" label="Dua Garden" icon="flower-outline" onPress={() => router.push('/deen/dua-garden')} />
      </Row>
      {!d.paired ? <DeenNotice tone="gold" icon="people-outline">You can write and keep private drafts and keepsakes now. Pair with your spouse to send or schedule letters.</DeenNotice> : null}

      <DeenSection title="Letters for you" subtitle="Only letters your spouse has sent you. Their private drafts are never visible.">
        {d.incoming.length === 0 ? <Text variant="small" muted>No letters have arrived yet. You can write one for your spouse too.</Text> : d.incoming.map((l) => renderLetter(l, true))}
      </DeenSection>

      <DeenSection title="Your letters" subtitle="Private drafts, scheduled letters and sent keepsakes.">
        {d.outgoing.length === 0 ? <Text variant="small" muted>No letters yet. A few quiet words can mean a great deal.</Text> : d.outgoing.map((l) => renderLetter(l, false))}
      </DeenSection>

      <DeenSection title="Stationery collections" subtitle={`${stationery.data.items.length} original designs across ${new Set(stationery.data.items.map((s) => s.collection)).size} collections.`}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}>
          {stationery.data.items.map((s) => (
            <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={`Write on ${s.name} stationery`} onPress={() => router.push({ pathname: '/deen/dua-letter', params: { stationery: s.key } })} style={{ width: 150 }}>
              <StationeryCardFor item={s} />
            </Pressable>
          ))}
        </ScrollView>
        <DeenNotice>{stationery.data.notice}</DeenNotice>
      </DeenSection>

      <Dialog visible={Boolean(confirmDelete)} title="Delete this letter?" body="It will be removed for you. Sent letters the other person has already opened are not retracted unless you keep them deleted for yourself." confirmLabel="Delete letter" destructive loading={remove.isPending} onConfirm={() => { if (confirmDelete) remove.mutate(confirmDelete); setConfirmDelete(null); }} onClose={() => setConfirmDelete(null)} />
    </Stack>
  );
}

export function DuaLetterComposeScreen() {
  const params = useLocalSearchParams<{ id?: string; stationery?: string }>();
  const id = params.id;
  const toast = useToast();
  const me = useMe();
  const existing = useQuery({ queryKey: ['deen', 'dua-letter', id], queryFn: () => api.deen.duaLetters.get(id!), enabled: Boolean(id) });
  const stationery = useQuery({ queryKey: ['deen', 'dua-letters', 'stationery'], queryFn: api.deen.duaLetters.stationery });
  const catalog = useQuery({ queryKey: ['deen', 'duas', 'catalog', 'letter'], queryFn: () => api.deen.duas.catalog({ limit: 80 }) });
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stationeryKey, setStationeryKey] = useState(params.stationery ?? 'minimal-ivory');
  const [duaContentId, setDuaContentId] = useState<string | null>(null);
  const [voiceMediaId, setVoiceMediaId] = useState<string | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [scheduleDay, setScheduleDay] = useState<string | null>(null);
  const [scheduleTime, setScheduleTime] = useState('09:00');
  const [savedId, setSavedId] = useState<string | null>(id ?? null);
  const loaded = useRef(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  useEffect(() => {
    if (existing.data && !loaded.current) {
      loaded.current = true;
      const l = existing.data;
      setTitle(l.title ?? ''); setBody(l.body); setStationeryKey(l.stationeryKey);
      setDuaContentId(l.duaContentId); setVoiceMediaId(l.voiceMediaId); setSavedId(l.id);
    }
  }, [existing.data]);
  const stations = stationery.data?.items ?? [];
  const selectedStationery = stations.find((s) => s.key === stationeryKey) ?? stations[0];
  const selectedDua = catalog.data?.items.find((d) => d.id === duaContentId);
  const paired = me.data?.couple?.status === 'paired';
  const effectiveKind: DuaLetterDto['letterKind'] = duaContentId ? (body.trim() ? 'mixed' : 'sourced_dua') : 'personal';

  const save = useAction(async () => {
    const payload = { title: title.trim() || null, body: body.trim(), letterKind: effectiveKind, stationeryKey, duaContentId: duaContentId ?? null, voiceMediaId };
    if (savedId) return api.deen.duaLetters.update(savedId, payload);
    return api.deen.duaLetters.create(payload);
  }, { invalidate: [['deen', 'dua-letters']], onDone: (letter: DuaLetterDto) => setSavedId(letter.id) });
  const sendNow = useAction(async (letterId: string) => api.deen.duaLetters.send(letterId), {
    invalidate: [['deen', 'dua-letters']], onDone: () => { toast({ message: 'Dua Letter sent to your spouse.', tone: 'success' }); router.replace('/deen/dua-letters'); },
  });
  const scheduleSend = useAction(async (letterId: string) => {
    const when = Date.parse(`${scheduleDay}T${scheduleTime}:00`);
    if (Number.isNaN(when)) throw new Error('invalid_date');
    return api.deen.duaLetters.schedule(letterId, when);
  }, {
    invalidate: [['deen', 'dua-letters'], ['deen', 'dua-letter', savedId ?? '']],
    onDone: () => { toast({ message: 'Letter scheduled privately. You can cancel it any time before delivery.', tone: 'success' }); router.replace('/deen/dua-letters'); },
  });

  const toggleRecord = async () => {
    try {
      if (!recording) {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) { toast({ message: 'Microphone permission is needed to record a voice note.', tone: 'error' }); return; }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecording(true);
      } else {
        await recorder.stop();
        await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
        setRecording(false);
        const uri = recorder.uri;
        if (uri) {
          setUploading(true);
          const data = await (await fetch(uri)).arrayBuffer();
          const uploaded = await api.uploadMedia(data, 'audio/mp4');
          setVoiceMediaId(uploaded.id); setVoiceUri(uri); setUploading(false);
          toast({ message: 'Voice note recorded privately.', tone: 'success' });
        }
      }
    } catch {
      setRecording(false); setUploading(false);
      toast({ message: 'Could not record audio right now.', tone: 'error' });
    }
  };

  const ensureSaved = async (): Promise<string | null> => {
    try {
      const letter = await save.mutateAsync(undefined as never);
      return letter.id;
    } catch {
      return null;
    }
  };
  const handleSend = async () => {
    const letterId = savedId ?? (await ensureSaved());
    if (letterId) sendNow.mutate(letterId);
  };
  const handleSchedule = async () => {
    if (!scheduleDay) { toast({ message: 'Choose a delivery date first.', tone: 'error' }); return; }
    const when = Date.parse(`${scheduleDay}T${scheduleTime}:00`);
    if (Number.isNaN(when) || when <= Date.now() + 60_000) { toast({ message: 'Choose a future date and time (HH:MM).', tone: 'error' }); return; }
    const letterId = savedId ?? (await ensureSaved());
    if (letterId) scheduleSend.mutate(letterId);
  };

  if ((id && existing.isLoading) || stationery.isLoading) return <Loading layout="cards" />;
  if (id && existing.isError) return <ErrorState message={errorText(existing.error)} onRetry={() => void existing.refetch()} />;
  if (stationery.isError || !stationery.data) return <ErrorState message={errorText(stationery.error)} onRetry={() => void stationery.refetch()} />;
  const existingStatus = existing.data?.status;
  const editable = !savedId || existingStatus === 'draft' || !id;
  return (
    <Stack gap={space.md}>
      <DeenHero variant="duas" eyebrow="SEALED WITH CARE" title={id ? 'Your Dua Letter' : 'Write a Dua Letter'} body="Original stationery, your own words, an optional sourced dua and a private voice note." />
      {!editable ? (
        <DeenNotice tone="gold">This letter is {existingStatus === 'scheduled' ? 'scheduled' : existingStatus}. Cancel the schedule from the letters list before editing.</DeenNotice>
      ) : null}
      <DeenNotice icon="eye-outline">A personal letter is never presented as Quran or Hadith. Sourced duas show their citation, and NOOR never promises a particular outcome from any supplication.</DeenNotice>

      <DeenSection title="Choose stationery" subtitle="Tap a design. The same design wraps your preview and the opened letter.">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {stations.map((s) => (
            <View key={s.key} style={{ width: '48%' }}>
              <StationeryCardFor item={s} selected={s.key === stationeryKey} onPress={() => setStationeryKey(s.key)} />
            </View>
          ))}
        </View>
      </DeenSection>

      <DeenSection title="Letter content">
        {savedId ? (
          <StationeryCard palette={selectedStationery?.palette} motif={selectedStationery?.motif} rounded={radius.xl}>
            <Text variant="label" style={{ color: selectedStationery?.palette[1] ?? '#7C6030' }}>{effectiveKind === 'personal' ? 'PERSONAL LETTER' : 'DUA LETTER'} · PREVIEW</Text>
            <Text style={{ color: selectedStationery?.palette[1] ?? '#3D3A33', fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 24, lineHeight: 28 }}>{title.trim() || 'A letter from my heart'}</Text>
            {body.trim() ? <Text style={{ color: selectedStationery?.palette[1] ?? '#3D3A33', lineHeight: 22 }}>{body.trim()}</Text> : null}
            {selectedDua ? (
              <Stack gap={2}>
                <Text variant="caption" style={{ color: selectedStationery?.palette[1] ?? '#7C6030' }}>SOURCED DUA · {selectedDua.source}</Text>
                {selectedDua.arabic ? <DeenArabic size={21} color={selectedStationery?.palette[1] ?? '#3D3A33'}>{selectedDua.arabic}</DeenArabic> : <Text variant="small" style={{ color: selectedStationery?.palette[1] ?? '#3D3A33' }}>Quranic supplication — reference {selectedDua.source}.</Text>}
                {selectedDua.meaning ? <Text variant="small" style={{ color: selectedStationery?.palette[1] ?? '#3D3A33' }}>{selectedDua.meaning}</Text> : null}
              </Stack>
            ) : null}
            {selectedStationery ? <Text variant="caption" style={{ color: (selectedStationery.palette[1] ?? '#7C6030') + 'BB' }}>{selectedStationery.name} · original NOOR stationery</Text> : null}
          </StationeryCard>
        ) : <Text variant="small" muted>Your preview appears here once you save a private draft. Nothing is shared yet.</Text>}
        <TextField label="Title (optional)" value={title} onChangeText={setTitle} placeholder="For you, on a quiet evening" maxLength={120} editable={editable} />
        <TextField label="Your message" value={body} onChangeText={setBody} placeholder="Write something honest, gentle and true for them…" multiline maxLength={4000} editable={editable} />
        <Select label="Include a sourced dua (optional)" value={duaContentId} onChange={(v) => setDuaContentId(v)} options={[{ value: '', label: 'No sourced dua — personal note only' }, ...(catalog.data?.items ?? []).slice(0, 70).map((d) => ({ value: d.id, label: d.title?.en ?? d.id, description: d.source }))]} />
        {duaContentId ? <DeenNotice>Selected dua: {selectedDua?.source ?? ''}. It is shown verbatim with its citation; scholarly review of transmitted duas remains pending.</DeenNotice> : null}
        {effectiveKind !== 'personal' && !body.trim() ? <Text variant="caption" muted>This will be sent as a sourced dua letter.</Text> : null}
      </DeenSection>

      <DeenSection title="Voice note (optional)" subtitle={paired ? 'Recorded to private couple media, never public.' : 'Pair with your spouse to add a voice note.'}>
        {paired ? (
          <Row gap={space.sm} wrap>
            <Button size="sm" variant={recording ? 'danger' : 'secondary'} icon={recording ? 'stop-circle-outline' : 'mic-outline'} label={recording ? 'Stop & save' : 'Record voice note'} loading={uploading} disabled={!editable} onPress={() => void toggleRecord()} />
            {voiceMediaId && !recording ? <VoicePlayer mediaId={voiceMediaId} compact label="Voice note in this letter" /> : null}
            {voiceUri && !voiceMediaId ? <Text variant="caption" muted>Uploading…</Text> : null}
            {voiceMediaId ? <Button size="sm" variant="outline" label="Remove voice" disabled={!editable} onPress={() => setVoiceMediaId(null)} /> : null}
          </Row>
        ) : <Text variant="small" muted>Voice notes use your private couple storage and become available when you are paired.</Text>}
      </DeenSection>

      {editable ? (
        <DeenSection title="Save & send" subtitle="Nothing is sent until you choose. Scheduled letters stay private until delivery.">
          <Row wrap gap={space.xs}>
            <Button variant="secondary" label="Save private draft" icon="save-outline" loading={save.isPending} disabled={!body.trim() && !duaContentId && !voiceMediaId} onPress={() => save.mutate(undefined as never)} />
            <Button label="Send now" icon="paper-plane-outline" loading={sendNow.isPending} disabled={!paired || (!body.trim() && !duaContentId && !voiceMediaId)} onPress={() => void handleSend()} />
          </Row>
          {!paired ? <DeenNotice tone="gold">Pair with your spouse to send or schedule. Your draft stays private.</DeenNotice> : null}
          <Toggle label="Schedule for later" value={schedule} onChange={setSchedule} hint="Scheduled letters deliver automatically and can be cancelled before delivery." />
          {schedule ? (
            <Stack gap={space.sm}>
              <DateField label="Delivery date" value={scheduleDay} onChange={setScheduleDay} />
              <TextField label="Delivery time (24h HH:MM)" value={scheduleTime} onChangeText={setScheduleTime} placeholder="09:00" maxLength={5} />
              <Button variant="secondary" label="Schedule private delivery" icon="time-outline" loading={scheduleSend.isPending} disabled={!paired || !scheduleDay || (!body.trim() && !duaContentId && !voiceMediaId)} onPress={() => void handleSchedule()} />
              <Text variant="caption" muted>Delivery runs from the hourly job, so a letter may arrive within the hour after the chosen time.</Text>
            </Stack>
          ) : null}
        </DeenSection>
      ) : null}
    </Stack>
  );
}

export function DuaLetterOpenScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const toast = useToast();
  const me = useMe();
  const letter = useQuery({ queryKey: ['deen', 'dua-letter', id], queryFn: () => api.deen.duaLetters.get(id), enabled: Boolean(id) });
  const stationery = useQuery({ queryKey: ['deen', 'dua-letters', 'stationery'], queryFn: api.deen.duaLetters.stationery });
  const [revealed, setRevealed] = useState(false);
  const open = useAction(async () => api.deen.duaLetters.open(id), { invalidate: [['deen', 'dua-letters'], ['deen', 'dua-letter', id]] });
  const keep = useAction(async (saved: boolean) => api.deen.duaLetters.keepsake(id, saved), { invalidate: [['deen', 'dua-letters'], ['deen', 'dua-letter', id]], onDone: () => toast({ message: 'Keepsake updated.', tone: 'success' }) });
  useEffect(() => {
    if (letter.data && !letter.data.mine && letter.data.status === 'sent') open.mutate(undefined as never);
  }, [letter.data?.id, letter.data?.status]);
  if (letter.isLoading || stationery.isLoading) return <Loading layout="cards" />;
  if (letter.isError || !letter.data || stationery.isError || !stationery.data) return <ErrorState message={errorText(letter.error ?? stationery.error)} onRetry={() => { void letter.refetch(); void stationery.refetch(); }} />;
  const l = letter.data;
  const st = stationery.data.items.find((s) => s.key === l.stationeryKey);
  const mine = l.senderId === me.data?.user.id;
  const palette = st?.palette;
  const ink = palette?.[1] ?? '#3D3A33';
  const content = (
    <StationeryCard palette={palette} motif={st?.motif} rounded={radius.xl} style={{ width: '100%' }}>
      <Text variant="label" style={{ color: ink }}>{mine ? 'A LETTER FROM YOU' : 'A DUA LETTER FOR YOU'}</Text>
      <Text style={{ color: ink, fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 30, lineHeight: 34 }}>{l.title || 'A letter from my heart'}</Text>
      {l.sourcedDua ? (
        <Stack gap={4}>
          <Text variant="caption" style={{ color: ink }}>SOURCED DUA · {l.sourcedDua.source}</Text>
          {l.sourcedDua.arabic ? <DeenArabic size={24} color={ink}>{l.sourcedDua.arabic}</DeenArabic> : <Text style={{ color: ink }}>Quranic supplication — reference {l.sourcedDua.source}.</Text>}
          {l.sourcedDua.meaning ? <Text style={{ color: ink }}>{l.sourcedDua.meaning}</Text> : null}
        </Stack>
      ) : null}
      {l.body ? <Text style={{ color: ink, lineHeight: 25, fontSize: 16 }}>{l.body}</Text> : null}
      {l.voiceMediaId ? <VoicePlayer mediaId={l.voiceMediaId} compact label="Voice note in this letter" /> : null}
      <Text variant="caption" style={{ color: ink + 'BB' }}>{st?.name ?? l.stationeryKey} · {formatDate(l.sentAt ?? l.createdAt)}</Text>
      {l.letterKind !== 'sourced_dua' ? <Text variant="caption" style={{ color: ink + 'BB' }}>Personal supplications are never presented as Quran or Hadith, and no particular outcome is guaranteed.</Text> : null}
    </StationeryCard>
  );
  return (
    <Stack gap={space.md}>
      {mine ? (
        <DeenNotice icon="mail-open-outline">This is a copy of the letter you sent{!['sent', 'opened'].includes(l.status) ? ` (${STATUS_LABELS[l.status]})` : ''}.</DeenNotice>
      ) : (
        <DeenNotice tone="gold" icon="heart-outline">Take a quiet moment. You can reply with your own Dua Letter whenever you wish.</DeenNotice>
      )}
      {!revealed && !mine ? (
        <View style={{ alignItems: 'center', paddingVertical: space.lg }}>
          <LetterReveal visible onOpenComplete={() => setRevealed(true)}>
            <View style={{ opacity: 0.01, height: 1 }} />
          </LetterReveal>
          <Text variant="small" muted center>Opening your letter…</Text>
        </View>
      ) : null}
      {revealed || mine ? <LetterReveal visible>{content}</LetterReveal> : null}
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon="create-outline" label="Reply with a Dua Letter" onPress={() => router.push('/deen/dua-letter')} />
        {(l.status === 'sent' || l.status === 'opened') ? <Button size="sm" variant="secondary" icon={l.savedKeepsake ? 'bookmark' : 'bookmark-outline'} label={l.savedKeepsake ? 'Saved keepsake' : 'Save keepsake'} loading={keep.isPending} onPress={() => keep.mutate(!l.savedKeepsake)} /> : null}
        <Button size="sm" variant="tertiary" icon="arrow-back-outline" label="All letters" onPress={() => router.replace('/deen/dua-letters')} />
      </Row>
    </Stack>
  );
}

