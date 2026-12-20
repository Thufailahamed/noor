import { motion, radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { AppreciationPrompt, FutureLetter, LoveNote, Stationery } from '@noor-together/types';
import {
  AppreciationArt, Button, CategoryCover, Chip, DateField, Dialog, EmptyState, ErrorState, HugArt, Icon, IconButton, Illustration,
  Loading, Pill, PressableScale, Row, Section, Segmented, Select, Stack, StationeryArt, Surface, Text,
  TextField, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInUp, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { api, errorText, queryClient } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, PrivateImage, clearLocalDraft, loadLocalDraft, pickPhoto, saveLocalDraft, usePeople, when } from './ui';
import { GestureArt, LoveBanner } from './gesture-art';

const useW = () => Math.min(useWindowDimensions().width - space.gutter * 2, 600);

/* ---------------------------------------------------------------------------------------------------------- */
/* Send love & hugs                                                                                           */
/* ---------------------------------------------------------------------------------------------------------- */

export function SendLoveScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback, scheme } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const narrow = width < 370 || fontScale > 1.15;
  const toast = useToast();
  const defs = useQuery({ queryKey: ['interactionDefinitions'], queryFn: api.interactions.definitions, staleTime: 5 * 60_000 });
  const recent = useQuery({ queryKey: ['interactions'], queryFn: api.interactions.list });
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const send = useAction((key: string) => api.interactions.send(key, message.trim() || null), {
    invalidate: [['interactions'], ['overview'], ['homeActions'], ['moodPartner']],
    onDone: () => { setPicked(null); setMessage(''); feedback.success(); toast({ message: t('connection.gestureSent'), tone: 'success' }); },
  });
  const seen = useAction((id: string) => api.interactions.seen(id), { invalidate: [['interactions']] });
  const react = useAction(({ id, reaction }: { id: string; reaction: string }) => api.interactions.react(id, reaction), {
    invalidate: [['interactions']], onDone: () => toast({ message: t('connection.gestureSent'), tone: 'success' }),
  });
  if (defs.isLoading) return <Loading layout="grid" />;
  if (defs.isError) return <ErrorState message={errorText(defs.error)} onRetry={() => void defs.refetch()} />;
  const all = defs.data?.items ?? [];
  const pickedDef = all.find((d) => d.key === picked);
  return (
    <Stack gap={space.lg}>
      <LoveBanner />
      <Section title={t('connection.interactionsTitle')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 12, columnGap: narrow ? '3.9%' : '3.4%' }}>
          {all.map((d) => (
            <PressableScale key={d.key} accessibilityRole="button" accessibilityLabel={d.name}
              onPress={() => { feedback.select(); setPicked(d.key); }}
              style={{ width: narrow ? '48%' : '31%' }}
              contentStyle={[styles.gesture, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[StyleSheet.absoluteFill, { borderRadius: 22, backgroundColor: d.accent, opacity: scheme === 'dark' ? 0.14 : 0.09 }]} />
              <GestureArt kind={d.key} size={80} />
              <View style={{ minHeight: 36, justifyContent: 'center' }}>
                <Text variant="caption" weight="semibold" center style={{ fontSize: 13, lineHeight: 18 }}>{d.name}</Text>
              </View>
            </PressableScale>
          ))}
        </View>
      </Section>
      {(recent.data?.items.length ?? 0) > 0 ? (
        <Section title={t('connection.recentInteractions')}>
          <Stack gap={space.sm}>
            {recent.data!.items.map((x) => {
              const fromMe = x.senderId === me?.user.id;
              const def = all.find((d) => d.key === x.interactionKey);
              return (
                <Surface key={x.id} style={{ gap: space.xs }}>
                  <Row gap={space.sm}>
                    <GestureArt kind={x.interactionKey} size={52} />
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text weight="semibold">{def?.name ?? x.interactionKey}</Text>
                      <Text variant="caption" muted>{fromMe ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} · {when(x.createdAt)}</Text>
                      {x.message ? <Text variant="small">{x.message}</Text> : null}
                    </Stack>
                    {x.deliveryState === 'reacted' ? <Pill tone="accentSoft" icon="heart" label={x.reaction ?? 'loved'} /> : null}
                  </Row>
                  {!fromMe ? (
                    <Row gap={space.xs} wrap>
                      {x.seenAt === null ? <Button size="sm" variant="secondary" label={t('common.saved')} onPress={() => seen.mutate(x.id)} /> : null}
                      {['loved', 'hug_back', 'smile', 'thanks'].map((r) => <Button key={r} size="sm" variant={x.reaction === r ? 'primary' : 'outline'} label={r.replace('_', ' ')} loading={react.isPending} onPress={() => react.mutate({ id: x.id, reaction: r })} />)}
                    </Row>
                  ) : null}
                </Surface>
              );
            })}
          </Stack>
        </Section>
      ) : (
        <EmptyState art="mail" title={t('screens.connect.gestures.emptyTitle')} body={t('screens.connect.gestures.emptyBody')} compact />
      )}
      <Dialog visible={Boolean(pickedDef)} title={pickedDef?.name ?? ''} body={pickedDef?.description} onClose={() => setPicked(null)}>
        {pickedDef ? (
          <Stack gap={space.sm}>
            <View style={{ alignItems: 'center' }}><GestureArt kind={pickedDef.key} size={120} /></View>
            <TextField label={t('connection.hugMessagePlaceholder')} value={message} onChangeText={setMessage} maxLength={500} multiline />
            <Button label={t('connection.sendLoveTitle')} icon="paper-plane-outline" loading={send.isPending} onPress={() => send.mutate(pickedDef.key)} />
          </Stack>
        ) : null}
      </Dialog>
    </Stack>
  );
}

export function HugScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback, reduceMotion } = useTheme();
  const toast = useToast();
  const w = useW();
  const m = useLocalSearchParams<{ variant?: string }>();
  const defs = useQuery({ queryKey: ['interactionDefinitions'], queryFn: api.interactions.definitions, staleTime: 5 * 60_000 });
  const recent = useQuery({ queryKey: ['interactions'], queryFn: api.interactions.list });
  const hugs = (defs.data?.items ?? []).filter((d) => d.key.startsWith('hug-'));
  const [variant, setVariant] = useState(m.variant ?? 'hug-comfort');
  const [message, setMessage] = useState('');
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) { pulse.value = 1; return; }
    pulse.value = withRepeat(withSequence(withTiming(1.03, { duration: 1500 }), withTiming(1, { duration: 1500 })), -1, true);
  }, [pulse, reduceMotion]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const send = useAction((key: string) => api.interactions.send(key, message.trim() || null), {
    invalidate: [['interactions'], ['overview'], ['homeActions']],
    onDone: () => { setMessage(''); feedback.success(); toast({ message: t('connection.hugSent'), tone: 'success' }); },
  });
  const incoming = (recent.data?.items ?? []).filter((x) => x.senderId !== me?.user.id && x.interactionKey.startsWith('hug-'));
  const current = hugs.find((h) => h.key === variant);
  if (defs.isLoading) return <Loading layout="hero" />;
  if (defs.isError) return <ErrorState message={errorText(defs.error)} onRetry={() => void defs.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <View style={[styles.hugStage, { backgroundColor: colors.feature.connect }]}>
        <Animated.View style={style}><HugArt variant={variant} size={Math.min(w, 260)} label={current?.name} /></Animated.View>
        <Text variant="headline" center>{current?.name ?? t('connection.hugTitle')}</Text>
        <Text variant="small" muted center>{current?.description}</Text>
      </View>
      <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
        {hugs.map((h) => (
          <Chip key={h.key} label={h.name} selected={variant === h.key} onPress={() => { feedback.select(); setVariant(h.key); }} />
        ))}
      </Row>
      <TextField label={t('connection.hugMessagePlaceholder')} value={message} onChangeText={setMessage} maxLength={500} multiline />
      <Button label={t('connection.sendHug')} icon="heart-outline" loading={send.isPending} onPress={() => send.mutate(variant)} />
      {incoming.length ? (
        <Section title={t('connection.fromPartner', { name: partnerName })}>
          <Stack gap={space.sm}>
            {incoming.slice(0, 4).map((x) => (
              <Surface key={x.id} style={{ gap: space.xs }}>
                <Row gap={space.sm}>
                  <HugArt variant={x.interactionKey} size={64} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold">{hugs.find((h) => h.key === x.interactionKey)?.name ?? x.interactionKey}</Text>
                    {x.message ? <Text variant="small">{x.message}</Text> : null}
                    <Text variant="caption" muted>{when(x.createdAt)}</Text>
                  </Stack>
                </Row>
                <Button size="sm" variant="secondary" icon="heart-outline" label={t('connection.hugReturn')} loading={send.isPending} onPress={() => { setVariant(x.interactionKey); send.mutate(x.interactionKey); }} />
              </Surface>
            ))}
          </Stack>
        </Section>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Love notes & stationery                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

export function StationeryScreen() {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const [collection, setCollection] = useState<string | null>(null);
  const toggleFav = useAction(async ({ key, on }: { key: string; on: boolean }) => { if (on) await api.letters.unfavoriteStationery(key); else await api.letters.favoriteStationery(key); }, {
    invalidate: [['stationery']], onDone: () => { feedback.light(); toast({ message: t('connection.designSaved'), tone: 'success' }); },
  });
  const w = useW();
  if (stationery.isLoading) return <Loading layout="grid" />;
  if (stationery.isError) return <ErrorState message={errorText(stationery.error)} onRetry={() => void stationery.refetch()} />;
  const items = stationery.data?.items ?? [];
  const collections = [...new Set(items.map((s) => s.collection))];
  const shown = items.filter((s) => !collection || s.collection === collection);
  return (
    <Stack gap={space.md}>
      <Text variant="small" muted>{t('connection.stationeryStudioHint')}</Text>
      <Row wrap gap={space.xs}>
        <Chip label={t('connection.dateIdeasAll')} selected={!collection} onPress={() => setCollection(null)} />
        {collections.map((c) => <Chip key={c} label={c} selected={collection === c} onPress={() => setCollection(collection === c ? null : c)} />)}
      </Row>
      <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
        {shown.map((s) => (
          <View key={s.key} style={{ width: '47.5%', gap: space.xs }}>
            <PressableScale accessibilityRole="button" accessibilityLabel={s.name} onPress={() => router.push(`/connect/note-composer?stationery=${s.key}`)}>
              <Stack gap={space.xs}>
                <StationeryArt stationeryKey={s.key} variant="paper" width={w / 2 - 6} height={104} />
                <Text variant="small" weight="semibold" numberOfLines={1}>{s.name}</Text>
                <Text variant="caption" muted numberOfLines={1}>{s.collection}</Text>
              </Stack>
            </PressableScale>
            <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
              <Button size="sm" variant="tertiary" icon={s.favorite ? 'heart' : 'heart-outline'} label={s.favorite ? t('connection.designSaved') : t('connection.saveDesign')} loading={toggleFav.isPending} onPress={() => toggleFav.mutate({ key: s.key, on: Boolean(s.favorite) })} />
            </Row>
          </View>
        ))}
      </Row>
    </Stack>
  );
}

export function NoteComposerScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const params = useLocalSearchParams<{ id?: string; stationery?: string; replyTo?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const w = useW();
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const existing = useQuery({ queryKey: ['note', params.id], queryFn: () => api.letters.note(params.id!), enabled: Boolean(params.id) });
  const [noteId, setNoteId] = useState<string | null>(params.id ?? null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stationeryKey, setStationeryKey] = useState(params.stationery ?? 'classic-romance');
  const [media, setMedia] = useState<{ id: string; uri: string } | null>(null);
  const [replyTo, setReplyTo] = useState<string | null>(params.replyTo ?? null);
  const [uploading, setUploading] = useState(false);
  const [signature, setSignature] = useState('');
  const [fontKey, setFontKey] = useState<'display' | 'body' | 'serif' | 'hand'>('display');
  const [borderKey, setBorderKey] = useState<string | null>(null);
  const [floralKey, setFloralKey] = useState<string | null>(null);
  const [stickerKey, setStickerKey] = useState<string | null>(null);
  const [paperColor, setPaperColor] = useState<string | null>(null);
  const loaded = useRef(false);
  const localDraftKey = `noor-together.note-draft.${me?.user.id ?? 'anon'}.${params.id ?? params.replyTo ?? 'new'}`;
  const localLoaded = useRef(false);
  useEffect(() => {
    if (params.id || localLoaded.current) return;
    localLoaded.current = true;
    void loadLocalDraft<{ title?: string; body?: string; stationeryKey?: string; signature?: string }>(localDraftKey).then((d) => {
      if (!d) return;
      if (d.title) setTitle(d.title); if (d.body) setBody(d.body); if (d.stationeryKey) setStationeryKey(d.stationeryKey); if (d.signature) setSignature(d.signature);
    });
  }, [params.id, localDraftKey]);
  useEffect(() => {
    if (params.id || loaded.current) return;
    if (body || title || signature) void saveLocalDraft(localDraftKey, { title, body, stationeryKey, signature });
  }, [params.id, body, title, stationeryKey, signature, localDraftKey]);
  useEffect(() => {
    if (loaded.current || !existing.data) return;
    loaded.current = true;
    setTitle(existing.data.note.title ?? '');
    setBody(existing.data.note.body);
    setStationeryKey(existing.data.note.stationeryKey ?? 'classic-romance');
    setMedia(existing.data.note.mediaId ? { id: existing.data.note.mediaId, uri: '' } : null);
    setReplyTo(existing.data.note.replyToId ?? null);
    setSignature(existing.data.note.signature ?? '');
    const c = existing.data.note.customizations;
    if (c) { if (c.fontKey === 'display' || c.fontKey === 'body' || c.fontKey === 'serif' || c.fontKey === 'hand') setFontKey(c.fontKey); setBorderKey(c.borderKey ?? null); setFloralKey(c.floralKey ?? null); setStickerKey(c.stickerKey ?? null); setPaperColor(c.paperColor ?? null); }
  }, [existing.data]);
  const items = stationery.data?.items ?? [];
  const chosen = items.find((s) => s.key === stationeryKey);
  const customizations = { fontKey, borderKey, floralKey, stickerKey, paperColor, animation: chosen?.animation ?? null };
  const saveDraft = useAction(async (goPreview: boolean) => {
    const payload = { title: title.trim() || null, body: body.trim(), stationeryKey, mediaId: media?.id ?? null, replyToId: replyTo, signature: signature.trim() || null, customizations, draft: true };
    const saved = noteId ? await api.letters.updateNote(noteId, payload) : await api.letters.createNote(payload);
    setNoteId(saved.id);
    if (goPreview) router.push(`/connect/letter-preview?note=${saved.id}`);
    return saved;
  }, {
    invalidate: [['letters'], ['overview']],
    onDone: (saved) => { if (saved) { feedback.light(); toast({ message: t('connection.savedDraft'), tone: 'success' }); } },
  });
  const send = useAction(async () => {
    const payload = { title: title.trim() || null, body: body.trim(), stationeryKey, mediaId: media?.id ?? null, replyToId: replyTo, signature: signature.trim() || null, customizations, draft: true };
    const saved = noteId ? await api.letters.updateNote(noteId, payload) : await api.letters.createNote(payload);
    await api.letters.sendNote(saved.id);
    return saved;
  }, {
    invalidate: [['letters'], ['overview'], ['timeline']],
    onDone: () => { void clearLocalDraft(localDraftKey); feedback.success(); toast({ message: t('connection.sentLetters'), tone: 'success' }); router.replace('/connect/letters'); },
  });
  const attach = async () => {
    try {
      setUploading(true);
      const picked = await pickPhoto();
      if (picked) setMedia({ id: picked.mediaId, uri: picked.uri });
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setUploading(false); }
  };
  return (
    <Stack gap={space.md}>
      <Surface style={{ backgroundColor: chosen?.background ?? colors.surface, borderColor: chosen?.accent ?? colors.border }} padded={false}>
        <Stack gap={space.sm} style={{ padding: space.md }}>
          <Row gap={space.xs} align="flex-start">
            <View style={{ flex: 1 }}>
              <TextField label={t('connection.letterTitle')} value={title} onChangeText={setTitle} maxLength={120} placeholder={t('connection.newLetter')} />
            </View>
          </Row>
          <TextField label={t('connection.letterBody')} value={body} onChangeText={setBody} multiline maxLength={6000} style={{ minHeight: 170, fontSize: 18, lineHeight: 28 }} placeholder={t('connect.answerPlaceholder')} />
          {media ? (
            <Row gap={space.sm}>
              {media.uri ? <PrivateImage mediaId={media.id} style={{ width: 72, height: 72, borderRadius: radius.md }} /> : <View style={{ width: 72, height: 72, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }} />}
              <Button size="sm" variant="tertiary" icon="close-outline" label={t('common.clear')} onPress={() => setMedia(null)} />
            </Row>
          ) : null}
        </Stack>
      </Surface>
      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon="image-outline" label={t('connection.chatAttach')} loading={uploading} onPress={() => void attach()} />
        <Button size="sm" variant="tertiary" icon="color-palette-outline" label={t('connection.chooseStationery')} onPress={() => router.push('/connect/stationery')} />
        {replyTo ? <Pill tone="surfaceMuted" icon="return-down-back-outline" label={t('connection.replyLetter')} /> : null}
      </Row>
      <Section title={t('connection.selectedStationery')}>
        <Row gap={space.sm} style={[styles.statRow, { backgroundColor: colors.surfaceMuted }]}>
          <StationeryArt stationeryKey={stationeryKey} variant="envelope" width={106} height={110} />
          <Stack gap={2} style={{ flex: 1 }}>
            <Text weight="semibold">{chosen?.name ?? stationeryKey}</Text>
            <Text variant="caption" muted>{chosen?.collection}</Text>
            <Text variant="caption" muted numberOfLines={2}>{t('connection.letterTo', { name: partnerName })}</Text>
          </Stack>
          <StationeryArt stationeryKey={stationeryKey} variant="paper" width={Math.min(120, w * 0.3)} height={84} />
        </Row>
      </Section>
      <Section title={t('connection.livePreview')}>
        <Stack gap={space.xs} style={{ alignItems: 'center' }}>
          <StationeryArt stationeryKey={stationeryKey} variant="paper" width={w} height={92} customization={{ paperColor, borderKey, floralKey, stickerKey }} />
          <Text variant="caption" muted>{chosen?.name ?? stationeryKey} · {chosen?.collection}</Text>
        </Stack>
        <Row wrap gap={space.xs}>
          <Chip label={t('connection.paperTexture') + ': ' + (chosen?.textureKey ?? 'plain')} selected onPress={() => undefined} />
          {[['display', 'connection.fontDisplay'], ['body', 'connection.fontBody'], ['serif', 'connection.fontSerif'], ['hand', 'connection.fontHand']].map(([key, label]) => (
            <Chip key={key} label={t(label as never)} selected={fontKey === key} onPress={() => setFontKey(key as never)} />
          ))}
        </Row>
        <Row wrap gap={space.xs}>
          {['double-rule', 'gold-frame', 'star-border', 'vine-edge', 'wave-line'].map((b) => (
            <Chip key={b} label={b.replace('-', ' ')} selected={borderKey === b} onPress={() => setBorderKey(borderKey === b ? null : b)} />
          ))}
        </Row>
        <Row wrap gap={space.xs}>
          {['rose-sprig', 'blossom-branch', 'laurel', 'crescent-moon'].map((f) => (
            <Chip key={f} label={f.replace('-', ' ')} selected={floralKey === f} onPress={() => setFloralKey(floralKey === f ? null : f)} />
          ))}
          {['wax-seal', 'small-heart', 'gold-star'].map((st) => (
            <Chip key={st} label={st.replace('-', ' ')} selected={stickerKey === st} onPress={() => setStickerKey(stickerKey === st ? null : st)} />
          ))}
        </Row>
        <Row wrap gap={space.xs}>
          {['#FFF9F3', '#FFF7FA', '#F4FAFC', '#F7FBF2', '#FDFBF5'].map((c) => (
            <PressableScale key={c} accessibilityRole="button" accessibilityLabel={`Paper ${c}`} onPress={() => setPaperColor(paperColor === c ? null : c)} style={[styles.paperSwatch, { backgroundColor: c, borderColor: paperColor === c ? colors.primary : colors.border }]} />
          ))}
        </Row>
        <TextField label={t('connection.signature')} placeholder={t('connection.signaturePlaceholder')} value={signature} onChangeText={setSignature} maxLength={80} />
        <Button size="sm" variant="secondary" icon="heart-outline" label={t('connection.saveDesign')} onPress={async () => { try { await api.letters.favoriteStationery(stationeryKey); await queryClient.invalidateQueries({ queryKey: ['stationery'] }); feedback.light(); toast({ message: t('connection.designSaved'), tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
      </Section>
      <Row gap={space.xs}>
        <Button variant="secondary" label={t('connection.saveLetterDraft')} loading={saveDraft.isPending} disabled={!body.trim()} onPress={() => saveDraft.mutate(false)} style={{ flex: 1 }} />
        <Button variant="outline" label={t('connection.previewLetter')} disabled={!body.trim()} onPress={() => saveDraft.mutate(true)} style={{ flex: 1 }} />
      </Row>
      <Button label={t('connection.sendLetter')} icon="paper-plane-outline" loading={send.isPending} disabled={!body.trim()} onPress={() => send.mutate(undefined)} />
    </Stack>
  );
}

function LetterPaper({ note, stationery }: { note: LoveNote; stationery?: Stationery | null }) {
  const w = useW();
  const { colors } = useTheme();
  const ink = stationery?.ink ?? colors.text;
  const c = note.customizations ?? {};
  const bg = c.paperColor ?? stationery?.background ?? colors.surface;
  const hand = c.fontKey === 'hand';
  return (
    <View style={[styles.letterPaper, { backgroundColor: bg, borderColor: stationery?.accent ?? colors.border }]}>
      <StationeryArt stationeryKey={note.stationeryKey} variant="paper" width={w - 32} height={64} customization={{ paperColor: c.paperColor, borderKey: c.borderKey, floralKey: c.floralKey, stickerKey: c.stickerKey }} />
      <Stack gap={space.sm} style={{ padding: space.md }}>
        {note.title ? <Text variant="display" color={ink} style={{ fontSize: 28, lineHeight: 34 }}>{note.title}</Text> : null}
        <Text style={[styles.letterBody, { color: ink, fontFamily: hand ? 'CormorantGaramond_600SemiBold' : undefined, fontStyle: hand ? 'italic' : 'normal' }]}>{note.body}</Text>
        {note.mediaId ? <PrivateImage mediaId={note.mediaId} style={{ width: '100%', height: 180, borderRadius: radius.lg }} label="Letter photo" /> : null}
        {note.signature ? <Text variant="display" color={ink} style={{ fontSize: 24, lineHeight: 30, textAlign: 'right' }}>{note.signature}</Text> : null}
        <Text variant="caption" color={ink} style={{ opacity: 0.7 }}>{formatDate(note.createdAt, { day: 'numeric', month: 'long', year: 'numeric' })}</Text>
      </Stack>
    </View>
  );
}

export function LetterPreviewScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const params = useLocalSearchParams<{ note?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['note', params.note], queryFn: () => api.letters.note(params.note!), enabled: Boolean(params.note) });
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const send = useAction((id: string) => api.letters.sendNote(id), {
    invalidate: [['letters'], ['overview'], ['timeline']], onDone: () => { feedback.success(); toast({ message: t('connection.sentLetters'), tone: 'success' }); router.replace('/connect/letters'); },
  });
  if (!params.note) return <EmptyState art="mail" title={t('screens.connect.letter-preview.title')} actionLabel={t('connection.writeLetter')} onAction={() => router.push('/connect/note-composer')} />;
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const note = q.data.note;
  const stat = q.data.stationery ?? stationery.data?.items.find((s) => s.key === note.stationeryKey) ?? null;
  return (
    <Stack gap={space.lg}>
      <LetterPaper note={note} stationery={stat} />
      {note.status === 'draft' ? (
        <>
          <Text variant="caption" muted center>{t('connection.letterTo', { name: partnerName })}</Text>
          <Row gap={space.xs}>
            <Button variant="secondary" label={t('connection.editLetter')} icon="create-outline" onPress={() => router.push(`/connect/note-composer?id=${note.id}`)} style={{ flex: 1 }} />
            <Button label={t('connection.sendLetter')} icon="paper-plane-outline" loading={send.isPending} onPress={() => send.mutate(note.id)} style={{ flex: 1 }} />
          </Row>
        </>
      ) : (
        <Button variant="secondary" label={t('screens.connect.letters.title')} onPress={() => router.push('/connect/letters')} />
      )}
    </Stack>
  );
}

export function ReceivedLetterScreen() {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const params = useLocalSearchParams<{ note?: string; future?: string }>();
  const { colors, feedback, reduceMotion } = useTheme();
  const toast = useToast();
  const w = useW();
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const noteQ = useQuery({ queryKey: ['note', params.note], queryFn: () => api.letters.note(params.note!), enabled: Boolean(params.note) });
  const futureQ = useQuery({ queryKey: ['futureLetter', params.future], queryFn: () => api.letters.futureLetter(params.future!), enabled: Boolean(params.future) });
  const [opened, setOpened] = useState(false);
  const [futureOpened, setFutureOpened] = useState(false);
  const envelopePulse = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    envelopePulse.value = withRepeat(withSequence(withTiming(1.02, { duration: 1300 }), withTiming(1, { duration: 1300 })), -1, true);
  }, [envelopePulse, reduceMotion]);
  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: envelopePulse.value }] }));
  const openNote = useAction((id: string) => api.letters.openNote(id), { invalidate: [['letters'], ['overview']], onDone: () => { setOpened(true); feedback.success(); } });
  const react = useAction(({ id, reaction }: { id: string; reaction: string }) => api.letters.reactNote(id, reaction), { invalidate: [['letters'], ['note']], onDone: () => feedback.light() });
  const saveMemory = useAction((id: string) => api.connection.saveMemory({ sourceType: 'love_note', sourceId: id, title: 'A letter from my spouse' }), { invalidate: [['memories'], ['timeline']], onDone: () => toast({ message: t('connection.memorySaved'), tone: 'success' }) });
  const openFuture = useAction((id: string) => api.letters.openFutureLetter(id), { invalidate: [['futureLetters'], ['timeCapsules']], onDone: () => { setFutureOpened(true); feedback.success(); } });
  if (params.future) {
    if (futureQ.isLoading) return <Loading layout="hero" />;
    if (futureQ.isError || !futureQ.data) return <EmptyState art="secure" title={t('connection.upcomingLetters')} body={t('screens.connect.time-capsules.emptyBody')} actionLabel={t('connection.timeCapsules')} onAction={() => router.push('/connect/time-capsules')} />;
    const letter = futureQ.data;
    if (letter.status !== 'delivered') return <EmptyState art="waiting" title={t('connection.upcomingLetters')} body={t('connection.upcomingLocked', { date: letter.deliverOn ?? formatDate(letter.deliverAt) })} actionLabel={t('connection.timeCapsules')} onAction={() => router.push('/connect/time-capsules')} />;
    const stat = stationery.data?.items.find((s) => s.key === letter.stationeryKey) ?? null;
    const isMine = letter.authorId === me?.user.id;
    if (isMine) return <Stack gap={space.md}><LetterPaper note={{ id: letter.id, authorId: letter.authorId, title: letter.title, body: letter.body, kind: 'note', stationeryKey: letter.stationeryKey, mediaId: letter.mediaId, status: 'delivered', readAt: null, deliveredAt: letter.deliveredAt, openedAt: letter.openedAt, replyToId: null, createdAt: letter.createdAt, updatedAt: letter.updatedAt }} stationery={stat} /></Stack>;
    if (!futureOpened && letter.openedAt === null) {
      return (
        <Stack gap={space.lg} style={{ alignItems: 'stretch' }}>
          <Animated.View style={pulseStyle}><StationeryArt stationeryKey={letter.stationeryKey} variant="envelope" width={w} height={210} label={t('connection.envelopeNote')} /></Animated.View>
          <Text variant="headline" center>{t('connection.envelopeNote')}</Text>
          <Text variant="small" muted center>{t('connection.upcomingLocked', { date: letter.deliverOn ?? formatDate(letter.deliveredAt ?? letter.deliverAt) })}</Text>
          <Button label={t('connection.openEnvelope')} icon="mail-open-outline" loading={openFuture.isPending} onPress={() => openFuture.mutate(letter.id)} />
        </Stack>
      );
    }
    return (
      <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(motion.large)}>
        <Stack gap={space.md}>
          <LetterPaper note={{ id: letter.id, authorId: letter.authorId, title: letter.title, body: letter.body, kind: 'note', stationeryKey: letter.stationeryKey, mediaId: letter.mediaId, status: 'delivered', readAt: null, deliveredAt: letter.deliveredAt, openedAt: letter.openedAt, replyToId: null, createdAt: letter.createdAt, updatedAt: letter.updatedAt }} stationery={stat} />
          <Button variant="secondary" label={t('connection.replyLetter')} icon="create-outline" onPress={() => router.push('/connect/note-composer')} />
        </Stack>
      </Animated.View>
    );
  }
  if (!params.note) return <EmptyState art="mail" title={t('screens.connect.received-letter.emptyTitle')} actionLabel={t('connection.writeLetter')} onAction={() => router.push('/connect/note-composer')} />;
  if (noteQ.isLoading) return <Loading layout="hero" />;
  if (noteQ.isError || !noteQ.data) return <ErrorState message={errorText(noteQ.error)} onRetry={() => void noteQ.refetch()} />;
  const note = noteQ.data.note;
  const stat = noteQ.data.stationery ?? stationery.data?.items.find((s) => s.key === note.stationeryKey) ?? null;
  const mine = note.authorId === me?.user.id;
  const isOpened = opened || note.openedAt !== null || mine;
  if (!isOpened) {
    return (
      <Stack gap={space.lg}>
        <Animated.View style={pulseStyle}><StationeryArt stationeryKey={note.stationeryKey} variant="envelope" width={w} height={210} label={t('connection.envelopeNote')} /></Animated.View>
        <Stack gap={4}>
          <Text variant="headline" center>{t('connection.envelopeNote')}</Text>
          <Text variant="small" muted center>{t('connection.tapToOpen')}</Text>
        </Stack>
        <Button label={t('connection.openEnvelope')} icon="mail-open-outline" loading={openNote.isPending} onPress={() => openNote.mutate(note.id)} />
      </Stack>
    );
  }
  const reaction = note.reactions?.find((r) => r.userId === me?.user.id)?.reaction;
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(motion.large)}>
      <Stack gap={space.lg}>
        <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
          <PersonLabel name={mine ? myName : partnerName} role={mine ? myRole : partnerRole} caption={mine ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} size={28} />
          <Text variant="caption" muted>{when(note.createdAt)}</Text>
        </Row>
        <LetterPaper note={note} stationery={stat} />
        {!mine ? (
          <Stack gap={space.xs}>
            <Text variant="small" weight="semibold" muted>{t('connection.reactionPrompt')}</Text>
            <Row wrap gap={space.xs}>
              {['heart', 'smile', 'touched', 'hug', 'thanks', 'wow', 'saved'].map((r) => (
                <Chip key={r} label={r === 'saved' ? t('connection.keepLetter') : r} selected={reaction === r} onPress={() => react.mutate({ id: note.id, reaction: r })} />
              ))}
            </Row>
          </Stack>
        ) : null}
        <Row gap={space.xs}>
          <Button variant="secondary" icon="create-outline" label={t('connection.replyLetter')} onPress={() => router.push(`/connect/note-composer?replyTo=${note.id}`)} style={{ flex: 1 }} />
          {!mine ? <Button variant="outline" icon="bookmark-outline" label={t('connection.saveMemory')} loading={saveMemory.isPending} onPress={() => saveMemory.mutate(note.id)} style={{ flex: 1 }} /> : null}
        </Row>
      </Stack>
    </Animated.View>
  );
}

export function LetterCollectionScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors } = useTheme();
  const [tab, setTab] = useState<'inbox' | 'sent' | 'drafts' | 'saved'>('inbox');
  const notes = useQuery({ queryKey: ['letters', tab], queryFn: () => api.letters.notes({ box: tab }) });
  const w = useW();
  const titles: Record<typeof tab, string> = { inbox: t('connection.receivedLetters'), sent: t('connection.sentLetters'), drafts: t('connection.draftLetters'), saved: t('connection.savedLetters') };
  return (
    <Stack gap={space.md}>
      <Row gap={space.xs}>
        <Button size="sm" icon="create-outline" label={t('connection.writeLetter')} onPress={() => router.push('/connect/note-composer')} style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon="hourglass-outline" label={t('connection.timeCapsules')} onPress={() => router.push('/connect/time-capsules')} style={{ flex: 1 }} />
      </Row>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'inbox', label: t('connection.receivedLetters') }, { value: 'sent', label: t('connection.sentLetters') }, { value: 'drafts', label: t('connection.draftLetters') }, { value: 'saved', label: t('connection.savedLetters') }]} />
      {notes.isLoading ? <Loading layout="cards" /> : notes.isError ? <ErrorState message={errorText(notes.error)} onRetry={() => void notes.refetch()} /> : !notes.data?.items.length ? (
        <EmptyState art="mail" title={t('connection.noLettersYet')} body={t('connection.noLettersBody')} actionLabel={t('connection.writeLetter')} onAction={() => router.push('/connect/note-composer')} />
      ) : (
        <Stack gap={space.sm}>
          {notes.data.items.map((n) => {
            const unopened = tab === 'inbox' && n.openedAt === null && n.authorId !== me?.user.id;
            return (
              <PressableScale key={n.id} accessibilityRole="button" accessibilityLabel={n.title ?? n.body.slice(0, 40)} onPress={() => router.push(tab === 'drafts' ? `/connect/letter-preview?note=${n.id}` : `/connect/received-letter?note=${n.id}`)}>
                <Surface style={{ gap: space.xs }}>
                  <Row gap={space.sm}>
                    <StationeryArt stationeryKey={n.stationeryKey} variant="envelope" width={86} height={84} />
                    <Stack gap={3} style={{ flex: 1 }}>
                      <Row gap={space.xs} wrap>
                        <Text weight="semibold" numberOfLines={1} style={{ flexShrink: 1 }}>{n.title || t('connection.newLetter')}</Text>
                        {unopened ? <Pill tone="accentSoft" icon="mail-unread-outline" label={t('connection.envelopeNote')} /> : null}
                        {n.status === 'draft' ? <Pill tone="surfaceMuted" icon="create-outline" label={t('connection.draft')} /> : null}
                        {n.reactions?.some((r) => r.reaction === 'saved') ? <Pill tone="rewardSoft" icon="bookmark" label={t('connection.savedLetters')} /> : null}
                      </Row>
                      <Text variant="small" muted numberOfLines={2}>{n.body}</Text>
                      <Text variant="caption" muted>{n.authorId === me?.user.id ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} · {when(n.createdAt)}</Text>
                    </Stack>
                    <Icon name="chevron-forward" size={17} color={colors.textMuted} />
                  </Row>
                </Surface>
              </PressableScale>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Appreciation                                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

function promptCategoryLabel(cat: string) {
  const map: Record<string, string> = {
    today: 'Something you did today', quality: 'A quality I admire in you', memory: 'A memory I am grateful for',
    noticed: 'A little thing I noticed', thankful: 'Something I want to thank you for', support: 'A way you supported me',
  };
  return map[cat] ?? cat;
}

export function AppreciationComposerScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const w = useW();
  const prompts = useQuery({ queryKey: ['appreciationPrompts'], queryFn: api.interactions.prompts, staleTime: 5 * 60_000 });
  const [category, setCategory] = useState<string | null>(null);
  const [promptKey, setPromptKey] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [cardKey, setCardKey] = useState('classic');
  const list = prompts.data?.items ?? [];
  const categories = [...new Set(list.map((p) => p.category))];
  const activeCategory = category ?? categories[0] ?? null;
  const shown = list.filter((p) => p.category === activeCategory);
  const activePrompt = list.find((p) => p.key === promptKey);
  const send = useAction(() => api.interactions.appreciate({ promptKey, body: body.trim(), cardKey }), {
    invalidate: [['appreciations'], ['overview'], ['timeline']],
    onDone: () => { feedback.success(); toast({ message: t('connection.appreciationSent'), tone: 'success' }); router.replace('/connect/appreciations'); },
  });
  if (prompts.isLoading) return <Loading layout="cards" />;
  if (prompts.isError) return <ErrorState message={errorText(prompts.error)} onRetry={() => void prompts.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <AppreciationArt width={w} height={96} />
      <Section title={t('connection.appreciationPrompt')}>
        <Row wrap gap={space.xs}>
          {categories.map((c) => <Chip key={c} label={promptCategoryLabel(c)} selected={activeCategory === c} onPress={() => { setCategory(c); setPromptKey(null); }} />)}
        </Row>
        <Stack gap={space.xs}>
          {shown.map((p) => (
            <PressableScale key={p.key} accessibilityRole="radio" accessibilityState={{ checked: promptKey === p.key }} accessibilityLabel={p.text} onPress={() => { feedback.select(); setPromptKey(promptKey === p.key ? null : p.key); }}>
              <View style={[styles.prompt, { backgroundColor: promptKey === p.key ? colors.primarySoft : colors.surface, borderColor: promptKey === p.key ? colors.primary : colors.border }]}>
                <Text variant="small" weight={promptKey === p.key ? 'semibold' : 'medium'}>{p.text}</Text>
              </View>
            </PressableScale>
          ))}
        </Stack>
      </Section>
      <TextField label={t('connection.appreciationPlaceholder')} value={body} onChangeText={setBody} multiline maxLength={3000} style={{ minHeight: 120 }} />
      <Section title={t('connection.appreciationCard')}>
        <Row gap={space.sm}>
          {['classic', 'gold', 'blush'].map((c) => (
            <Chip key={c} label={c} selected={cardKey === c} onPress={() => setCardKey(c)} />
          ))}
        </Row>
      </Section>
      <Button label={t('connection.sendAppreciation')} icon="flower-outline" loading={send.isPending} disabled={!body.trim()} onPress={() => send.mutate(undefined)} />
      <Text variant="caption" muted center>{t('connection.letterTo', { name: partnerName })}{activePrompt ? ` · ${activePrompt.text}` : ''}</Text>
    </Stack>
  );
}

export function AppreciationHistoryScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams<{ wall?: string }>();
  const w = useW();
  const [view, setView] = useState<'wall' | 'timeline'>(params.wall === '1' ? 'wall' : 'wall');
  const q = useQuery({ queryKey: ['appreciations'], queryFn: api.interactions.appreciations });
  const save = useAction((id: string) => api.interactions.saveAppreciation(id), {
    invalidate: [['appreciations'], ['memories']], onDone: () => { feedback.success(); toast({ message: t('connection.appreciationSaved'), tone: 'success' }); },
  });
  const pin = useAction(({ id, pinned }: { id: string; pinned: boolean }) => api.interactions.pinAppreciation(id, pinned), {
    invalidate: [['appreciations'], ['homeActions']], onDone: () => { feedback.light(); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (q.isLoading) return <Loading layout="list" />;
  if (q.isError) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const items = q.data?.items ?? [];
  const pinned = items.filter((a) => a.pinnedAt);
  return (
    <Stack gap={space.md}>
      <AppreciationArt width={w} height={82} />
      <Row gap={space.xs}>
        <Button size="sm" icon="flower-outline" label={t('connection.sendAppreciation')} onPress={() => router.push('/connect/appreciation')} style={{ flex: 1 }} />
        <Button size="sm" variant="secondary" icon="bookmark-outline" label={t('connection.timelineFavorites')} onPress={() => router.push('/connect/timeline')} style={{ flex: 1 }} />
      </Row>
      <Segmented value={view} onChange={setView} options={[{ value: 'wall', label: t('connection.appreciationWall') }, { value: 'timeline', label: t('connection.timelineTitle') }]} />
      {!items.length ? <EmptyState art="celebrate" title={t('screens.connect.appreciations.emptyTitle')} body={t('screens.connect.appreciations.emptyBody')} actionLabel={t('connection.sendAppreciation')} onAction={() => router.push('/connect/appreciation')} /> : view === 'wall' ? (
        <>
          {!pinned.length ? <Text variant="small" muted center>{t('connection.appreciationEmptyWall')}</Text> : null}
          <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
            {items.map((a, idx) => {
              const mine = a.authorId === me?.user.id;
              const bg = mine ? colors.surface : [colors.rewardSoft, colors.accentSoft, colors.feature.connect][idx % 3]!;
              return (
                <Surface key={a.id} style={{ width: '48%', backgroundColor: bg, gap: space.xs, transform: [{ rotate: idx % 2 ? '0.8deg' : '-0.8deg' }] }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <PersonLabel name={mine ? t('common.you') : partnerName} size={22} />
                    {a.pinnedAt ? <Icon name="pin" size={15} color={colors.reward} /> : null}
                  </Row>
                  <Text style={{ fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 19, lineHeight: 24 }}>{a.body}</Text>
                  <Text variant="caption" muted>{when(a.createdAt, { day: 'numeric', month: 'short' })}</Text>
                  <Row gap={space.xs} wrap>
                    <Button size="sm" variant="tertiary" icon={a.pinnedAt ? 'pin-outline' : 'pin'} label={a.pinnedAt ? t('connection.appreciationUnpin') : t('connection.appreciationPin')} loading={pin.isPending} onPress={() => pin.mutate({ id: a.id, pinned: !a.pinnedAt })} />
                    {!mine && !a.savedByRecipientAt ? <Button size="sm" variant="tertiary" icon="bookmark-outline" label={t('connection.keepLetter')} loading={save.isPending} onPress={() => save.mutate(a.id)} /> : null}
                    <Button size="sm" variant="tertiary" icon="chatbubbles-outline" label={t('connection.shareInChat')} onPress={async () => { try { await api.messages.send({ subtype: 'appreciation', referenceId: a.id, body: a.body }); void queryClient.invalidateQueries({ queryKey: ['messages'] }); toast({ message: t('connection.gestureSent'), tone: 'success' }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} />
                  </Row>
                </Surface>
              );
            })}
          </Row>
          <Text variant="caption" muted center>{t('connection.appreciationWallNote')}</Text>
        </>
      ) : (
        <Stack gap={space.sm}>
          {items.map((a) => {
            const mine = a.authorId === me?.user.id;
            return (
              <Surface key={a.id} style={{ gap: space.sm, backgroundColor: mine ? colors.surface : colors.rewardSoft, borderColor: colors.border }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <PersonLabel name={mine ? t('common.you') : partnerName} size={26} />
                  <Text variant="caption" muted>{when(a.createdAt)}</Text>
                </Row>
                <Text style={{ fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 22, lineHeight: 28 }}>{a.body}</Text>
                <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
                  <Row gap={space.xs} wrap>
                    {a.pinnedAt ? <Pill tone="rewardSoft" icon="pin" label={t('connection.appreciationPinned')} /> : null}
                    {a.savedByRecipientAt ? <Pill tone="rewardSoft" icon="bookmark" label={t('connection.savedLetters')} /> : null}
                  </Row>
                  <Row gap={space.xs}>
                    <Button size="sm" variant="tertiary" icon={a.pinnedAt ? 'pin-outline' : 'pin'} label={a.pinnedAt ? t('connection.appreciationUnpin') : t('connection.appreciationPin')} loading={pin.isPending} onPress={() => pin.mutate({ id: a.id, pinned: !a.pinnedAt })} />
                    {!mine && !a.savedByRecipientAt ? <Button size="sm" variant="secondary" icon="bookmark-outline" label={t('connection.keepLetter')} loading={save.isPending} onPress={() => save.mutate(a.id)} /> : null}
                  </Row>
                </Row>
              </Surface>
            );
          })}
        </Stack>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Future letters / time capsules                                                                             */
/* ---------------------------------------------------------------------------------------------------------- */

const zones = ['UTC', 'Africa/Cairo', 'Africa/Lagos', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Colombo', 'Asia/Dubai', 'Asia/Jakarta', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Kuala_Lumpur', 'Asia/Riyadh', 'Australia/Sydney', 'Europe/Istanbul', 'Europe/London', 'Europe/Paris'];

export function FutureLetterComposerScreen() {
  const me = useMe().data;
  const params = useLocalSearchParams<{ id?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const stationery = useQuery({ queryKey: ['stationery'], queryFn: api.letters.stationery, staleTime: 5 * 60_000 });
  const existing = useQuery({ queryKey: ['futureLetter', params.id], queryFn: () => api.letters.futureLetter(params.id!), enabled: Boolean(params.id) });
  const [letterId, setLetterId] = useState<string | null>(params.id ?? null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stationeryKey, setStationeryKey] = useState('moonlit-evening');
  const [deliverOn, setDeliverOn] = useState<string | null>(null);
  const [timezone, setTimezone] = useState(me?.profile.timeZone ?? 'UTC');
  const [media, setMedia] = useState<{ id: string; uri: string } | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || !existing.data) return;
    const l = existing.data;
    setLoaded(true);
    setTitle(l.title ?? ''); setBody(l.body); setStationeryKey(l.stationeryKey ?? 'moonlit-evening');
    setDeliverOn(l.deliverOn); setTimezone(l.timezone); setMedia(l.mediaId ? { id: l.mediaId, uri: '' } : null);
  }, [existing.data, loaded]);
  const locked = Boolean(existing.data && !['draft', 'scheduled'].includes(existing.data.status));
  const payload = (draft: boolean) => ({ title: title.trim() || null, body: body.trim(), stationeryKey, mediaId: media?.id ?? null, deliverOn, timezone, draft });
  const saveDraft = useAction(async () => {
    const saved = letterId ? await api.letters.updateFutureLetter(letterId, payload(true)) : await api.letters.createFutureLetter(payload(true));
    setLetterId(saved.id);
    return saved;
  }, { invalidate: [['futureLetters'], ['upcomingLetters']], onDone: () => { feedback.light(); toast({ message: t('connection.savedDraft'), tone: 'success' }); } });
  const schedule = useAction(async () => {
    const saved = letterId ? await api.letters.updateFutureLetter(letterId, payload(false)) : await api.letters.createFutureLetter(payload(false));
    setLetterId(saved.id);
    return saved;
  }, {
    invalidate: [['futureLetters'], ['upcomingLetters'], ['timeCapsules'], ['timeline']],
    onDone: () => { feedback.success(); toast({ message: t('connection.scheduled'), tone: 'success' }); router.replace('/connect/scheduled-letters'); },
  });
  const attach = async () => {
    const picked = await pickPhoto();
    if (picked) setMedia({ id: picked.mediaId, uri: picked.uri });
  };
  const items = stationery.data?.items ?? [];
  return (
    <Stack gap={space.md}>
      <Surface style={{ backgroundColor: colors.feature.learn, gap: space.xs }}>
        <Row gap={space.sm}>
          <StationeryArt stationeryKey={stationeryKey} variant="envelope" width={112} height={116} />
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="headline">{t('connection.futureTitle')}</Text>
            <Text variant="small" muted>{t('screens.connect.future-letter.intro')}</Text>
          </Stack>
        </Row>
      </Surface>
      <TextField label={t('connection.letterTitle')} value={title} onChangeText={setTitle} editable={!locked} maxLength={120} />
      <TextField label={t('connection.letterBody')} value={body} onChangeText={setBody} editable={!locked} multiline maxLength={8000} style={{ minHeight: 170, fontSize: 17, lineHeight: 26 }} />
      {media ? (
        <Row gap={space.sm}>
          <PrivateImage mediaId={media.id} style={{ width: 64, height: 64, borderRadius: radius.md }} />
          {!locked ? <Button size="sm" variant="tertiary" label={t('common.clear')} onPress={() => setMedia(null)} /> : null}
        </Row>
      ) : null}
      <DateField label={t('connection.futureDeliverOn')} value={deliverOn} onChange={setDeliverOn} />
      <Select label={t('connection.futureTimezone')} value={timezone} options={(zones.includes(timezone) ? zones : [timezone, ...zones]).map((z) => ({ value: z, label: z.replace(/_/g, ' ') }))} onChange={setTimezone} />
      <Row gap={space.xs} wrap>
        <Button size="sm" variant="secondary" icon="image-outline" label={t('connection.chatAttach')} disabled={locked} onPress={() => void attach()} />
        <Button size="sm" variant="tertiary" icon="color-palette-outline" label={t('connection.chooseStationery')} disabled={locked} onPress={() => router.push('/connect/stationery')} />
      </Row>
      <Section title={t('connection.selectedStationery')}>
        <Row gap={space.sm}>
          {items.slice(0, 4).map((s) => <Chip key={s.key} label={s.name} selected={stationeryKey === s.key} onPress={() => setStationeryKey(s.key)} />)}
        </Row>
      </Section>
      {locked ? <Text variant="small" muted>{t('errors.locked')}</Text> : (
        <>
          <Row gap={space.xs}>
            <Button variant="secondary" label={t('connection.saveLetterDraft')} loading={saveDraft.isPending} disabled={!body.trim()} onPress={() => saveDraft.mutate(undefined)} style={{ flex: 1 }} />
            <Button label={t('connection.scheduleLetter')} loading={schedule.isPending} disabled={!body.trim() || !deliverOn} onPress={() => schedule.mutate(undefined)} style={{ flex: 1 }} />
          </Row>
          <Button variant="tertiary" icon="hourglass-outline" label={t('connection.scheduledLetters')} onPress={() => router.push('/connect/scheduled-letters')} />
        </>
      )}
    </Stack>
  );
}

export function ScheduledLettersScreen() {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['futureLetters', 'mine'], queryFn: () => api.letters.futureLetters('mine') });
  const cancel = useAction((id: string) => api.letters.cancelFutureLetter(id), { invalidate: [['futureLetters'], ['timeCapsules']], onDone: () => toast({ message: t('connection.cancelled'), tone: 'success' }) });
  const remove = useAction((id: string) => api.letters.deleteFutureLetter(id), { invalidate: [['futureLetters']] });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const items = q.data?.items ?? [];
  return (
    <Stack gap={space.md}>
      <Button icon="create-outline" label={t('connection.futureComposer')} onPress={() => router.push('/connect/future-letter')} />
      {!items.length ? <EmptyState art="secure" title={t('screens.connect.scheduled-letters.emptyTitle')} body={t('screens.connect.scheduled-letters.emptyBody')} actionLabel={t('connection.futureComposer')} onAction={() => router.push('/connect/future-letter')} /> : (
        <Stack gap={space.sm}>
          {items.map((l) => (
            <Surface key={l.id} style={{ gap: space.xs }}>
              <Row gap={space.sm}>
                <StationeryArt stationeryKey={l.stationeryKey} variant="envelope" width={80} height={80} />
                <Stack gap={2} style={{ flex: 1 }}>
                  <Row gap={space.xs} wrap>
                    <Text weight="semibold">{l.title || t('connection.newLetter')}</Text>
                    <Pill tone={l.status === 'scheduled' ? 'accentSoft' : l.status === 'delivered' ? 'successSoft' : 'surfaceMuted'} label={t(`connection.${l.status === 'scheduled' ? 'scheduled' : l.status === 'delivered' ? 'delivered' : l.status === 'cancelled' ? 'cancelled' : 'draft'}`)} />
                  </Row>
                  <Text variant="caption" muted>{l.deliverOn ? formatDate(l.deliverOn) : ''} · {l.timezone}</Text>
                  {l.status === 'delivered' && l.deliveredAt ? <Text variant="caption" muted>{t('connection.delivered')} {when(l.deliveredAt)}</Text> : null}
                </Stack>
              </Row>
              {['draft', 'scheduled'].includes(l.status) ? (
                <Row gap={space.xs} wrap>
                  {l.status === 'scheduled' && l.deliverOn ? <Button size="sm" variant="secondary" icon="create-outline" label={t('connection.editLetter')} onPress={() => router.push(`/connect/future-letter?id=${l.id}`)} /> : null}
                  {l.status === 'scheduled' ? <Button size="sm" variant="outline" icon="close-circle-outline" label={t('connection.cancelLetter')} loading={cancel.isPending} onPress={() => cancel.mutate(l.id)} /> : <Button size="sm" variant="outline" icon="trash-outline" label={t('common.delete')} loading={remove.isPending} onPress={() => remove.mutate(l.id)} />}
                  {l.status === 'draft' ? <Button size="sm" variant="secondary" icon="create-outline" label={t('connection.editLetter')} onPress={() => router.push(`/connect/future-letter?id=${l.id}`)} /> : null}
                </Row>
              ) : null}
            </Surface>
          ))}
        </Stack>
      )}
      <Button variant="secondary" icon="hourglass-outline" label={t('connection.timeCapsules')} onPress={() => router.push('/connect/time-capsules')} />
    </Stack>
  );
}

export function TimeCapsulesScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors } = useTheme();
  const q = useQuery({ queryKey: ['futureLetters', 'all'], queryFn: () => api.letters.futureLetters('all') });
  const upcoming = useQuery({ queryKey: ['upcomingLetters'], queryFn: api.letters.upcomingLetters });
  const [tab, setTab] = useState<'received' | 'mine'>('received');
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const all = q.data?.items ?? [];
  const delivered = all.filter((l) => l.status === 'delivered');
  const shown = tab === 'received' ? delivered.filter((l) => l.authorId !== me?.user.id) : all;
  return (
    <Stack gap={space.md}>
      <Button icon="create-outline" label={t('connection.futureComposer')} onPress={() => router.push('/connect/future-letter')} />
      {(upcoming.data?.items.length ?? 0) > 0 ? (
        <Section title={t('connection.upcomingLetters')}>
          <Stack gap={space.xs}>
            {upcoming.data!.items.map((u) => (
              <Row key={u.id} gap={space.sm} style={[styles.upcoming, { backgroundColor: colors.surfaceMuted }]}>
                <Icon name="lock-closed-outline" size={18} color={colors.textMuted} />
                <Text variant="small" style={{ flex: 1 }}>{t('connection.upcomingLocked', { date: u.deliverOn ? formatDate(u.deliverOn) : formatDate(u.deliverAt) })}</Text>
              </Row>
            ))}
          </Stack>
        </Section>
      ) : null}
      <Segmented value={tab} onChange={setTab} options={[{ value: 'received', label: t('connection.receivedLetters') }, { value: 'mine', label: t('connection.fromYou') }]} />
      {!shown.length ? <EmptyState art="secure" title={t('screens.connect.time-capsules.emptyTitle')} body={t('screens.connect.time-capsules.emptyBody')} actionLabel={t('connection.futureComposer')} onAction={() => router.push('/connect/future-letter')} /> : (
        <Stack gap={space.sm}>
          {shown.map((l) => (
            <PressableScale key={l.id} accessibilityRole="button" accessibilityLabel={l.title ?? 'Time capsule'} onPress={() => router.push(`/connect/received-letter?future=${l.id}`)}>
              <Surface style={{ gap: space.xs }}>
                <Row gap={space.sm}>
                  <StationeryArt stationeryKey={l.stationeryKey} variant="envelope" width={82} height={82} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold">{l.title || t('connection.newLetter')}</Text>
                    <Text variant="caption" muted>{l.authorId === me?.user.id ? t('connection.fromYou') : t('connection.fromPartner', { name: partnerName })} · {l.deliverOn ? formatDate(l.deliverOn) : when(l.deliverAt)}</Text>
                    <Pill tone={l.status === 'delivered' ? 'successSoft' : l.status === 'cancelled' ? 'surfaceMuted' : 'accentSoft'} label={t(`connection.${l.status}`)} />
                  </Stack>
                  {l.status === 'delivered' ? <Icon name="chevron-forward" size={17} color={colors.textMuted} /> : null}
                </Row>
              </Surface>
            </PressableScale>
          ))}
        </Stack>
      )}
      <Button variant="secondary" icon="settings-outline" label={t('connection.scheduledLetters')} onPress={() => router.push('/connect/scheduled-letters')} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  gesture: {
    flex: 1, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 5,
    paddingTop: 8, paddingBottom: 12, alignItems: 'center', gap: 4,
    shadowColor: '#443057', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.06, shadowRadius: 7, elevation: 2,
  },
  hugStage: { borderRadius: radius.xl, padding: space.lg, alignItems: 'center', gap: space.xs },
  statRow: { borderRadius: radius.lg, padding: space.sm, alignItems: 'center', flexDirection: 'row' },
  letterPaper: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  letterBody: { fontSize: 19, lineHeight: 30 },
  prompt: { borderRadius: radius.lg, borderWidth: 1.5, padding: space.sm, minHeight: 48, justifyContent: 'center' },
  upcoming: { borderRadius: radius.lg, padding: space.sm, alignItems: 'center', flexDirection: 'row' },
  paperSwatch: { width: 34, height: 34, borderRadius: 17, borderWidth: 2 },
});
