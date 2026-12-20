import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { ChatMessage, MessageAttachment } from '@noor-together/types';
import {
  Avatar, Button, Dialog, EmptyState, ErrorState, Icon, IconButton, Loading, Pill, Row, SearchField, Section, Sheet,
  Stack, Surface, Text, TextField, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorText, queryClient } from '../../lib/api';
import { useMe, useOffline } from '../../lib/hooks';
import { PersonLabel, PrivateImage, pickPhoto, usePeople, when } from './ui';
import { VoicePlayer } from './voice-player';

type Queued = { clientId: string; body: string; kind: ChatMessage['kind']; replyToId: string | null; mediaIds: string[]; createdAt: number; error?: string };

const queueKey = (userId: string, coupleId: string) => `noor-together.outbox.${userId}.${coupleId}`;

async function loadQueue(key: string): Promise<Queued[]> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    return raw ? (JSON.parse(raw) as Queued[]) : [];
  } catch { return []; }
}
async function saveQueue(key: string, items: Queued[]) {
  try { await SecureStore.setItemAsync(key, JSON.stringify(items)); } catch { /* storage full or unavailable */ }
}

const SUBTYPE_META: Record<string, { label: string; icon: string; route: (id: string | null) => string }> = {
  drawing: { label: 'Handwritten note', icon: 'brush-outline', route: (id) => `/connect/drawing?id=${id ?? ''}` },
  postcard: { label: 'Postcard', icon: 'image-outline', route: (id) => `/connect/postcard?id=${id ?? ''}` },
  voice_letter: { label: 'Voice letter', icon: 'mic-outline', route: (id) => `/connect/voice-letter?id=${id ?? ''}` },
  appreciation: { label: 'Appreciation card', icon: 'flower-outline', route: () => '/connect/appreciations' },
  question_followup: { label: 'Question reflection', icon: 'chatbubbles-outline', route: () => '/connect/history' },
  open_when: { label: 'Open When letter', icon: 'mail-unread-outline', route: (id) => `/connect/open-when?id=${id ?? ''}` },
  future_letter: { label: 'Future letter', icon: 'hourglass-outline', route: () => '/connect/time-capsules' },
  love_note: { label: 'Love letter', icon: 'mail-outline', route: (id) => `/connect/received-letter?note=${id ?? ''}` },
  interaction: { label: 'A warm gesture', icon: 'heart-outline', route: () => '/connect/send-love' },
  gift: { label: 'A little gift', icon: 'gift-outline', route: () => '/connect/send-love' },
};

function messageDateLabel(ms: number) {
  const d = new Date(ms);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return t('connection.chatTitle');
  return formatDate(ms, { weekday: 'long', day: 'numeric', month: 'long' });
}

export function ChatScreen() {
  const me = useMe().data;
  const offline = useOffline();
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors, feedback, reduceMotion } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const userId = me?.user.id ?? '';
  const coupleId = me?.couple?.id ?? '';
  const storageKey = queueKey(userId, coupleId);
  const [older, setOlder] = useState<ChatMessage[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [media, setMedia] = useState<{ id: string; uri: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [actionMessage, setActionMessage] = useState<ChatMessage | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [queue, setQueue] = useState<Queued[]>([]);
  const queueRef = useRef<Queued[]>([]);
  const [sendError, setSendError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const requestedRead = useRef(new Set<string>());
  const requestedDelivered = useRef(new Set<string>());
  const q = useQuery({ queryKey: ['messages'], queryFn: () => api.messages.list(), enabled: Boolean(coupleId) });
  const searchQ = useQuery({ queryKey: ['messageSearch', search], queryFn: () => api.messages.search(search), enabled: searchOpen && search.trim().length > 0 });

  useEffect(() => {
    if (!storageKey) return;
    void loadQueue(storageKey).then((items) => { queueRef.current = items; setQueue(items); });
  }, [storageKey]);
  useEffect(() => {
    if (q.data?.nextCursor && !cursor) setCursor(q.data.nextCursor);
  }, [q.data, cursor]);
  const messages = useMemo(() => {
    const latest = q.data?.items ?? [];
    const optimistic: ChatMessage[] = queue.map((item) => ({
      id: `queued-${item.clientId}`, senderId: userId, clientId: item.clientId, kind: item.kind, body: item.body,
      replyToId: item.replyToId, createdAt: item.createdAt, deliveredAt: null, readAt: null, deletedAt: null,
      attachments: [], reactions: [],
    }));
    const seen = new Set(latest.map((m) => m.clientId).filter(Boolean));
    return [...older, ...latest, ...optimistic.filter((m) => !seen.has(m.clientId))];
  }, [q.data, older, queue, userId]);

  const persistQueue = (next: Queued[]) => { queueRef.current = next; setQueue(next); if (storageKey) void saveQueue(storageKey, next); };
  const deliver = async (item: Queued): Promise<boolean> => {
    try {
      await api.messages.send({ clientId: item.clientId, body: item.body || null, kind: item.kind, replyToId: item.replyToId, mediaIds: item.mediaIds });
      persistQueue(queueRef.current.filter((x) => x.clientId !== item.clientId));
      await queryClient.invalidateQueries({ queryKey: ['messages'] });
      await queryClient.invalidateQueries({ queryKey: ['overview'] });
      return true;
    } catch (e) {
      if (e instanceof Error && 'code' in e && (e as { code?: string }).code === 'offline') {
        return false;
      }
      const next = queueRef.current.map((x) => x.clientId === item.clientId ? { ...x, error: errorText(e) } : x);
      persistQueue(next);
      setSendError(errorText(e));
      return false;
    }
  };
  const retryQueue = async () => {
    if (offline || !queueRef.current.length) return;
    setSendError(null);
    for (const item of [...queueRef.current]) {
      const ok = await deliver(item);
      if (!ok) break;
    }
  };
  useEffect(() => {
    if (!offline && queue.length) void retryQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, queue.length]);

  // Mark incoming messages delivered and read (server respects the reader's read-receipt preference).
  useEffect(() => {
    const incoming = messages.filter((m) => m.senderId !== userId && !m.id.startsWith('queued-') && !m.deletedAt);
    const unread = incoming.filter((m) => !requestedRead.current.has(m.id));
    const undelivered = incoming.filter((m) => m.deliveredAt === null && !requestedDelivered.current.has(m.id));
    if (undelivered.length) {
      undelivered.forEach((m) => requestedDelivered.current.add(m.id));
      void api.messages.delivered(undelivered.map((m) => m.id)).catch(() => undefined);
    }
    if (unread.length) {
      unread.forEach((m) => requestedRead.current.add(m.id));
      void Promise.all(unread.map((m) => api.messages.read(m.id).catch(() => ({ read: false, shared: false })))).then(() => {
        if (unread.some((m) => m.readAt === null)) void queryClient.invalidateQueries({ queryKey: ['messages'] });
      });
    }
  }, [messages, userId]);

  const loadOlder = async () => {
    if (!cursor || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const page = await api.messages.list(cursor, 30);
      setOlder((prev) => [...page.items, ...prev]);
      setCursor(page.nextCursor);
    } finally { setLoadingOlder(false); }
  };
  const enqueueSend = async () => {
    const body = text.trim();
    if (!body && !media) return;
    const current = queueRef.current.filter((x) => !x.error);
    const item: Queued = {
      clientId: randomUUID(), body, kind: media ? 'photo' : 'text', replyToId: replyTo?.id ?? null,
      mediaIds: media ? [media.id] : [], createdAt: Date.now(),
    };
    persistQueue([...current, item]);
    setText(''); setReplyTo(null); setMedia(null); setSendError(null);
    const ok = await deliver(item);
    if (ok) feedback.light();
  };
  const attachPhoto = async () => {
    if (uploading) return;
    try {
      setUploading(true);
      const picked = await pickPhoto();
      if (picked) setMedia({ id: picked.mediaId, uri: picked.uri });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setUploading(false); }
  };
  const toggleRecord = async () => {
    try {
      if (!recording) {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) { toast({ message: errorText(new Error('permission')), tone: 'error' }); return; }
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
          setMedia({ id: uploaded.id, uri });
          setUploading(false);
          toast({ message: t('connection.chatVoice'), tone: 'success' });
        }
      }
    } catch (e) {
      setRecording(false); setUploading(false);
      toast({ message: errorText(e), tone: 'error' });
    }
  };
  const react = async (reaction: string) => {
    if (!actionMessage) return;
    try {
      await api.messages.react(actionMessage.id, reaction);
      await queryClient.invalidateQueries({ queryKey: ['messages'] });
      feedback.light();
      setActionMessage(null);
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };
  const deleteMessage = async (scope: 'me' | 'everyone') => {
    if (!deleting) return;
    try {
      await api.messages.delete(deleting.id, scope);
      await queryClient.invalidateQueries({ queryKey: ['messages'] });
      setDeleting(null); setActionMessage(null);
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); }
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const mine = item.senderId === userId;
    const queued = item.id.startsWith('queued-');
    const queuedItem = queued ? queue.find((x) => x.clientId === item.clientId) : null;
    const name = mine ? myName : partnerName;
    const role = mine ? myRole : partnerRole;
    const accent = role === 'wife' ? colors.wife : role === 'husband' ? colors.husband : colors.primary;
    const soft = role === 'wife' ? colors.wifeSoft : role === 'husband' ? colors.husbandSoft : colors.primarySoft;
    return (
      <Pressable onLongPress={() => !queued && !item.deletedAt && setActionMessage(item)} delayLongPress={280}
        accessibilityRole="text" accessibilityLabel={`${name}: ${item.deletedAt ? 'Message deleted' : item.body ?? 'Attachment'}`} style={{ marginBottom: space.sm }}>
        <Stack gap={3} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
          <Text variant="caption" muted>{name} · {when(item.createdAt, { hour: '2-digit', minute: '2-digit' })}</Text>
          <View style={[styles.bubble, { backgroundColor: soft, borderColor: colors.border, borderBottomEndRadius: mine ? 6 : radius.lg, borderBottomStartRadius: mine ? radius.lg : 6, maxWidth: '84%' }]}>
            {item.deletedAt ? (
              <Text variant="small" muted style={{ fontStyle: 'italic' }}>{t('connection.chatDeleteAll')}</Text>
            ) : (
              <Stack gap={space.xs}>
                {item.replyToId ? <Row gap={4}><Icon name="return-down-back-outline" size={12} color={colors.textMuted} /><Text variant="caption" muted>{t('connection.chatReply')}</Text></Row> : null}
                {item.subtype && SUBTYPE_META[item.subtype] ? (
                  <Pressable onPress={() => router.push(SUBTYPE_META[item.subtype!]!.route(item.referenceId ?? null) as never)} accessibilityRole="button" accessibilityLabel={SUBTYPE_META[item.subtype]!.label}
                    style={[styles.specialCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon name={SUBTYPE_META[item.subtype]!.icon} size={22} color={accent} />
                    </View>
                    <Stack gap={1} style={{ flex: 1 }}>
                      <Text variant="small" weight="semibold">{SUBTYPE_META[item.subtype]!.label}</Text>
                      <Text variant="caption" muted>{t('connection.tapToOpen')}</Text>
                    </Stack>
                    <Icon name="chevron-forward" size={16} color={colors.textMuted} />
                  </Pressable>
                ) : null}
                {item.attachments.filter((a) => !item.subtype).map((a: MessageAttachment) => (
                  a.kind === 'photo'
                    ? <PrivateImage key={a.id} mediaId={a.mediaId} style={{ width: 210, height: 210, borderRadius: radius.md }} label={t('connection.chatPhoto')} />
                    : <View key={a.id} style={{ width: 220 }}><VoicePlayer mediaId={a.mediaId} durationMs={a.durationMs ?? 0} compact /></View>
                ))}
                {item.body ? <Text style={{ color: colors.text, fontSize: 16, lineHeight: 23 }}>{item.body}</Text> : null}
              </Stack>
            )}
          </View>
          <Row gap={4} wrap>
            {item.reactions.map((r) => <Pill key={`${r.userId}-${r.reaction}`} tone="surfaceMuted" label={`${r.reaction} · ${r.userId === userId ? t('common.you') : partnerName}`} />)}
            {queued ? (
              queuedItem?.error ? (
                <Row gap={4}><Text variant="caption" color={colors.danger}>{queuedItem.error}</Text><Button size="sm" variant="tertiary" label={t('connection.chatRetry')} onPress={() => void retryQueue()} /></Row>
              ) : <Row gap={4}><Icon name="cloud-offline-outline" size={12} color={colors.textMuted} /><Text variant="caption" muted>{t('connection.chatQueued')}</Text></Row>
            ) : mine ? (
              <Row gap={4}>
                <Icon name={item.readAt && q.data?.readReceiptsEnabled ? 'checkmark-done' : item.deliveredAt ? 'checkmark-done-outline' : 'checkmark-outline'} size={13} color={item.readAt && q.data?.readReceiptsEnabled ? colors.primary : colors.textMuted} />
                <Text variant="caption" muted>{item.readAt && q.data?.readReceiptsEnabled ? t('connection.chatRead') : item.deliveredAt ? t('connection.chatDelivered') : t('connection.chatSent')}</Text>
              </Row>
            ) : null}
          </Row>
        </Stack>
      </Pressable>
    );
  };

  const back = () => (router.canGoBack() ? router.back() : router.replace('/connect/chat'));
  const footer = (
    <Stack gap={space.xs}>
      {replyTo ? (
        <Row gap={space.xs} style={[styles.replyBanner, { backgroundColor: colors.surfaceMuted }]}>
          <Icon name="return-down-back-outline" size={14} color={colors.textMuted} />
          <Text variant="caption" muted numberOfLines={1} style={{ flex: 1 }}>{t('connection.chatReplyTo')}: {replyTo.body ?? t('connection.chatPhoto')}</Text>
          <IconButton icon="close" size={28} label={t('connection.chatCancelReply')} onPress={() => setReplyTo(null)} />
        </Row>
      ) : null}
      {media ? (
        <Row gap={space.xs} style={[styles.replyBanner, { backgroundColor: colors.surfaceMuted }]}>
          {media.uri ? <PrivateImage mediaId={media.id} style={{ width: 34, height: 34, borderRadius: 8 }} /> : <Icon name="mic-outline" size={18} color={colors.primaryText} />}
          <Text variant="caption" muted style={{ flex: 1 }}>{t('connection.chatPhoto')}</Text>
          <IconButton icon="close" size={28} label={t('common.clear')} onPress={() => setMedia(null)} />
        </Row>
      ) : null}
      {sendError ? <Text variant="caption" color={colors.danger}>{sendError}</Text> : null}
      {recording ? <Text variant="caption" color={colors.danger}>● Recording… tap the mic to stop</Text> : null}
      <Row gap={space.xs} align="flex-end">
        <IconButton icon="image-outline" label={t('connection.chatAttach')} size={40} variant="tonal" onPress={() => void attachPhoto()} disabled={uploading || offline} />
        <IconButton icon={recording ? 'stop-circle-outline' : 'mic-outline'} label={t('connection.chatVoice')} size={40} variant={recording ? 'primary' : 'tonal'} onPress={() => void toggleRecord()} disabled={uploading || offline} />
        <View style={{ flex: 1 }}>
          <TextField label={t('connection.chatTitle')} placeholder={t('connection.chatPlaceholder')} value={text} onChangeText={setText} multiline maxLength={4000} style={{ minHeight: 42, maxHeight: 110, paddingVertical: 8 }} />
        </View>
        <IconButton icon="send" label={t('connection.chatSend')} size={44} variant="primary" onPress={() => void enqueueSend()} disabled={(!text.trim() && !media) || uploading || recording} />
      </Row>
    </Stack>
  );
  if (!me) return <Loading layout="hero" />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ flex: 1, paddingTop: insets.top + 8 }}>
        <Row style={{ paddingHorizontal: space.md, paddingBottom: space.xs, gap: space.xs }}>
          <IconButton icon="chevron-back" label={t('common.back')} size={42} variant="filled" onPress={back} />
          <Stack gap={0} style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="cardTitle">{partnerName}</Text>
            <Text variant="caption" muted>{t('connection.chatTitle')}</Text>
          </Stack>
          <IconButton icon="images-outline" label={t('connection.galleryTitle')} size={42} variant="filled" onPress={() => router.push('/connect/gallery')} />
          <IconButton icon="search-outline" label={t('connection.chatSearch')} size={42} variant="filled" onPress={() => setSearchOpen(true)} />
        </Row>
        {q.isLoading ? <Loading layout="list" /> : q.isError ? <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} /> : (
          <FlatList
            ref={listRef}
            style={{ flex: 1 }}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={renderMessage}
            contentContainerStyle={{ paddingHorizontal: space.gutter, paddingTop: space.sm, paddingBottom: space.md, flexGrow: 1 }}
            onContentSizeChange={() => { if (!older.length) listRef.current?.scrollToEnd({ animated: !reduceMotion }); }}
            ListHeaderComponent={cursor ? <Button size="sm" variant="tertiary" label={loadingOlder ? t('common.loading') : t('common.continue')} loading={loadingOlder} onPress={() => void loadOlder()} style={{ alignSelf: 'center', marginBottom: space.sm }} /> : undefined}
            ListEmptyComponent={<EmptyState art="mail" title={t('connection.chatEmpty')} body={t('connection.chatEmptyBody')} compact />}
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={0}>
        <View style={{ paddingHorizontal: space.gutter, paddingTop: space.xs, paddingBottom: 18, backgroundColor: colors.background, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>{footer}</View>
      </KeyboardAvoidingView>
      <Sheet visible={Boolean(actionMessage)} title={t('connection.chatReact')} onClose={() => setActionMessage(null)}>
        {actionMessage ? (
          <Stack gap={space.md}>
            <Text variant="small" muted>{actionMessage.body ?? t('connection.chatPhoto')}</Text>
            <Row wrap gap={space.xs}>
              {['heart', 'smile', 'laugh', 'touched', 'thanks', 'hug'].map((r) => <Button key={r} size="sm" variant="secondary" label={r} onPress={() => void react(r)} />)}
            </Row>
            <Row gap={space.xs} wrap>
              <Button size="sm" variant="secondary" icon="return-down-back-outline" label={t('connection.chatReply')} onPress={() => { setReplyTo(actionMessage); setActionMessage(null); }} />
              {actionMessage.reactions.some((r) => r.userId === userId) ? <Button size="sm" variant="outline" label={t('common.clear')} onPress={async () => { await api.messages.removeReaction(actionMessage.id); await queryClient.invalidateQueries({ queryKey: ['messages'] }); setActionMessage(null); }} /> : null}
              <Button size="sm" variant="outline" icon="eye-off-outline" label={t('connection.chatDeleteMe')} onPress={() => { setDeleting(actionMessage); setActionMessage(null); }} />
              {actionMessage.senderId === userId ? <Button size="sm" variant="danger" icon="trash-outline" label={t('connection.chatDeleteAll')} onPress={() => { setDeleting(actionMessage); setActionMessage(null); }} /> : null}
            </Row>
          </Stack>
        ) : null}
      </Sheet>
      <Sheet visible={searchOpen} title={t('connection.chatSearch')} onClose={() => setSearchOpen(false)}>
        <Stack gap={space.sm}>
          <SearchField value={search} onChangeText={setSearch} placeholder={t('connection.chatSearch')} />
          {searchQ.isLoading ? <Loading layout="list" /> : (searchQ.data?.items ?? []).map((m) => (
            <Surface key={m.id} style={{ gap: 2 }}>
              <Text variant="caption" muted>{m.senderId === userId ? myName : partnerName} · {when(m.createdAt)}</Text>
              <Text variant="small">{m.body ?? t('connection.chatPhoto')}</Text>
            </Surface>
          ))}
        </Stack>
      </Sheet>
      <Dialog visible={Boolean(deleting)} title={t('connection.chatDeleteConfirm')} confirmLabel={deleting?.senderId === userId ? t('connection.chatDeleteAll') : t('connection.chatDeleteMe')} destructive onConfirm={() => void deleteMessage(deleting?.senderId === userId ? 'everyone' : 'me')} onClose={() => setDeleting(null)} />
    </View>
  );
}

export function GalleryScreen() {
  const [kind, setKind] = useState<'photo' | 'voice'>('photo');
  const media = useQuery({ queryKey: ['gallery', kind], queryFn: () => api.messages.media(kind) });
  const { colors } = useTheme();
  const width = Math.min(useWindowDimensions().width - space.gutter * 2, 600);
  return (
    <Stack gap={space.md}>
      <Row gap={space.xs}>
        <Button size="sm" variant={kind === 'photo' ? 'primary' : 'secondary'} label={t('connection.galleryPhotos')} onPress={() => setKind('photo')} style={{ flex: 1 }} />
        <Button size="sm" variant={kind === 'voice' ? 'primary' : 'secondary'} label={t('connection.galleryVoice')} onPress={() => setKind('voice')} style={{ flex: 1 }} />
        <Button size="sm" variant="outline" icon="chatbubbles-outline" label={t('connection.chatTitle')} onPress={() => router.push('/connect/chat')} />
      </Row>
      {media.isLoading ? <Loading layout="grid" /> : media.isError ? <ErrorState message={errorText(media.error)} onRetry={() => void media.refetch()} /> : !(media.data?.items.length) ? (
        <EmptyState art="memories" title={t('screens.connect.gallery.emptyTitle')} body={t('screens.connect.gallery.emptyBody')} actionLabel={t('connection.chatTitle')} onAction={() => router.push('/connect/chat')} />
      ) : kind === 'photo' ? (
        <Row wrap gap={space.xs} style={{ justifyContent: 'space-between' }}>
          {media.data!.items.map((item) => (
            <View key={item.id} style={{ width: (width - space.xs) / 2, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceMuted }}>
              <PrivateImage mediaId={item.mediaId} style={{ width: '100%', aspectRatio: 1 }} label={t('connection.chatPhoto')} />
              <Text variant="caption" muted style={{ padding: space.xs }}>{when(item.createdAt, { day: 'numeric', month: 'short' })}</Text>
            </View>
          ))}
        </Row>
      ) : (
        <Stack gap={space.sm}>
          {media.data!.items.map((item) => (
            <Surface key={item.id} style={{ gap: 4 }}>
              <Row gap={space.xs}><Icon name="mic-outline" size={18} color={colors.primaryText} /><Text weight="semibold">{t('connection.chatVoice')}</Text>{item.durationMs ? <Text variant="caption" muted>{Math.round(item.durationMs / 1000)}s</Text> : null}</Row>
              <Text variant="caption" muted>{when(item.createdAt)}</Text>
            </Surface>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

const styles = StyleSheet.create({
  bubble: { borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md, borderWidth: StyleSheet.hairlineWidth * 2 },
  voice: { borderRadius: radius.md, padding: space.xs, alignItems: 'center', flexDirection: 'row', gap: space.xs },
  replyBanner: { borderRadius: radius.md, paddingHorizontal: space.xs, paddingVertical: 4, alignItems: 'center', flexDirection: 'row', gap: space.xs },
  specialCard: { borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.xs, alignItems: 'center', flexDirection: 'row', gap: space.xs, minWidth: 200 },
});
