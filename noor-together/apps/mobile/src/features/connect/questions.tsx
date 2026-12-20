import { motion, radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { DailyQuestion, LibraryQuestion, QuestionCategory } from '@noor-together/types';
import {
  Appear, Avatar, Button, CategoryCover, Chip, covers, Dialog, DrawingPreview, EmptyState, ErrorState, Icon, IconButton, Illustration, JourneyCover, Loading,
  Pill, PressableScale, ProgressBar, Row, scenes, SearchField, Section, Segmented, Sheet, Stack, StationeryArt, Surface, Text, TextField, useTheme, useToast,
} from '@noor-together/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useId, useRef, useState } from 'react';
import { Image, type ImageSourcePropType, Pressable, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { useAudioRecorder, RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import { api, errorText, queryClient } from '../../lib/api';
import { refreshAll, useAction, useMe, useOffline } from '../../lib/hooks';
import { CategoryPill, PersonLabel, PrivateImage, SensitiveNote, clearLocalDraft, contentSensitivityOptions, dayLabel, loadLocalDraft, pickPhoto, saveLocalDraft, sensitivityLabel, stageLabel, usePeople, when } from './ui';
import { VoicePlayer } from './voice-player';

const W = () => Math.min(useWindowDimensions().width - space.gutter * 2, 600);
const useDaily = () => useQuery({ queryKey: ['daily'], queryFn: api.questions.daily });

const ACTIVITY_LABEL: Record<string, string> = {
  open_question: 'Open question', multiple_choice: 'Quick choice', playful_preference: 'This or that', shared_reflection: 'Shared reflection',
  memory_prompt: 'Memory prompt', appreciation_prompt: 'Appreciation prompt', creative_challenge: 'Creative challenge', photo_prompt: 'Photo prompt',
  voice_reflection: 'Voice reflection', future_planning: 'Future planning', acts_of_kindness: 'Act of kindness', conversation_starter: 'Conversation starter',
};
const activityKey = (t: string) => ({
  multiple_choice: 'connection.activityMultipleChoice', playful_preference: 'connection.activityMultipleChoice', photo_prompt: 'connection.activityPhoto',
  creative_challenge: 'connection.activityDrawing', voice_reflection: 'connection.activityVoice', acts_of_kindness: 'connection.activityKindness',
}[t] ?? '');
const localKey = (userId: string | undefined, dailyId: string) => `noor-together.answer-draft.${userId ?? 'anon'}.${dailyId}`;

/* ---------------------------------------------------------------------------------------------------------- */
/* Answer write / wait / reveal                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

function heroArtwork(category: string): { source: ImageSourcePropType; icon: string } {
  switch (category) {
    case 'marriage':
    case 'newlywed':
    case 'love':
      return { source: scenes.together, icon: 'heart-outline' };
    case 'communication':
    case 'conflict':
    case 'trust':
      return { source: covers.tea ?? scenes.together, icon: 'chatbubbles-outline' };
    case 'memories':
    case 'gratitude':
      return { source: scenes.memories, icon: 'sparkles-outline' };
    case 'future':
      return { source: scenes.future, icon: 'compass-outline' };
    case 'faith':
      return { source: scenes.deen, icon: 'moon-outline' };
    case 'family':
    case 'finances':
      return { source: covers['dream-home'] ?? scenes.together, icon: 'home-outline' };
    case 'emotional':
    case 'deep':
      return { source: covers['our-story'] ?? scenes.together, icon: 'book-outline' };
    case 'fun':
      return { source: covers['date-roulette'] ?? scenes.together, icon: 'happy-outline' };
    case 'growth':
      return { source: covers['garden-together'] ?? scenes.together, icon: 'leaf-outline' };
    case 'distance':
      return { source: scenes.mail, icon: 'mail-outline' };
    case 'everyday':
      return { source: covers['cozy-cafe'] ?? scenes.together, icon: 'cafe-outline' };
    default:
      return { source: scenes.together, icon: 'sparkles-outline' };
  }
}

function QuestionHero({ q, eyebrow, showMeta = true }: { q: DailyQuestion; eyebrow?: string; showMeta?: boolean }) {
  const { colors, scheme } = useTheme();
  const isDark = scheme === 'dark';
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const art = heroArtwork(q.question.category);
  const surfaceBg = isDark ? colors.surfaceRaised : '#FFFDFB';
  const borderCol = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(55,40,35,0.07)';
  const activityType = q.question.activityType ?? 'open_question';
  const mins = q.question.estimatedSeconds ? Math.max(1, Math.round(q.question.estimatedSeconds / 60)) : null;

  return (
    <View style={[styles.hero, { backgroundColor: surfaceBg, borderColor: borderCol }]}>
      <View style={styles.heroMedia}>
        <Image source={art.source} resizeMode="cover" style={StyleSheet.absoluteFill} accessible={false} />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <SvgLinearGradient id={`qht${uid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#141118" stopOpacity={isDark ? 0.55 : 0.28} />
              <Stop offset="0.38" stopColor="#141118" stopOpacity={0} />
              <Stop offset="0.72" stopColor={surfaceBg} stopOpacity={0.28} />
              <Stop offset="1" stopColor={surfaceBg} stopOpacity={1} />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#qht${uid})`} />
        </Svg>

        <Row style={styles.heroTopBar} gap={space.xs}>
          <View style={styles.heroGlassPill}>
            <Icon name={art.icon} size={13} color="#FFFFFF" />
            <Text variant="caption" weight="semibold" color="#FFFFFF" numberOfLines={1}>
              {q.question.category.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
            </Text>
          </View>
          <Row gap={6}>
            {mins ? (
              <View style={styles.heroGlassPill}>
                <Icon name="time-outline" size={13} color="#FFFFFF" />
                <Text variant="caption" weight="semibold" color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
                  {mins} min
                </Text>
              </View>
            ) : null}
          </Row>
        </Row>
      </View>

      <Stack gap={space.sm} style={styles.heroBody}>
        <Row gap={6} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          {eyebrow ? (
            <Row gap={6} align="center">
              <Icon name="sparkles" size={12} color={colors.primary} />
              <Text variant="label" color={colors.primaryText} style={styles.eyebrowText}>{eyebrow}</Text>
            </Row>
          ) : <View />}
          {q.question.sensitivity && q.question.sensitivity !== 'general' ? <SensitiveNote sensitivity={q.question.sensitivity} /> : null}
        </Row>

        <Text variant="display" style={styles.questionText} accessibilityRole="header">
          {q.question.text}
        </Text>

        {q.question.followUp ? (
          <Row gap={8} align="flex-start" style={[styles.followUpStrip, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : colors.feature.connect, borderLeftColor: colors.primary }]}>
            <View style={{ marginTop: 2 }}>
              <Icon name="sparkles-outline" size={14} color={colors.primaryText} />
            </View>
            <Text variant="small" muted style={{ flex: 1, lineHeight: 20 }}>{q.question.followUp}</Text>
          </Row>
        ) : null}

        {showMeta ? (
          <Row gap={space.xs} wrap style={[styles.heroFooter, { borderTopColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(55,40,35,0.06)' }]}>
            <View style={[styles.metaChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.surfaceMuted }]}>
              <Icon name="create-outline" size={13} color={colors.primaryText} />
              <Text variant="caption" weight="semibold" color={colors.text}>{ACTIVITY_LABEL[activityType] ?? 'Activity'}</Text>
            </View>
            {q.mode ? (
              <View style={[styles.metaChip, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.primarySoft }]}>
                <Icon name="sunny-outline" size={13} color={colors.primaryText} />
                <Text variant="caption" weight="semibold" color={colors.primaryText}>
                  {t('connection.dailyMode') + ': ' + q.mode.replace('_', ' ')}
                </Text>
              </View>
            ) : null}
          </Row>
        ) : null}
      </Stack>
    </View>
  );
}

function LockedPartner({ name }: { name: string }) {
  const { colors, scheme } = useTheme();
  const isDark = scheme === 'dark';
  return (
    <Row gap={space.sm} style={[styles.locked, { backgroundColor: isDark ? colors.surfaceRaised : '#FFFDFB', borderColor: isDark ? 'rgba(255,255,255,0.12)' : colors.primary + '38' }]} accessibilityLiveRegion="polite">
      <Avatar name={name} size={34} ring={false} />
      <Stack gap={1} style={{ flex: 1 }}>
        <Text variant="small" weight="semibold" color={colors.text}>{name} has answered</Text>
        <Text variant="caption" muted>{t('connect.answeredLocked', { name })}</Text>
      </Stack>
      <View style={[styles.lockTile, { backgroundColor: colors.primarySoft }]}>
        <Icon name="lock-closed" size={15} color={colors.primaryText} />
      </View>
    </Row>
  );
}

function ReactionPicker({ value, onChange, disabled }: { value?: string | null; onChange: (r: string) => void; disabled?: boolean }) {
  const { colors } = useTheme();
  const options: [string, string][] = [['heart', 'heart-outline'], ['smile', 'happy-outline'], ['touched', 'rose-outline'], ['hug', 'people-outline'], ['thanks', 'flower-outline'], ['wow', 'sparkles-outline']];
  return (
    <Row wrap gap={space.xs}>
      {options.map(([key, icon]) => (
        <PressableScale key={key} accessibilityRole="button" accessibilityLabel={key} accessibilityState={{ selected: value === key, disabled }} disabled={disabled}
          onPress={() => onChange(key)} contentStyle={[styles.reactChip, { backgroundColor: value === key ? colors.primarySoft : colors.surfaceMuted, borderColor: value === key ? colors.primary : 'transparent' }]}>
          <Icon name={value === key ? icon.replace('-outline', '') : icon} size={16} color={value === key ? colors.primaryText : colors.textMuted} />
          <Text variant="caption" weight="semibold" color={value === key ? colors.primaryText : colors.textMuted}>{key}</Text>
        </PressableScale>
      ))}
    </Row>
  );
}

function DrawingAnswer({ drawingId }: { drawingId: string }) {
  const q = useQuery({ queryKey: ['drawing', drawingId], queryFn: () => api.letters.drawing(drawingId) });
  if (!q.data) return <Row gap={space.xs}><Icon name="brush-outline" size={16} color="#8A8F9C" /><Text variant="caption" muted>{t('connection.loading')}</Text></Row>;
  return <DrawingPreview strokes={q.data.strokes} background={q.data.background} width={220} height={Math.round(220 * (q.data.height / Math.max(1, q.data.width)))} label={t('connection.drawingAdded')} />;
}

function AnswerCard({ name, role, body, label, delay, mine, variant = 'envelopes', interactionType, mediaId, drawingId, choice }: {
  name: string; role?: 'husband' | 'wife' | null; body: string; label: string; delay: number; mine?: boolean;
  variant?: 'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory';
  interactionType?: string; mediaId?: string | null; drawingId?: string | null; choice?: string | null;
}) {
  const { colors, spouseColor, reduceMotion, scheme } = useTheme();
  const accent = spouseColor(role ?? (mine ? undefined : null));
  const soft = spouseColor(role ?? (mine ? undefined : null), true);
  const cardStyle: object[] = [styles.answerCard, { backgroundColor: colors.surface, borderColor: colors.border }];
  if (variant === 'scrapbook') cardStyle.push({ backgroundColor: scheme === 'dark' ? colors.surfaceRaised : '#FFFBF2', borderColor: accent, transform: [{ rotate: mine ? '-1.2deg' : '1.2deg' }] });
  if (variant === 'pages') cardStyle.push({ borderLeftWidth: 4, borderLeftColor: accent, borderRadius: radius.sm });
  if (variant === 'cards') cardStyle.push({ borderWidth: 2, borderColor: accent });
  if (variant === 'memory') cardStyle.push({ backgroundColor: soft, borderColor: accent + '55' });
  if (variant === 'bloom') cardStyle.push({ backgroundColor: scheme === 'dark' ? colors.surfaceRaised : '#FFFDFB', borderColor: accent + '66' });
  return (
    <Animated.View entering={reduceMotion ? undefined : FadeInUp.delay(delay).duration(motion.large)}>
      <View style={cardStyle}>
        <View style={[styles.answerAccent, { backgroundColor: accent }]} />
        <Stack gap={space.xs} style={{ flex: 1, paddingLeft: space.md }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={space.xs}>
              <Avatar name={name} size={30} role={role} ring={false} />
              <Stack gap={0}>
                <Text variant="small" weight="semibold">{name}</Text>
                <Text variant="caption" muted>{label}</Text>
              </Stack>
            </Row>
            <View style={[styles.answerMark, { backgroundColor: soft }]}><Icon name="heart" size={14} color={accent} /></View>
          </Row>
          {choice ? <Pill tone="accentSoft" icon="checkmark-circle-outline" label={choice} /> : null}
          {drawingId ? <DrawingAnswer drawingId={drawingId} /> : null}
          {mediaId && interactionType === 'photo' ? <PrivateImage mediaId={mediaId} style={{ width: '100%', height: 180, borderRadius: radius.md }} label="Shared photo" /> : null}
          {mediaId && interactionType === 'voice' ? <VoicePlayer mediaId={mediaId} compact /> : null}
          {body ? <Text style={[styles.answerBody, { color: colors.text }]}>{body}</Text> : null}
        </Stack>
      </View>
    </Animated.View>
  );
}

function RevealGate({ variant, onOpen }: { variant: 'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory'; onOpen: () => void }) {
  const { colors, reduceMotion } = useTheme();
  const width = W();
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion) return;
    pulse.value = withSequence(withSpring(1.025, motion.spring), withSpring(1, motion.spring));
  }, [pulse, reduceMotion]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  const half = Math.max(120, (width - space.md) / 2);
  const art = (() => {
    switch (variant) {
      case 'pages':
      case 'scrapbook': return (
        <Row gap={space.sm} style={{ justifyContent: 'center' }}>
          <View style={{ transform: [{ rotate: '-3deg' }] }}><StationeryArt stationeryKey="classic-romance" variant="paper" width={half} height={130} /></View>
          <View style={{ transform: [{ rotate: '3deg' }] }}><StationeryArt stationeryKey="soft-blossom" variant="paper" width={half} height={130} /></View>
        </Row>
      );
      case 'cards': return (
        <Row gap={space.sm} style={{ justifyContent: 'center' }}>
          <View style={[styles.gateCard, { backgroundColor: colors.husbandSoft, borderColor: colors.husband }]}><Icon name="heart-outline" size={34} color={colors.husband} /></View>
          <View style={[styles.gateCard, { backgroundColor: colors.wifeSoft, borderColor: colors.wife }]}><Icon name="heart" size={34} color={colors.wife} /></View>
        </Row>
      );
      case 'bloom': return <CategoryCover category="love" width={Math.min(width, 280)} height={150} label={t('connection.styleBloom')} />;
      case 'memory': return <CategoryCover category="memories" width={Math.min(width, 280)} height={150} label={t('connection.styleMemory')} />;
      default: return (
        <Row gap={space.sm} style={{ justifyContent: 'center' }}>
          <StationeryArt stationeryKey="classic-romance" variant="envelope" width={half} height={150} label={t('common.you')} />
          <StationeryArt stationeryKey="soft-blossom" variant="envelope" width={half} height={150} label={t('common.spouse')} />
        </Row>
      );
    }
  })();
  return (
    <Animated.View style={anim}>
      <Stack gap={space.sm} style={[styles.gate, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        {art}
        <Text variant="small" muted center>{variant === 'envelopes' ? t('connection.revealEnvelopeHint') : t('connection.revealSubtitle')}</Text>
        <Button label={variant === 'envelopes' ? t('connection.revealEnvelopeOpen') : t('connection.revealShowAnswers')} icon="heart-outline" onPress={onOpen} />
      </Stack>
    </Animated.View>
  );
}

function RevealExperience({ q }: { q: DailyQuestion }) {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors, feedback, reduceMotion } = useTheme();
  const toast = useToast();
  const style = q.revealStyle ?? 'envelopes';
  const [opened, setOpened] = useState(reduceMotion);
  const [followUp, setFollowUp] = useState('');
  const [memorySaved, setMemorySaved] = useState(false);
  const celebrated = useRef<string | null>(null);
  const [burst, setBurst] = useState(false);
  useEffect(() => {
    if (reduceMotion || opened) { setOpened(true); return; }
    if (style === 'envelopes') return;
    const timer = setTimeout(() => setOpened(true), 550);
    return () => clearTimeout(timer);
  }, [reduceMotion, opened, style]);
  const open = () => {
    if (opened) return;
    setOpened(true);
    if (celebrated.current === q.id) return;
    celebrated.current = q.id;
    feedback.success();
    if (!reduceMotion) { setBurst(true); setTimeout(() => setBurst(false), 900); }
  };
  useEffect(() => {
    if (opened && celebrated.current !== q.id) { celebrated.current = q.id; feedback.success(); if (!reduceMotion) { setBurst(true); const timer = setTimeout(() => setBurst(false), 900); return () => clearTimeout(timer); } }
  }, [opened, q.id, feedback, reduceMotion]);
  const scale = useSharedValue(0.92);
  useEffect(() => { if (burst) scale.value = withSpring(1.04, motion.spring, () => { scale.value = withSpring(1, motion.spring); }); }, [burst, scale]);
  const burstStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const reaction = useAction((r: string) => api.questions.react(q.id, r), { invalidate: [['daily'], ['history']], onDone: () => feedback.light() });
  const followUps = useQuery({ queryKey: ['followUps', q.id], queryFn: () => api.questions.followUps(q.id), enabled: q.revealed });
  const prompts = useQuery({ queryKey: ['followUpPrompts'], queryFn: api.questions.followUpPrompts, enabled: q.revealed, staleTime: 5 * 60_000 });
  const addFollow = useAction((body: string) => api.questions.followUp(q.id, body), {
    invalidate: [['followUps', q.id], ['daily'], ['history']],
    onDone: () => { setFollowUp(''); feedback.light(); },
  });
  const memory = useAction(() => api.connection.saveMemory({ sourceType: 'question', sourceId: q.id, title: q.question.text.slice(0, 100) }), {
    invalidate: [['timeline'], ['memories']], onDone: () => { setMemorySaved(true); toast({ message: t('connection.memorySaved'), tone: 'success' }); },
  });
  if (!opened) return <RevealGate variant={style} onOpen={open} />;
  const suggested = (prompts.data?.items ?? []).filter((_, i) => i % 3 === (q.id.charCodeAt(q.id.length - 1) % 3)).slice(0, 4);
  return (
    <Stack gap={space.lg}>
      <Animated.View style={burstStyle}>
        <Row gap={space.sm} style={[styles.revealBanner, { backgroundColor: colors.accentSoft }]}>
          <Illustration name="celebrate" width={74} height={60} />
          <Stack gap={2} style={{ flex: 1 }}>
            <Text variant="label" color={colors.primaryText}>{t('connection.revealEyebrow')}</Text>
            <Text variant="headline">{t('connection.revealTitle')}</Text>
            <Text variant="small" muted>{t('connection.revealSubtitle')}</Text>
          </Stack>
        </Row>
      </Animated.View>
      <AnswerCard name={myName} role={myRole} body={q.mine?.body ?? ''} label={t('common.you')} delay={reduceMotion ? 0 : 100} mine variant={style}
        interactionType={q.question.interactionType} mediaId={q.myExtra?.mediaId} drawingId={q.myExtra?.drawingId} choice={q.myExtra?.choice} />
      <AnswerCard name={partnerName} role={partnerRole} body={q.partner.body ?? ''} label={t('common.spouse')} delay={reduceMotion ? 0 : 300} variant={style}
        interactionType={q.question.interactionType} mediaId={q.partnerExtra?.mediaId} drawingId={q.partnerExtra?.drawingId} choice={q.partnerExtra?.choice} />
      <Stack gap={space.xs}>
        <Text variant="small" weight="semibold" muted>{t('connection.reactionPrompt')}</Text>
        <ReactionPicker value={q.reaction} onChange={(r) => reaction.mutate(r)} disabled={reaction.isPending} />
      </Stack>
      <Stack gap={space.sm}>
        <Text variant="heading">{t('connection.followUpPrompt').replace('…', '')}</Text>
        {suggested.length ? (
          <Stack gap={4}>
            <Text variant="caption" muted>{t('connection.followUpIdeas')}</Text>
            <Row wrap gap={space.xs}>
              {suggested.map((p) => <Chip key={p.key} label={p.text} selected={followUp === p.text} onPress={() => setFollowUp(followUp === p.text ? '' : p.text)} />)}
            </Row>
          </Stack>
        ) : null}
        {(followUps.data?.items ?? []).map((f) => {
          const mine = f.authorId === me?.user.id;
          return <AnswerBubble key={f.id} mine={mine} name={mine ? myName : partnerName} role={mine ? myRole : partnerRole} text={f.body} />;
        })}
        <Row gap={space.xs} align="flex-end">
          <View style={{ flex: 1 }}>
            <TextField label={t('screens.connect.conversation.title')} placeholder={t('connection.followUpPrompt')} value={followUp} onChangeText={setFollowUp} maxLength={1000} multiline style={{ minHeight: 64 }} />
          </View>
          <Button size="sm" label={t('connection.followUpSend')} disabled={!followUp.trim() || addFollow.isPending} loading={addFollow.isPending} onPress={() => addFollow.mutate(followUp.trim())} style={{ marginBottom: 4 }} />
        </Row>
        <Row gap={space.xs}>
          <Button size="sm" variant="secondary" icon="chatbubbles-outline" label={t('connection.chatTitle')} onPress={() => router.push('/connect/chat')} style={{ flex: 1 }} />
          {q.question.followUp ? <Text variant="caption" muted style={{ flex: 1 }}>{q.question.followUp}</Text> : null}
        </Row>
      </Stack>
      <Row gap={space.xs}>
        <Button variant="secondary" size="md" icon={memorySaved ? 'checkmark-circle-outline' : 'bookmark-outline'} label={memorySaved ? t('connection.memorySaved') : t('connection.saveMemory')} loading={memory.isPending} disabled={memorySaved} onPress={() => memory.mutate(undefined)} style={{ flex: 1 }} />
        <Button variant="outline" size="md" icon="footsteps-outline" label={t('connection.exploreJourneys')} onPress={() => router.push('/connect/journeys')} style={{ flex: 1 }} />
      </Row>
    </Stack>
  );
}

function AnswerBubble({ text, mine, name, role }: { text: string; mine: boolean; name: string; role?: 'husband' | 'wife' | null }) {
  const { colors, spouseColor } = useTheme();
  return (
    <Stack gap={3} style={{ alignItems: mine ? 'flex-end' : 'flex-start' }}>
      <Text variant="caption" muted>{name}</Text>
      <View style={[styles.bubble, { backgroundColor: role ? spouseColor(role, true) : mine ? colors.primarySoft : colors.surface, borderColor: colors.border, borderBottomEndRadius: mine ? 6 : radius.lg, borderBottomStartRadius: mine ? radius.lg : 6 }]}>
        <Text>{text}</Text>
      </View>
    </Stack>
  );
}

function VoiceRecorderInline({ onUploaded, value, onClear }: { onUploaded: (media: { id: string; durationMs: number }) => void; value: { id: string; durationMs: number } | null; onClear: () => void }) {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);
  const stopTimer = () => { if (timer.current) { clearInterval(timer.current); timer.current = undefined; } };
  useEffect(() => () => stopTimer(), []);
  const start = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) { toast({ message: t('connection.micPermission'), tone: 'error' }); return; }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true); setSeconds(0);
      timer.current = setInterval(() => setSeconds((sv) => { if (sv >= 120) { void stop(); return sv; } return sv + 1; }), 1000);
    } catch (e) { setRecording(false); toast({ message: errorText(e), tone: 'error' }); }
  };
  const stop = async () => {
    stopTimer();
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      setRecording(false);
      const uri = recorder.uri;
      if (!uri) return;
      setBusy(true);
      const data = await (await fetch(uri)).arrayBuffer();
      const uploaded = await api.uploadMedia(data, 'audio/mp4');
      onUploaded({ id: uploaded.id, durationMs: Math.max(1000, seconds * 1000) });
      feedback.success();
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  if (value) {
    return (
      <Row gap={space.xs} style={[styles.audioChip, { backgroundColor: colors.surfaceMuted }]}>
        <Icon name="mic-outline" size={18} color={colors.primaryText} />
        <Text variant="small" weight="semibold" style={{ flex: 1 }}>{t('connection.voiceAdded')} · {Math.round(value.durationMs / 1000)}s</Text>
        <Button size="sm" variant="tertiary" label={t('common.clear')} onPress={onClear} />
      </Row>
    );
  }
  return (
    <Row gap={space.xs} style={[styles.audioChip, { backgroundColor: colors.surfaceMuted }]}>
      <Icon name={recording ? 'radio-button-on' : 'mic-outline'} size={18} color={recording ? colors.danger : colors.primaryText} />
      <Text variant="small" weight="semibold" style={{ flex: 1 }}>{recording ? `${t('connection.recording')} ${seconds}s` : busy ? t('connection.sendingNow') : t('connection.tapToRecord')}</Text>
      <Button size="sm" variant={recording ? 'danger' : 'secondary'} label={recording ? t('connection.stopRecording') : t('connection.recordVoice')} onPress={() => void (recording ? stop() : start())} disabled={busy} />
    </Row>
  );
}

function WriteAnswer({ q, autoFocus, editing, onDoneEditing }: { q: DailyQuestion; autoFocus?: boolean; editing?: boolean; onDoneEditing?: () => void }) {
  const me = useMe().data;
  const { myName, myRole, partnerName } = usePeople(me);
  const { colors, feedback, scheme } = useTheme();
  const isDark = scheme === 'dark';
  const toast = useToast();
  const activityType = q.question.activityType ?? 'open_question';
  const interaction = q.question.interactionType ?? 'text';
  const choices = q.question.choiceOptions ?? [];
  const options = interaction === 'choice' ? choices : [];
  const [body, setBody] = useState(editing ? q.mine?.body ?? '' : q.draft ?? '');
  const [choice, setChoice] = useState<string | null>(null);
  const [media, setMedia] = useState<{ id: string; uri?: string; kind: 'photo' | 'voice'; durationMs?: number } | null>(null);
  const [kindDone, setKindDone] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [localSaved, setLocalSaved] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState('uncomfortable');
  const [reportNote, setReportNote] = useState('');
  const [favorite, setFavorite] = useState<boolean | undefined>(undefined);
  const [saved, setSaved] = useState<boolean | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const qKey = `${q.id}:${q.question.id}:${editing ? 'edit' : 'new'}`;
  const storageKey = localKey(me?.user.id, q.id);
  const drawingQ = useQuery<{ id: string; strokes: { color: string; width: number; points: { x: number; y: number }[]; erase?: boolean }[]; background?: string } | null>({ queryKey: ['activityDrawing', q.id], queryFn: () => null, enabled: false, staleTime: Infinity });
  const drawing = drawingQ.data ?? null;
  useEffect(() => {
    let active = true;
    setBody(editing ? q.mine?.body ?? '' : q.draft ?? '');
    setChoice(null); setMedia(null); setKindDone(false); setDirty(false); setLocalSaved(false);
    if (!editing) {
      void loadLocalDraft<{ body: string; choice?: string | null }>(storageKey).then((local) => {
        if (!active || !local) return;
        if (!q.draft && local.body) { setBody(local.body); setLocalSaved(true); }
        if (local.choice) setChoice(local.choice);
      });
      void queryClient.setQueryData(['activityDrawing', q.id], null);
    }
    return () => { active = false; };
  }, [qKey, editing, q.id, q.draft, storageKey]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const submit = useAction((input: { body?: string; mediaId?: string | null; drawingId?: string | null; choice?: string | null }) => (editing ? api.questions.editAnswer(q.id, input) : api.questions.answer(q.id, input)), {
    invalidate: [['daily'], ['history'], ['rewards'], ['overview']],
    onDone: () => { feedback.success(); setDirty(false); void clearLocalDraft(storageKey); void queryClient.setQueryData(['activityDrawing', q.id], null); onDoneEditing?.(); },
  });
  const mutateDraft = useMutation({
    mutationFn: (text: string) => api.questions.saveDraft(q.id, text),
    onMutate: () => setSavingDraft(true),
    onSuccess: () => { setSavingDraft(false); setSavedAt(Date.now()); setDirty(false); },
    onError: () => setSavingDraft(false),
  });
  const persistLocal = (nextBody: string, nextChoice: string | null) => {
    void saveLocalDraft(storageKey, { body: nextBody, choice: nextChoice, savedAt: Date.now() }).then(() => setLocalSaved(true));
  };
  const scheduleDraft = (text: string) => {
    setBody(text); setDirty(true); setLocalSaved(false);
    if (!editing) persistLocal(text, choice);
    clearTimeout(timer.current);
    if (text.length > 0) timer.current = setTimeout(() => mutateDraft.mutate(text), 900);
  };
  const pickChoice = (value: string) => { feedback.select(); setChoice(choice === value ? null : value); setDirty(true); if (!editing) persistLocal(body, choice === value ? null : value); };
  const attachPhoto = async () => {
    try { setUploading(true); const picked = await pickPhoto(); if (picked) { setMedia({ id: picked.mediaId, uri: picked.uri, kind: 'photo' }); feedback.light(); } }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setUploading(false); }
  };
  const skip = useAction((reason: 'not_today' | 'prefer_another') => api.questions.skip(reason), {
    invalidate: [['daily'], ['history'], ['overview']],
    onDone: () => { setConfirmSkip(false); setBody(''); setChoice(null); void clearLocalDraft(storageKey); feedback.light(); toast({ message: t('connect.questionSkipped'), tone: 'info' }); },
  });
  const replace = useAction(() => api.questions.replace(), {
    invalidate: [['daily'], ['history'], ['overview']], onDone: () => { setBody(''); setChoice(null); void clearLocalDraft(storageKey); feedback.light(); },
  });
  const report = useAction((payload: { reason: string; note: string }) => api.questions.report(q.question.id, payload.reason, payload.note || undefined), {
    onDone: () => { setReportOpen(false); toast({ message: t('connection.reported'), tone: 'success' }); },
  });
  const buildPayload = () => {
    if (interaction === 'choice' && choice) return { choice, body: '' };
    if (interaction === 'photo' && media?.kind === 'photo') return { mediaId: media.id, body: body.trim() };
    if (interaction === 'voice' && media?.kind === 'voice') return { mediaId: media.id, body: body.trim() };
    if (interaction === 'drawing' && drawing) return { drawingId: drawing.id, body: body.trim() };
    if (interaction === 'check') return { body: body.trim() || (kindDone ? 'Done' : '') };
    return { body: body.trim() };
  };
  const payload = buildPayload();
  const canSubmit = interaction === 'choice' ? Boolean(choice || body.trim()) : interaction === 'photo' ? Boolean(media || body.trim()) : interaction === 'drawing' ? Boolean(drawing || body.trim()) : interaction === 'voice' ? Boolean(media || body.trim()) : interaction === 'check' ? Boolean(kindDone || body.trim()) : Boolean(body.trim());
  const hasDraft = body.trim().length > 0 || Boolean(choice);
  const statusText = savingDraft
    ? t('connection.draftSavedServer') + '…'
    : localSaved
      ? t('connection.draftSavedLocally')
      : savedAt
        ? t('connection.draftSavedServer')
        : q.draft
          ? t('connection.draftSavedServer')
          : '';
  const composerBg = isDark ? colors.surfaceRaised : '#FFFFFF';
  const composerBorder = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(55,40,35,0.08)';
  const isSaved = saved ?? false;
  const isFav = favorite ?? false;
  return (
    <Animated.View entering={FadeInDown.duration(motion.standard)}>
      <Stack gap={space.md}>
        {!editing && q.partner.answered ? <LockedPartner name={partnerName} /> : null}

        {interaction === 'choice' && !editing ? (
          <View style={[styles.composerCard, { backgroundColor: composerBg, borderColor: composerBorder }]}>
            <Stack gap={space.sm} style={{ padding: space.md }}>
              <Row gap={space.xs} style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                <Text variant="small" weight="semibold">{t('connection.activityChoice')}</Text>
                <View style={[styles.privateBadge, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.surfaceMuted }]}>
                  <Icon name="lock-closed-outline" size={12} color={colors.textMuted} />
                  <Text variant="caption" color={colors.textMuted}>Private</Text>
                </View>
              </Row>
              <Row wrap gap={space.xs}>
                {options.map((o) => <Chip key={o} label={o} selected={choice === o} onPress={() => pickChoice(o)} />)}
              </Row>
              {!choice ? <Text variant="caption" muted>{t('connection.activityTextFallback')}</Text> : null}
            </Stack>
          </View>
        ) : null}

        {interaction === 'photo' && media?.kind === 'photo' ? (
          <Stack gap={space.xs}>
            {media.uri ? <PrivateImage mediaId={media.id} style={{ width: '100%', height: 200, borderRadius: radius.xl }} label={t('connection.photoAdded')} /> : <Row gap={space.xs} style={{ backgroundColor: colors.surfaceMuted, borderRadius: radius.lg, padding: space.md }}><Icon name="image-outline" size={18} color={colors.primaryText} /><Text variant="small">{t('connection.photoAdded')}</Text></Row>}
            <Button size="sm" variant="tertiary" label={t('connection.removePhoto')} onPress={() => setMedia(null)} />
          </Stack>
        ) : null}

        {interaction === 'voice' && media?.kind === 'voice' ? null : null}

        {interaction === 'drawing' && drawing ? (
          <Stack gap={space.xs}>
            <DrawingPreview strokes={drawing.strokes} background={drawing.background ?? 'cream'} width={220} height={290} label={t('connection.drawingAdded')} />
            <Row gap={space.xs}>
              <Button size="sm" variant="secondary" label={t('connection.createDrawingForAnswer')} onPress={() => router.push(`/connect/drawing?daily=${q.id}`)} />
              <Button size="sm" variant="tertiary" label={t('common.clear')} onPress={() => void queryClient.setQueryData(['activityDrawing', q.id], null)} />
            </Row>
          </Stack>
        ) : null}

        {interaction === 'check' && !editing ? (
          <Pressable onPress={() => { feedback.select(); setKindDone(!kindDone); }} accessibilityRole="checkbox" accessibilityState={{ checked: kindDone }}
            style={[styles.checkRow, { backgroundColor: kindDone ? colors.successSoft : composerBg, borderColor: kindDone ? colors.success : composerBorder }]}>
            <Icon name={kindDone ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={kindDone ? colors.success : colors.textMuted} />
            <Text weight="semibold" style={{ flex: 1 }}>{t('connection.activityKindnessDone')}</Text>
          </Pressable>
        ) : null}

        {interaction === 'choice' && choice ? null : editing || interaction === 'text' || interaction === 'check' || body.length > 0 || !['photo', 'voice', 'drawing'].includes(interaction) ? (
          <View style={[styles.composerCard, { backgroundColor: composerBg, borderColor: composerBorder }]}>
            <Row style={[styles.composerHeader, { borderBottomColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(55,40,35,0.06)' }]}>
              <Row gap={space.xs} align="center">
                <Avatar name={myName} size={28} role={myRole} ring={false} />
                <Text variant="small" weight="semibold" color={colors.text}>
                  {interaction === 'choice' ? t('connection.writeYourOwn') : interaction === 'check' ? t('fields.note') : t('fields.answer')}
                </Text>
              </Row>
              <View style={[styles.privateBadge, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.surfaceMuted }]}>
                <Icon name="lock-closed-outline" size={11} color={colors.primaryText} />
                <Text variant="caption" weight="semibold" color={colors.primaryText}>Private</Text>
              </View>
            </Row>
            <TextInput
              value={body}
              onChangeText={scheduleDraft}
              placeholder={interaction === 'choice' ? t('connection.answerPlaceholderShort') : t('connect.answerPlaceholder')}
              placeholderTextColor={colors.textMuted}
              multiline
              maxLength={2000}
              autoFocus={autoFocus && interaction !== 'choice'}
              editable={!submit.isPending && !skip.isPending}
              textAlignVertical="top"
              accessibilityLabel={interaction === 'choice' ? t('connection.writeYourOwn') : interaction === 'check' ? t('fields.note') : t('fields.answer')}
              style={[
                styles.composerInput,
                {
                  color: colors.text,
                  minHeight: interaction === 'check' ? 92 : 156,
                },
              ]}
            />
            <Row style={[styles.composerFooter, { borderTopColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(55,40,35,0.06)' }]}>
              <Row gap={6} align="center">
                {statusText ? (
                  <>
                    <View style={[styles.statusDot, { backgroundColor: dirty ? colors.warning : colors.success }]} />
                    <Text variant="caption" color={dirty ? colors.warning : colors.success}>{statusText}</Text>
                  </>
                ) : (
                  <Text variant="caption" muted>Opens together</Text>
                )}
              </Row>
              <Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
                {body.length} / 2000
              </Text>
            </Row>
          </View>
        ) : null}

        {interaction === 'photo' && !editing ? <Button variant="secondary" icon="image-outline" label={media ? t('connection.changePhoto') : t('connection.addPhoto')} loading={uploading} onPress={() => void attachPhoto()} /> : null}
        {interaction === 'drawing' && !editing && !drawing ? <Button variant="secondary" icon="brush-outline" label={t('connection.createDrawingForAnswer')} onPress={() => router.push(`/connect/drawing?daily=${q.id}`)} /> : null}
        {interaction === 'voice' && !editing ? <VoiceRecorderInline value={media?.kind === 'voice' ? { id: media.id, durationMs: media.durationMs ?? 0 } : null} onUploaded={(m) => setMedia({ id: m.id, kind: 'voice', durationMs: m.durationMs })} onClear={() => setMedia(null)} /> : null}

        {editing ? (
          <Row gap={space.xs}>
            <Button label={t('connection.editAnswer')} icon="checkmark-outline" loading={submit.isPending} disabled={!canSubmit || !hasDraft} onPress={() => submit.mutate(payload)} style={{ flex: 1 }} />
            <Button variant="outline" label={t('common.cancel')} onPress={onDoneEditing} style={{ flex: 1 }} />
          </Row>
        ) : (
          <Button size="lg" label={t('connection.submitAnswer')} icon="paper-plane-outline" loading={submit.isPending} disabled={!canSubmit} onPress={() => submit.mutate(payload)} />
        )}

        {!editing ? (
          <Row gap={space.xs}>
            <Button size="md" variant="secondary" icon="bookmark-outline" label={savingDraft ? t('connection.savedDraft') : t('connection.saveDraft')} disabled={!hasDraft || savingDraft} onPress={() => { if (body.trim()) mutateDraft.mutate(body); else persistLocal('', choice); }} style={{ flex: 1 }} />
            <Button size="md" variant="outline" icon="play-skip-forward-outline" label={t('connection.skipQuestion')} onPress={() => setConfirmSkip(true)} style={{ flex: 1 }} />
          </Row>
        ) : null}

        {!editing ? (
          <View style={[styles.utilityCard, { backgroundColor: composerBg, borderColor: composerBorder }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('connection.replaceQuestion')}
              disabled={replace.isPending}
              onPress={() => replace.mutate(undefined)}
              style={styles.utilityItem}
            >
              <Icon name="refresh-outline" size={18} color={colors.textMuted} />
              <Text variant="caption" weight="semibold" color={colors.textMuted} numberOfLines={1}>Swap</Text>
            </Pressable>
            <View style={[styles.utilityDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(55,40,35,0.07)' }]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isSaved ? t('connection.questionSaved') : t('connection.saveQuestion')}
              onPress={async () => { const next = !isSaved; setSaved(next); try { await (next ? api.questions.save(q.question.id) : api.questions.unsave(q.question.id)); void queryClient.invalidateQueries({ queryKey: ['library'] }); void queryClient.invalidateQueries({ queryKey: ['discovery'] }); } catch { setSaved(!next); } }}
              style={styles.utilityItem}
            >
              <Icon name={isSaved ? 'bookmark' : 'bookmark-outline'} size={18} color={isSaved ? colors.primaryText : colors.textMuted} />
              <Text variant="caption" weight="semibold" color={isSaved ? colors.primaryText : colors.textMuted} numberOfLines={1}>{isSaved ? 'Saved' : 'Save'}</Text>
            </Pressable>
            <View style={[styles.utilityDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(55,40,35,0.07)' }]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isFav ? t('connection.unfavorite') : t('connection.favorite')}
              onPress={async () => { const next = !isFav; setFavorite(next); try { await (next ? api.questions.favorite(q.question.id) : api.questions.unfavorite(q.question.id)); void queryClient.invalidateQueries({ queryKey: ['library'] }); void queryClient.invalidateQueries({ queryKey: ['discovery'] }); } catch { setFavorite(!next); } }}
              style={styles.utilityItem}
            >
              <Icon name={isFav ? 'heart' : 'heart-outline'} size={18} color={isFav ? colors.wife : colors.textMuted} />
              <Text variant="caption" weight="semibold" color={isFav ? colors.wife : colors.textMuted} numberOfLines={1}>Love</Text>
            </Pressable>
            <View style={[styles.utilityDivider, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(55,40,35,0.07)' }]} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('connection.reportQuestion')}
              onPress={() => setReportOpen(true)}
              style={styles.utilityItem}
            >
              <Icon name="flag-outline" size={18} color={colors.textMuted} />
              <Text variant="caption" weight="semibold" color={colors.textMuted} numberOfLines={1}>Report</Text>
            </Pressable>
          </View>
        ) : null}

        {q.question.sensitivity && q.question.sensitivity !== 'general' && !editing ? <Text variant="caption" muted center>{t('connection.skipOptional')}</Text> : null}

        <Row gap={space.xs} align="flex-start" style={styles.privacyRow}>
          <View style={[styles.privacyIcon, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.surfaceMuted }]}>
            <Icon name="eye-off-outline" size={14} color={colors.textMuted} />
          </View>
          <Text variant="caption" muted style={{ flex: 1, lineHeight: 18 }}>{t('connection.visibilityNote')}</Text>
        </Row>

        <Dialog visible={confirmSkip} title={t('connection.skipConfirmTitle')} body={t('connection.skipConfirmBody')} confirmLabel={t('connection.skipQuestion')} loading={skip.isPending} onConfirm={() => skip.mutate('not_today')} onClose={() => setConfirmSkip(false)} />
        <Dialog visible={reportOpen} title={t('connection.reportQuestion')} confirmLabel={t('connection.reportQuestion')} loading={report.isPending} onConfirm={() => report.mutate({ reason: reportReason, note: reportNote })} onClose={() => setReportOpen(false)}>
          <Row wrap gap={space.xs}>
            {['uncomfortable', 'too_intrusive', 'unclear', 'duplicate', 'other'].map((r) => (
              <Chip key={r} label={r.replace('_', ' ')} selected={reportReason === r} onPress={() => setReportReason(r)} />
            ))}
          </Row>
          <TextField label={t('fields.note')} value={reportNote} onChangeText={setReportNote} maxLength={500} multiline />
        </Dialog>
      </Stack>
    </Animated.View>
  );
}

function WaitingView({ q }: { q: DailyQuestion }) {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors, scheme } = useTheme();
  const isDark = scheme === 'dark';
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const withdraw = useAction(() => api.questions.withdrawAnswer(q.id), {
    invalidate: [['daily'], ['history']], onDone: () => { setEditing(false); },
  });
  const skip = useAction(() => api.questions.skip('not_today'), { invalidate: [['daily'], ['history'], ['overview']] });
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.sm} style={[styles.waitingCard, { backgroundColor: isDark ? colors.surfaceRaised : '#FFFDFB', borderColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(55,40,35,0.07)' }]}>
        <Illustration name="waiting" width={156} height={116} />
        <Text variant="headline" center>{t('connection.waitingPartner', { name: partnerName })}</Text>
        <Text variant="small" muted center style={{ maxWidth: 280 }}>{t('connection.waitingBody')}</Text>
        <Row gap={space.sm} style={[styles.waitRail, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : colors.surfaceMuted }]}>
          <Row gap={6} align="center">
            <Avatar name={myName} size={28} role={myRole} ring={false} />
            <Text variant="caption" weight="semibold" color={colors.text}>{t('common.you')}</Text>
            <Icon name="checkmark-circle" size={16} color={colors.success} />
          </Row>
          <View style={[styles.railDash, { backgroundColor: isDark ? 'rgba(255,255,255,0.16)' : colors.border }]} />
          <Row gap={6} align="center">
            <Avatar name={partnerName} size={28} role={partnerRole} ring={false} />
            <Text variant="caption" weight="semibold" color={colors.textMuted}>{partnerName}</Text>
            <Icon name="time-outline" size={15} color={colors.textMuted} />
          </Row>
        </Row>
      </Stack>
      {editing ? <WriteAnswer q={q} editing autoFocus onDoneEditing={() => setEditing(false)} /> : (
        <AnswerCard name={myName} role={myRole} body={q.mine?.body ?? ''} label={t('common.you')} delay={0} mine />
      )}
      {!editing ? (
        <Stack gap={space.xs}>
          <Row gap={space.xs}>
            <Button variant="secondary" size="md" icon="create-outline" label={t('connection.editAnswer')} onPress={() => setEditing(true)} style={{ flex: 1 }} />
            <Button variant="outline" size="md" icon="arrow-undo-outline" label={t('connection.withdrawAnswer')} loading={withdraw.isPending} onPress={() => setConfirm(true)} style={{ flex: 1 }} />
          </Row>
          <Button size="sm" variant="tertiary" label={t('connection.replaceQuestion')} loading={skip.isPending} onPress={() => skip.mutate(undefined)} style={{ alignSelf: 'center' }} />
        </Stack>
      ) : null}
      <Dialog visible={confirm} title={t('connection.withdrawAnswer')} body={t('connection.skipConfirmBody')} confirmLabel={t('connection.withdrawAnswer')} loading={withdraw.isPending} onConfirm={() => { withdraw.mutate(undefined); setConfirm(false); }} onClose={() => setConfirm(false)} />
    </Stack>
  );
}

export function QuestionFlow({ mode }: { mode?: 'answer' | 'waiting' | 'reveal' | 'conversation' }) {
  const daily = useDaily();
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const offline = useOffline();
  const { colors } = useTheme();
  if (daily.isLoading) return <Loading layout="hero" />;
  if (daily.isError) {
    if (daily.error && errorText(daily.error) === t('errors.no_question')) {
      return <EmptyState art="discover" title={t('screens.connect.question.emptyTitle')} body={t('screens.connect.question.emptyBody')} actionLabel={t('screens.connect.library.title')} onAction={() => router.push('/connect/library')} />;
    }
    return <ErrorState message={errorText(daily.error)} onRetry={() => void daily.refetch()} />;
  }
  const q = daily.data;
  if (!q) return <EmptyState art="discover" title={t('screens.connect.question.emptyTitle')} body={t('screens.connect.question.emptyBody')} actionLabel={t('screens.connect.library.title')} onAction={() => router.push('/connect/library')} />;
  const showReveal = q.revealed || mode === 'reveal' || mode === 'conversation';
  return (
    <Stack gap={space.lg}>
      <QuestionHero q={q} eyebrow={dayLabel(q.date)} />
      {offline ? <Row gap={space.xs} style={{ paddingHorizontal: space.xs }}><Icon name="cloud-offline-outline" size={15} color={colors.warning} /><Text variant="caption" muted style={{ flex: 1 }}>{t('connection.offlineDraft')}</Text></Row> : null}
      {q.revealed ? <RevealExperience q={q} /> : q.mine ? <WaitingView q={q} /> : <WriteAnswer q={q} autoFocus={mode === 'answer'} />}
      {!q.revealed && q.mine && q.partner.answered ? <LockedPartner name={partnerName} /> : null}
      {showReveal && !q.revealed ? <Text variant="small" muted center>{q.mine ? t('connect.waitingFor', { name: partnerName }) : t('connect.firstToAnswer')}</Text> : null}
      {!q.mine && !showReveal ? (
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('connection.exploreJourneys')}
          onPress={() => router.push('/connect/library')}
          contentStyle={[styles.libraryLink, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={[styles.libraryIcon, { backgroundColor: colors.primarySoft }]}>
            <Icon name="library-outline" size={18} color={colors.primaryText} />
          </View>
          <Stack gap={1} style={{ flex: 1 }}>
            <Text variant="small" weight="semibold" color={colors.text}>{t('connection.exploreJourneys')}</Text>
            <Text variant="caption" muted>Browse curated prompts & packs together</Text>
          </Stack>
          <Icon name="chevron-forward" size={18} color={colors.textMuted} />
        </PressableScale>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Extra questions                                                                                            */
/* ---------------------------------------------------------------------------------------------------------- */

type Extra = {
  id: string; question: { id: string; category: string; text: string; subcategory?: string; sensitivity?: string; followUp?: string | null };
  mine: { body: string; answeredAt: number } | null; partner: { answered: boolean; body: string | null }; revealed: boolean; createdAt: number;
};

export function ExtraQuestionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const { colors } = useTheme();
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const extra = useQuery({ queryKey: ['extra'], queryFn: api.questions.extra });
  const [bodies, setBodies] = useState<Record<string, string>>({});
  const answer = useAction(({ extraId, body }: { extraId: string; body: string }) => api.questions.answerExtra(extraId, body), {
    invalidate: [['extra'], ['library'], ['discovery']], onDone: () => setBodies({}),
  });
  const width = W();
  if (extra.isLoading) return <Loading layout="hero" />;
  if (extra.isError) return <ErrorState message={errorText(extra.error)} onRetry={() => void extra.refetch()} />;
  const items = (extra.data?.items ?? []).filter((x) => !id || x.id === id);
  if (!items.length) return <EmptyState art="discover" title={t('screens.connect.extra.emptyTitle')} body={t('connect.firstToAnswer')} actionLabel={t('screens.connect.library.title')} onAction={() => router.push('/connect/library')} />;
  return (
    <Stack gap={space.xl}>
      {items.map((x: Extra) => {
        const revealed = x.mine && x.partner.body !== null;
        return (
          <Stack key={x.id} gap={space.md}>
            <View style={[styles.hero, { backgroundColor: colors.feature.connect }]}>
              <CategoryCover category={x.question.category} width={width} height={104} />
              <Stack gap={space.xs} style={{ padding: space.md }}>
                <CategoryPill category={x.question.category} />
                <Text variant="display" style={styles.questionText}>{x.question.text}</Text>
              </Stack>
            </View>
            {!x.mine ? (
              <>
                {x.partner.answered ? <LockedPartner name={partnerName} /> : null}
                <TextField label={t('fields.answer')} placeholder={t('connect.answerPlaceholder')} value={bodies[x.id] ?? ''} onChangeText={(v) => setBodies((b) => ({ ...b, [x.id]: v }))} multiline maxLength={2000} style={{ minHeight: 110 }} hint={t('connection.visibilityNote')} />
                <Button label={t('connection.submitAnswer')} loading={answer.isPending} disabled={!(bodies[x.id] ?? '').trim()} onPress={() => answer.mutate({ extraId: x.id, body: (bodies[x.id] ?? '').trim() })} />
              </>
            ) : (
              <Stack gap={space.sm}>
                <AnswerCard name={myName} role={myRole} body={x.mine.body} label={t('common.you')} delay={0} mine />
                {revealed ? <AnswerCard name={partnerName} role={partnerRole} body={x.partner.body ?? ''} label={t('common.spouse')} delay={120} /> : (
                  <Row gap={space.sm} style={[styles.locked, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                    <Icon name="lock-closed" size={16} color={colors.textMuted} />
                    <Text variant="small" muted style={{ flex: 1 }}>{t('connect.waitingFor', { name: partnerName })}</Text>
                  </Row>
                )}
              </Stack>
            )}
          </Stack>
        );
      })}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* History                                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

function HistoryItem({ q }: { q: DailyQuestion }) {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors } = useTheme();
  return (
    <Stack gap={space.sm}>
      <Row gap={space.xs}>
        <View style={[styles.dot, { backgroundColor: colors.primary }]} />
        <Text variant="label" muted>{dayLabel(q.date)}</Text>
        {q.revealed ? <Icon name="heart-circle-outline" size={15} color={colors.primary} /> : null}
      </Row>
      <Text variant="display" style={{ fontSize: 24, lineHeight: 30 }}>{q.question.text}</Text>
      {q.mine ? <AnswerCard name={myName} role={myRole} body={q.mine.body} label={t('common.you')} delay={0} mine /> : null}
      {q.revealed && q.partner.body !== null ? <AnswerCard name={partnerName} role={partnerRole} body={q.partner.body} label={t('common.spouse')} delay={0} /> : (
        !q.revealed && q.partner.answered ? <LockedPartner name={partnerName} /> : null
      )}
      {(q.followUps ?? []).map((f) => <AnswerBubble key={f.id} text={f.body} mine={f.authorId === me?.user.id} name={f.authorId === me?.user.id ? myName : partnerName} role={f.authorId === me?.user.id ? myRole : partnerRole} />)}
    </Stack>
  );
}

export function QuestionHistoryScreen() {
  const [items, setItems] = useState<DailyQuestion[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const history = useQuery({ queryKey: ['history'], queryFn: () => api.questions.history() });
  useEffect(() => { if (history.data) { setItems(history.data.items); setCursor(history.data.nextCursor); } }, [history.data]);
  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await api.questions.history(cursor);
      setItems((prev) => [...prev, ...next.items]);
      setCursor(next.nextCursor);
    } finally { setLoadingMore(false); }
  };
  if (history.isLoading && !items.length) return <Loading layout="list" />;
  if (history.isError && !items.length) return <ErrorState message={errorText(history.error)} onRetry={() => void history.refetch()} />;
  if (!items.length) return <EmptyState art="memories" title={t('screens.connect.history.emptyTitle')} body={t('screens.connect.history.emptyBody')} actionLabel={t('screens.connect.question.title')} onAction={() => router.push('/connect/question')} />;
  return (
    <Stack gap={space.xl}>
      {items.map((q) => <Appear key={q.id}><HistoryItem q={q} /></Appear>)}
      {cursor ? <Button variant="secondary" label={loadingMore ? t('common.loading') : t('common.continue')} loading={loadingMore} onPress={() => void loadMore()} /> : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Library                                                                                                    */
/* ---------------------------------------------------------------------------------------------------------- */

export function LibraryQuestionCard({ q, compact, onStart }: { q: LibraryQuestion; compact?: boolean; onStart?: (q: LibraryQuestion) => void }) {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const [saved, setSaved] = useState(Boolean(q.saved));
  const [favorite, setFavorite] = useState(Boolean(q.favorite));
  const [starting, setStarting] = useState(false);
  const toggle = async (kind: 'save' | 'favorite') => {
    feedback.light();
    const next = kind === 'save' ? !saved : !favorite;
    if (kind === 'save') setSaved(next); else setFavorite(next);
    try {
      if (kind === 'save') await (next ? api.questions.save(q.id) : api.questions.unsave(q.id));
      else await (next ? api.questions.favorite(q.id) : api.questions.unfavorite(q.id));
      void queryClient.invalidateQueries({ queryKey: ['library'] });
      void queryClient.invalidateQueries({ queryKey: ['discovery'] });
      void queryClient.invalidateQueries({ queryKey: ['savedQuestions'] });
      toast({ message: t(next ? 'connection.questionSaved' : 'connection.questionUnsaved'), tone: 'success' });
    } catch (e) {
      if (kind === 'save') setSaved(!next); else setFavorite(!next);
      toast({ message: errorText(e), tone: 'error' });
    }
  };
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try {
      const res = await api.questions.startExtra(q.id);
      onStart?.(q);
      router.push(`/connect/extra?id=${res.id}`);
    } catch (e) {
      toast({ message: errorText(e), tone: 'error' });
    } finally { setStarting(false); }
  };
  return (
    <Surface style={{ gap: space.sm }}>
      <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
        <Row gap={6} wrap style={{ flex: 1 }}>
          <CategoryPill category={q.category} />
          {q.answered ? <Text variant="caption" color={colors.success}>{t('connection.activityDone')}</Text> : null}
          <SensitiveNote sensitivity={q.sensitivity} />
        </Row>
        <Row gap={2}>
          <IconButton icon={saved ? 'bookmark' : 'bookmark-outline'} label={t(saved ? 'connection.unsaveQuestion' : 'connection.saveQuestion')} size={36} onPress={() => void toggle('save')} selected={saved} />
          <IconButton icon={favorite ? 'heart' : 'heart-outline'} label={t(favorite ? 'connection.unfavorite' : 'connection.favorite')} size={36} onPress={() => void toggle('favorite')} selected={favorite} />
        </Row>
      </Row>
      <Text variant={compact ? 'cardTitle' : 'heading'} style={!compact ? { fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 23, lineHeight: 29 } : undefined}>{q.text}</Text>
      {!compact ? (
        <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
          <Row gap={space.xs} wrap style={{ flex: 1 }}>
            <Text variant="caption" muted>{q.estimatedSeconds ? `${Math.max(1, Math.round(q.estimatedSeconds / 60))} min` : ''}{q.activityType && q.activityType !== 'open_question' ? ` · ${ACTIVITY_LABEL[q.activityType] ?? ''}` : ''}</Text>
            {q.modes?.length ? <Text variant="caption" muted>· {q.modes.slice(0, 2).join(' / ')}</Text> : null}
          </Row>
          <Button size="sm" variant="secondary" icon="heart-outline" label={t('connection.startExtra')} loading={starting} onPress={() => void start()} />
        </Row>
      ) : null}
      <Row gap={4} wrap>
        {([['more', 'connection.moreLikeThis', 'add-circle-outline'], ['less', 'connection.lessLikeThis', 'remove-circle-outline'], ['hide', 'connection.hideCategory', 'eye-off-outline']] as const).map(([signal, label, icon]) => (
          <Pressable key={signal} accessibilityRole="button" accessibilityLabel={t(label)} onPress={async () => { try { await api.questions.feedback({ targetType: 'category', targetId: q.category, signal }); toast({ message: t('connection.feedbackSaved'), tone: 'success' }); void queryClient.invalidateQueries({ queryKey: ['discovery'] }); void queryClient.invalidateQueries({ queryKey: ['library'] }); } catch (e) { toast({ message: errorText(e), tone: 'error' }); } }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 99, backgroundColor: 'transparent' }}>
            <Icon name={icon} size={13} color={colors.textMuted} />
            <Text variant="caption" muted>{t(label)}</Text>
          </Pressable>
        ))}
      </Row>
    </Surface>
  );
}

export function CategoryGrid({ categories, onPick }: { categories: QuestionCategory[]; onPick: (c: QuestionCategory) => void }) {
  const { colors } = useTheme();
  const width = W();
  return (
    <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
      {categories.map((c) => (
        <PressableScale key={c.key} accessibilityRole="button" accessibilityLabel={`${c.name}, ${c.count ?? 0} questions`} onPress={() => onPick(c)} style={{ width: '47.5%' }}>
          <Stack gap={space.xs}>
            <CategoryCover category={c.key} accent={c.accent} width={Math.min(width / 2 - 6, 260)} height={96} />
            <Text variant="small" weight="semibold" numberOfLines={1}>{c.name}</Text>
            <Text variant="caption" muted>{c.count ?? 0} questions</Text>
          </Stack>
        </PressableScale>
      ))}
    </Row>
  );
}

function RecommendationSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const toast = useToast();
  const cats = useQuery({ queryKey: ['questionCategories'], queryFn: api.questions.categories, enabled: visible });
  const settings = useQuery({ queryKey: ['recommendations'], queryFn: api.questions.recommendationSettings, enabled: visible });
  const [interests, setInterests] = useState<string[]>([]);
  const [stage, setStage] = useState<string | null>(null);
  const [sensitivity, setSensitivity] = useState<'general' | 'reflective' | 'sensitive' | 'religious'>('reflective');
  const [pacing, setPacing] = useState<'gentle' | 'balanced' | 'curious'>('balanced');
  const [dailyMode, setDailyMode] = useState<'quick' | 'meaningful' | 'deep' | 'playful' | 'long_distance' | 'faith'>('meaningful');
  const [revealStyle, setRevealStyle] = useState<'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory'>('envelopes');
  const [duration, setDuration] = useState<'short' | 'medium' | 'long' | null>(null);
  const [mix, setMix] = useState<string[]>([]);
  useEffect(() => {
    const s = settings.data?.settings;
    if (!s) return;
    setInterests(s.interests); setStage(s.stage); setSensitivity(s.sensitivityPreference); setPacing(s.pacing);
    setDailyMode(s.dailyMode ?? 'meaningful'); setRevealStyle(s.revealStyle ?? 'envelopes'); setDuration(s.preferredDuration ?? null); setMix(s.activityMix ?? []);
  }, [settings.data]);
  const save = useAction(() => api.questions.updateRecommendationSettings({ interests, stage: stage as 'newlywed' | 'established' | 'parents' | 'expecting' | 'long_distance' | null, sensitivityPreference: sensitivity, pacing, dailyMode, revealStyle, preferredDuration: duration, activityMix: mix as never[] }), {
    invalidate: [['recommendations'], ['discovery'], ['library'], ['daily']], onDone: () => { toast({ message: t('connection.settingsSaved'), tone: 'success' }); onClose(); },
  });
  const reset = useAction(() => api.questions.resetRecommendations(), {
    invalidate: [['recommendations'], ['discovery'], ['library'], ['daily']], onDone: () => { toast({ message: t('connection.settingsSaved'), tone: 'success' }); onClose(); },
  });
  return (
    <Sheet visible={visible} title={t('connection.recommendationSettings')} onClose={onClose} footer={<Row gap={space.xs}><Button variant="secondary" label={t('connection.resetPreferences')} loading={reset.isPending} onPress={() => reset.mutate(undefined)} style={{ flex: 1 }} /><Button label={t('connection.savePreferences')} loading={save.isPending} onPress={() => save.mutate(undefined)} style={{ flex: 1 }} /></Row>}>
      <Stack gap={space.md}>
        <Text variant="small" weight="semibold">{t('connection.personalizeDailyMode')}</Text>
        <Row wrap gap={space.xs}>
          {([['quick', 'connection.modeQuick'], ['meaningful', 'connection.modeMeaningful'], ['deep', 'connection.modeDeep'], ['playful', 'connection.modePlayful'], ['long_distance', 'connection.modeLongDistance'], ['faith', 'connection.modeFaith']] as const).map(([key, label]) => (
            <Chip key={key} label={t(label)} selected={dailyMode === key} onPress={() => setDailyMode(key)} />
          ))}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeReveal')}</Text>
        <Row wrap gap={space.xs}>
          {([['envelopes', 'connection.styleEnvelopes'], ['pages', 'connection.stylePages'], ['scrapbook', 'connection.styleScrapbook'], ['cards', 'connection.styleCards'], ['bloom', 'connection.styleBloom'], ['memory', 'connection.styleMemory']] as const).map(([key, label]) => (
            <Chip key={key} label={t(label)} selected={revealStyle === key} onPress={() => setRevealStyle(key)} />
          ))}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeDuration')}</Text>
        <Row wrap gap={space.xs}>
          {([['short', 'connection.durationShort'], ['medium', 'connection.durationMedium'], ['long', 'connection.durationLong']] as const).map(([key, label]) => (
            <Chip key={key} label={t(label)} selected={duration === key} onPress={() => setDuration(duration === key ? null : key)} />
          ))}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeMix')}</Text>
        <Row wrap gap={space.xs}>
          {Object.entries(ACTIVITY_LABEL).map(([key, label]) => (
            <Chip key={key} label={label} selected={mix.includes(key)} onPress={() => setMix((prev) => prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key])} />
          ))}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.interests')}</Text>
        <Row wrap gap={space.xs}>
          {(cats.data?.items ?? []).map((c) => <Chip key={c.key} label={c.name} selected={interests.includes(c.key)} onPress={() => setInterests((prev) => prev.includes(c.key) ? prev.filter((x) => x !== c.key) : [...prev, c.key])} />)}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.relationshipStage')}</Text>
        <Row wrap gap={space.xs}>
          {['newlywed', 'established', 'parents', 'expecting', 'long_distance'].map((s) => <Chip key={s} label={stageLabel(s)} selected={stage === s} onPress={() => setStage(stage === s ? null : s)} />)}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.sensitivity')}</Text>
        <Row wrap gap={space.xs}>
          {contentSensitivityOptions.map((o) => <Chip key={o.value} label={o.label} selected={sensitivity === o.value} onPress={() => setSensitivity(o.value)} />)}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.pacing')}</Text>
        <Segmented value={pacing} onChange={setPacing} options={[{ value: 'gentle', label: t('connection.pacingGentle') }, { value: 'balanced', label: t('connection.pacingBalanced') }, { value: 'curious', label: t('connection.pacingCurious') }]} />
        <Text variant="caption" muted>{t('connection.noScoreNote')}</Text>
      </Stack>
    </Sheet>
  );
}

function LibraryBrowse({ category, filter, search }: { category?: string; filter: string; search: string }) {
  const [items, setItems] = useState<LibraryQuestion[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const key = ['library', category ?? '', filter, search];
  const query = useQuery({ queryKey: key, queryFn: () => api.questions.library({ category, filter, search, limit: 20 }) });
  useEffect(() => { if (query.data) { setItems(query.data.items); setCursor(query.data.nextCursor); } }, [query.data]);
  const more = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await api.questions.library({ category, filter, search, limit: 20, cursor });
      setItems((prev) => [...prev, ...next.items]);
      setCursor(next.nextCursor);
    } finally { setLoadingMore(false); }
  };
  if (query.isLoading && !items.length) return <Loading layout="cards" />;
  if (query.isError) return <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />;
  if (!items.length) return <EmptyState art="empty" title={t('screens.connect.saved.emptyTitle')} body={t('screens.connect.saved.emptyBody')} />;
  return (
    <Stack gap={space.sm}>
      {items.map((q) => <LibraryQuestionCard key={q.id} q={q} />)}
      {cursor ? <Button variant="secondary" label={loadingMore ? t('common.loading') : t('common.continue')} loading={loadingMore} onPress={() => void more()} /> : null}
    </Stack>
  );
}

export function QuestionLibraryScreen() {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'recommended' | 'recent' | 'popular' | 'saved' | 'answered'>('all');
  const [category, setCategory] = useState<string | undefined>(undefined);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const discovery = useQuery({ queryKey: ['discovery'], queryFn: api.questions.discovery, enabled: !search && !category && filter === 'all' });
  const width = W();
  const showDiscovery = !search && !category && filter === 'all';
  const filters: { value: typeof filter; label: string }[] = [
    { value: 'all', label: t('connection.filterAll') }, { value: 'recommended', label: t('connection.filterRecommended') },
    { value: 'recent', label: t('connection.filterRecent') }, { value: 'popular', label: t('connection.filterPopular') },
    { value: 'saved', label: t('connection.filterSaved') }, { value: 'answered', label: t('connection.filterAnswered') },
  ];
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.xs}>
        <SearchField value={search} onChangeText={setSearch} placeholder={t('connection.searchQuestions')} />
        <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
          <Text variant="caption" muted>{discovery.data ? `${discovery.data.totalPublished} published questions` : ''}</Text>
          <Button size="sm" variant="tertiary" icon="options-outline" label={t('connection.personalizeAction')} onPress={() => setSettingsOpen(true)} />
        </Row>
      </Stack>
      {showDiscovery && discovery.isLoading ? <Loading layout="cards" /> : null}
      {showDiscovery && discovery.isError ? <ErrorState message={errorText(discovery.error)} onRetry={() => void discovery.refetch()} /> : null}
      {showDiscovery && discovery.data ? (
        <>
          <Section title={t('connection.packs')}>
            <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
              {discovery.data.packs.map((p) => (
                <PressableScale key={p.key} accessibilityRole="button" accessibilityLabel={`${p.title}, ${p.questionCount} questions`} onPress={() => router.push(`/connect/pack?key=${p.key}`)} style={{ width: '47.5%' }}>
                  <Stack gap={space.xs}>
                    <CategoryCover category={p.coverKey?.replace('cat-', '') ?? p.categoryKey ?? 'love'} width={Math.min(width / 2 - 6, 260)} height={96} />
                    <Text variant="small" weight="semibold" numberOfLines={2}>{p.title}</Text>
                    <Text variant="caption" muted>{p.questionCount} questions{p.completedCount ? ` · ${p.completedCount} answered` : ''}</Text>
                  </Stack>
                </PressableScale>
              ))}
            </Row>
          </Section>
          <Section title={t('connection.discoveryTitle')}>
            <Stack gap={space.sm}>{discovery.data.recommended.slice(0, 5).map((q) => <LibraryQuestionCard key={q.id} q={q} />)}</Stack>
          </Section>
          <Section title={t('connection.categoryBrowse')}>
            <CategoryGrid categories={discovery.data.categories} onPick={(c) => router.push(`/connect/category?key=${c.key}`)} />
          </Section>
          <Section title={t('connection.filterRecent')}>
            <Row wrap gap={space.sm} style={{ justifyContent: 'space-between' }}>
              {discovery.data.recentlyAdded.slice(0, 4).map((q) => (
                <View key={q.id} style={{ width: '47.5%' }}><LibraryQuestionCard q={q} compact /></View>
              ))}
            </Row>
            <Button size="sm" variant="tertiary" label={t('connection.viewAll')} onPress={() => setFilter('recent')} />
          </Section>
          {discovery.data.saved.length ? (
            <Section title={t('connection.filterSaved')}>
              <Stack gap={space.sm}>{discovery.data.saved.slice(0, 3).map((q) => <LibraryQuestionCard key={q.id} q={q} compact />)}</Stack>
            </Section>
          ) : null}
          <Section title={t('connection.filterPopular')}>
            <Stack gap={space.sm}>{discovery.data.popular.slice(0, 4).map((q) => <LibraryQuestionCard key={q.id} q={q} compact />)}</Stack>
          </Section>
        </>
      ) : null}
      {!showDiscovery ? (
        <Stack gap={space.sm}>
          <Row wrap gap={space.xs}>
            {filters.map((f) => <Chip key={f.value} label={f.label} selected={filter === f.value} onPress={() => setFilter(f.value)} />)}
          </Row>
          {category ? (
            <Row gap={space.xs}><CategoryPill category={category} /><Button size="sm" variant="tertiary" label={t('common.clear')} onPress={() => setCategory(undefined)} /></Row>
          ) : null}
          <LibraryBrowse category={category} filter={filter} search={search} />
        </Stack>
      ) : null}
      <RecommendationSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </Stack>
  );
}

export function QuestionCategoryScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const category = key ?? 'love';
  const cats = useQuery({ queryKey: ['questionCategories'], queryFn: api.questions.categories });
  const info = cats.data?.items.find((c) => c.key === category);
  const width = W();
  return (
    <Stack gap={space.lg}>
      <Stack gap={space.sm}>
        <CategoryCover category={category} accent={info?.accent} width={width} height={150} />
        <Text variant="headline">{info?.name ?? t(`categories.${category}`)}</Text>
        <Text variant="small" muted>{info?.description}</Text>
      </Stack>
      <LibraryBrowse category={category} filter="all" search="" />
    </Stack>
  );
}

export function QuestionPackScreen() {
  const { key } = useLocalSearchParams<{ key?: string }>();
  const toast = useToast();
  const pack = useQuery({ queryKey: ['pack', key], queryFn: () => api.questions.pack(key ?? ''), enabled: Boolean(key) });
  const start = useAction(() => api.questions.startPack(key ?? ''), {
    invalidate: [['pack', key], ['extra']],
    onDone: (res) => {
      if (res.assignmentId) router.push(`/connect/extra?id=${res.assignmentId}`);
      else toast({ message: t('connection.journeyCompleteBody'), tone: 'success' });
    },
  });
  const width = W();
  if (pack.isLoading) return <Loading layout="hero" />;
  if (pack.isError || !pack.data) return <ErrorState message={errorText(pack.error)} onRetry={() => void pack.refetch()} />;
  const p = pack.data;
  const progress = p.questionCount ? (p.completedCount ?? 0) / p.questionCount : 0;
  return (
    <Stack gap={space.lg}>
      <CategoryCover category={p.coverKey?.replace('cat-', '') ?? p.categoryKey ?? 'love'} width={width} height={140} />
      <Stack gap={space.xs}>
        <Text variant="headline">{p.title}</Text>
        <Text variant="small" muted>{p.description}</Text>
        <ProgressBar value={progress} label={t('connection.packProgress', { done: p.completedCount ?? 0, total: p.questionCount })} />
        <Text variant="caption" muted>{t('connection.packProgress', { done: p.completedCount ?? 0, total: p.questionCount })}</Text>
      </Stack>
      <Button label={t('connection.startPack')} icon="heart-outline" loading={start.isPending} onPress={() => start.mutate(undefined)} />
      <Stack gap={space.sm}>
        {(p.questions ?? []).map((q, i) => (
          <Stack key={q.id} gap={4}>
            <Text variant="label" muted>{String(i + 1).padStart(2, '0')}</Text>
            <LibraryQuestionCard q={q} />
          </Stack>
        ))}
      </Stack>
    </Stack>
  );
}

export function SavedQuestionsScreen() {
  const [tab, setTab] = useState<'saved' | 'favorites'>('saved');
  return (
    <Stack gap={space.md}>
      <Segmented value={tab} onChange={setTab} options={[{ value: 'saved', label: t('connection.filterSaved') }, { value: 'favorites', label: t('connection.favorite') }]} />
      <LibraryBrowse filter={tab} search="" />
    </Stack>
  );
}

export function QuestionAnswerScreen() { return <QuestionFlow mode="answer" />; }
export function QuestionWaitingScreen() { return <QuestionFlow mode="waiting" />; }
export function QuestionRevealScreen() { return <QuestionFlow mode="reveal" />; }
export function QuestionConversationScreen() { return <QuestionFlow mode="conversation" />; }

const styles = StyleSheet.create({
  hero: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.09,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  heroMedia: {
    width: '100%',
    height: 196,
    position: 'relative',
    overflow: 'hidden',
  },
  heroTopBar: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(20, 17, 24, 0.52)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
    maxWidth: '72%',
  },
  heroBody: {
    paddingHorizontal: space[5],
    paddingBottom: space[5],
    paddingTop: space.xs,
  },
  eyebrowText: {
    letterSpacing: 0.9,
  },
  questionText: {
    fontSize: 28,
    lineHeight: 35,
  },
  followUpStrip: {
    borderRadius: 14,
    borderLeftWidth: 3,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  heroFooter: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  locked: {
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: 12,
    minHeight: 60,
    alignItems: 'center',
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  lockTile: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerCard: {
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth * 2,
    overflow: 'hidden',
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  composerHeader: {
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  privateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
  composerInput: {
    fontSize: 16.5,
    lineHeight: 25,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 14,
  },
  composerFooter: {
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  utilityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth * 2,
    paddingVertical: 4,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  utilityItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 10,
  },
  utilityDivider: {
    width: StyleSheet.hairlineWidth,
    height: 26,
  },
  privacyRow: {
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  privacyIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  libraryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: 12,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.04,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  libraryIcon: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactChip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, paddingHorizontal: space.sm, borderRadius: radius.pill, borderWidth: 1.5 },
  answerCard: {
    flexDirection: 'row',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: space.md,
    overflow: 'hidden',
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  answerAccent: { width: 4, borderRadius: 4, alignSelf: 'stretch' },
  answerMark: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  answerBody: { fontSize: 17, lineHeight: 26 },
  revealBanner: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: 22, padding: space.md },
  bubble: { maxWidth: '88%', borderRadius: radius.lg, paddingVertical: space.sm, paddingHorizontal: space.md, borderWidth: StyleSheet.hairlineWidth },
  waitingCard: {
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: space.lg,
    alignItems: 'center',
    gap: space.sm,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  waitRail: {
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  railDash: {
    width: 24,
    height: 1.5,
    borderRadius: 1,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: 20, borderWidth: 1.5, padding: space.md, minHeight: 58 },
  audioChip: { flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: 18, padding: space.sm },
  gate: {
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth * 2,
    padding: space.md,
    gap: space.sm,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.06,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  gateCard: { flex: 1, height: 110, borderRadius: radius.lg, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
