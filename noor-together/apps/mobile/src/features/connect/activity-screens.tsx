import { radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import type { ConnectionRecap, CoupleDateIdea, DateIdea, InboxItem, JourneyDefinition, TogetherSessionDetails } from '@noor-together/types';
import {
  AppreciationArt, Avatar, Button, CategoryCover, Chip, covers, DateField, Dialog, EmptyState, ErrorState, Icon, IconButton, InteractionArt, JourneyCover, ListGroup,
  ListRow, Loading, Pill, PostcardArt, PressableScale, ProgressBar, Row, scenes, Section, Segmented, Stack, StationeryArt, Surface, Text, TextField,
  Toggle, VoiceCoverArt, useTheme, useToast,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useId, useMemo, useState } from 'react';
import { Image, type ImageSourcePropType, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';
import { api, errorText, queryClient } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { PersonLabel, supportLabel, usePeople, when } from './ui';

const useW = () => Math.min(useWindowDimensions().width - space.gutter * 2, 600);

/* ---------------------------------------------------------------------------------------------------------- */
/* Together Time                                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

type TogetherKindItem = {
  key: string;
  titleKey: string;
  icon: string;
  art: string;
  duration: string;
  subtitle: string;
  image: ImageSourcePropType;
  tint: string;
};

const TOGETHER_KINDS: TogetherKindItem[] = [
  {
    key: 'guided_conversation',
    titleKey: 'connection.togetherKindGuided',
    icon: 'chatbubbles-outline',
    art: 'communication',
    duration: '10 min',
    subtitle: 'Take turns sharing what is on your heart.',
    image: covers.tea ?? scenes.together,
    tint: '#5D6FD4',
  },
  {
    key: 'daily_question',
    titleKey: 'connection.togetherKindQuestion',
    icon: 'help-circle-outline',
    art: 'love',
    duration: '5 min',
    subtitle: "Answer today's prompt side by side.",
    image: scenes.together,
    tint: '#C96F8A',
  },
  {
    key: 'shared_reflection',
    titleKey: 'connection.togetherKindReflection',
    icon: 'leaf-outline',
    art: 'deep',
    duration: '8 min',
    subtitle: 'Pause and reflect on your week together.',
    image: covers['garden-together'] ?? scenes.together,
    tint: '#5B9A7C',
  },
  {
    key: 'appreciation',
    titleKey: 'connection.togetherKindAppreciation',
    icon: 'flower-outline',
    art: 'gratitude',
    duration: '5 min',
    subtitle: 'Share gentle thank-yous for small kindnesses.',
    image: scenes.mail,
    tint: '#D48A5C',
  },
  {
    key: 'plan_date',
    titleKey: 'connection.togetherKindDate',
    icon: 'calendar-outline',
    art: 'future',
    duration: '10 min',
    subtitle: 'Dream up your next special time together.',
    image: covers['date-roulette'] ?? scenes.future,
    tint: '#7A68C4',
  },
  {
    key: 'memories',
    titleKey: 'connection.togetherKindMemories',
    icon: 'images-outline',
    art: 'memories',
    duration: '8 min',
    subtitle: 'Revisit a favorite moment you both cherish.',
    image: scenes.memories,
    tint: '#C2944B',
  },
  {
    key: 'quiet_moment',
    titleKey: 'connection.togetherKindQuiet',
    icon: 'moon-outline',
    art: 'emotional',
    duration: '5 min',
    subtitle: 'Sit in peaceful stillness, wherever you are.',
    image: scenes.deen,
    tint: '#4A6FA5',
  },
];

export function TogetherTimeScreen() {
  const me = useMe().data;
  const { myName, myRole, partnerName, partnerRole } = usePeople(me);
  const { colors, feedback, scheme } = useTheme();
  const isDark = scheme === 'dark';
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const toast = useToast();
  const w = useW();
  const active = useQuery({ queryKey: ['togetherActive'], queryFn: api.together.active });
  const [kind, setKind] = useState('guided_conversation');
  const [response, setResponse] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [completedSession, setCompletedSession] = useState<TogetherSessionDetails | null>(null);
  const session = active.data?.session ?? completedSession;
  useEffect(() => {
    if (!session || session.status !== 'active') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [session?.id, session?.status]);
  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ['togetherActive'] });
    await queryClient.invalidateQueries({ queryKey: ['togetherList'] });
  };
  const start = async () => {
    setBusy(true);
    try { setCompletedSession(null); await api.together.start({ kind }); await refresh(); feedback.success(); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  const act = async (action: 'accept' | 'decline' | 'advance' | 'complete' | 'leave' | 'restart', extra: { baseVersion?: number; response?: string | null } = {}) => {
    if (!session) return;
    setBusy(true);
    try {
      const result = await api.together.action(session.id, { action, ...extra });
      if (action === 'advance' || action === 'complete') setResponse('');
      if (action === 'complete') setCompletedSession(result as TogetherSessionDetails);
      if (action === 'restart' || action === 'leave') setCompletedSession(null);
      setConfirmLeave(false);
      await refresh();
      if (action === 'complete') feedback.success(); else feedback.light();
    } catch (e) {
      if (e instanceof Error && 'code' in e && (e as { code?: string }).code === 'version_conflict') { toast({ message: t('errors.version_conflict'), tone: 'info' }); await refresh(); }
      else toast({ message: errorText(e), tone: 'error' });
    } finally { setBusy(false); }
  };
  if (active.isLoading) return <Loading layout="hero" />;
  if (active.isError) return <ErrorState message={errorText(active.error)} onRetry={() => void active.refetch()} />;

  const selectedKind = TOGETHER_KINDS.find((k) => k.key === kind) ?? TOGETHER_KINDS[0]!;
  const gridKinds = TOGETHER_KINDS.slice(0, 6);
  const featuredKind = TOGETHER_KINDS[6]!;
  const surfaceBg = isDark ? colors.surfaceRaised : '#FFFDFB';
  const cardBorder = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(55,40,35,0.07)';

  const hero = (
    <View style={[styles.ttHero, { backgroundColor: surfaceBg, borderColor: cardBorder }]}>
      <View style={styles.ttHeroMedia}>
        <Image source={selectedKind.image} resizeMode="cover" style={StyleSheet.absoluteFill} accessible={false} />
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          <Defs>
            <SvgLinearGradient id={`ttg${uid}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#141118" stopOpacity={isDark ? 0.5 : 0.25} />
              <Stop offset="0.4" stopColor="#141118" stopOpacity={0} />
              <Stop offset="0.72" stopColor={surfaceBg} stopOpacity={0.32} />
              <Stop offset="1" stopColor={surfaceBg} stopOpacity={1} />
            </SvgLinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#ttg${uid})`} />
        </Svg>

        <Row style={styles.ttHeroTopBar} gap={space.xs}>
          <View style={styles.ttGlassPill}>
            <View style={[styles.ttLiveDot, { backgroundColor: '#67D39B' }]} />
            <Text variant="caption" weight="semibold" color="#FFFFFF">Synchronized</Text>
          </View>
          <View style={styles.ttGlassPill}>
            <Icon name="time-outline" size={13} color="#FFFFFF" />
            <Text variant="caption" weight="semibold" color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
              {selectedKind.duration}
            </Text>
          </View>
        </Row>
      </View>

      <Stack gap={6} style={styles.ttHeroBody}>
        <Row gap={8} align="center">
          <Row style={styles.ttAvatarStack}>
            <View style={[styles.ttAvatarRing, { borderColor: surfaceBg }]}>
              <Avatar name={myName} size={24} role={myRole} ring={false} />
            </View>
            <View style={[styles.ttAvatarRing, styles.ttAvatarOverlap, { borderColor: surfaceBg }]}>
              <Avatar name={partnerName} size={24} role={partnerRole} ring={false} />
            </View>
          </Row>
          <Text variant="label" color={colors.primaryText} style={{ letterSpacing: 0.7 }}>
            {myName} & {partnerName}
          </Text>
        </Row>
        <Text variant="display" style={styles.ttHeroTitle}>
          {t(selectedKind.titleKey as never)}
        </Text>
        <Text variant="small" muted style={{ lineHeight: 20 }}>
          {selectedKind.subtitle}
        </Text>
      </Stack>
    </View>
  );

  if (!session) {
    return (
      <Stack gap={space.lg}>
        {hero}
        <Stack gap={space.sm}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Text variant="heading">{t('connection.togetherChooseActivity')}</Text>
            <Pill tone="surfaceMuted" label={`${TOGETHER_KINDS.length} options`} />
          </Row>

          <View style={styles.ttGrid}>
            {gridKinds.map((k) => {
              const activeCard = kind === k.key;
              return (
                <PressableScale
                  key={k.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: activeCard }}
                  accessibilityLabel={t(k.titleKey as never)}
                  onPress={() => { setKind(k.key); feedback.select(); }}
                  style={styles.ttGridItem}
                >
                  <View
                    style={[
                      styles.ttCard,
                      {
                        backgroundColor: surfaceBg,
                        borderColor: activeCard ? colors.primary : cardBorder,
                        borderWidth: activeCard ? 1.8 : StyleSheet.hairlineWidth * 2,
                      },
                    ]}
                  >
                    <View style={styles.ttCardThumb}>
                      <Image source={k.image} resizeMode="cover" style={StyleSheet.absoluteFill} accessible={false} />
                      <View style={[styles.ttThumbOverlay, { backgroundColor: activeCard ? k.tint + '44' : 'rgba(18,16,24,0.18)' }]} />
                      <View style={[styles.ttCardIconBadge, { backgroundColor: activeCard ? colors.primary : 'rgba(255,255,255,0.92)' }]}>
                        <Icon name={k.icon} size={14} color={activeCard ? '#FFFFFF' : k.tint} />
                      </View>
                      <View style={[styles.ttCheckBadge, { backgroundColor: activeCard ? colors.primary : 'rgba(255,255,255,0.78)', borderColor: activeCard ? colors.primary : 'rgba(255,255,255,0.9)' }]}>
                        {activeCard ? <Icon name="checkmark" size={11} color="#FFFFFF" /> : null}
                      </View>
                    </View>
                    <Stack gap={2} style={styles.ttCardBody}>
                      <Text variant="small" weight="semibold" color={colors.text} numberOfLines={2} style={{ lineHeight: 18 }}>
                        {t(k.titleKey as never)}
                      </Text>
                      <Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{k.duration}</Text>
                    </Stack>
                  </View>
                </PressableScale>
              );
            })}
          </View>

          {(() => {
            const activeCard = kind === featuredKind.key;
            return (
              <PressableScale
                accessibilityRole="radio"
                accessibilityState={{ checked: activeCard }}
                accessibilityLabel={t(featuredKind.titleKey as never)}
                onPress={() => { setKind(featuredKind.key); feedback.select(); }}
              >
                <Row
                  gap={space.sm}
                  style={[
                    styles.ttFeaturedCard,
                    {
                      backgroundColor: surfaceBg,
                      borderColor: activeCard ? colors.primary : cardBorder,
                      borderWidth: activeCard ? 1.8 : StyleSheet.hairlineWidth * 2,
                    },
                  ]}
                >
                  <View style={styles.ttFeaturedThumb}>
                    <Image source={featuredKind.image} resizeMode="cover" style={StyleSheet.absoluteFill} accessible={false} />
                    <View style={[styles.ttCardIconBadge, { backgroundColor: activeCard ? colors.primary : 'rgba(255,255,255,0.92)' }]}>
                      <Icon name={featuredKind.icon} size={13} color={activeCard ? '#FFFFFF' : featuredKind.tint} />
                    </View>
                  </View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Row gap={6} align="center">
                      <Text variant="small" weight="semibold" color={colors.text}>
                        {t(featuredKind.titleKey as never)}
                      </Text>
                      <Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>· {featuredKind.duration}</Text>
                    </Row>
                    <Text variant="caption" muted numberOfLines={1}>{featuredKind.subtitle}</Text>
                  </Stack>
                  <View
                    style={[
                      styles.ttRadio,
                      {
                        backgroundColor: activeCard ? colors.primary : 'transparent',
                        borderColor: activeCard ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    {activeCard ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}
                  </View>
                </Row>
              </PressableScale>
            );
          })()}
        </Stack>

        <Stack gap={space.sm}>
          <Button size="lg" label={t('connection.togetherStart')} icon="heart-outline" loading={busy} onPress={() => void start()} />
          <Row gap={8} align="center" style={styles.ttCalmRow}>
            <View style={[styles.ttCalmIcon, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : colors.surfaceMuted }]}>
              <Icon name="leaf-outline" size={14} color={colors.primaryText} />
            </View>
            <Text variant="caption" muted style={{ flex: 1, lineHeight: 18 }}>
              {t('connection.togetherSafe')}
            </Text>
          </Row>
        </Stack>
      </Stack>
    );
  }
  const s: TogetherSessionDetails = session;
  const step = s.steps[s.currentStep] ?? s.steps[0];
  const lastStep = s.currentStep >= s.steps.length - 1;
  const elapsed = s.acceptedAt ? Math.max(0, Math.floor((now - s.acceptedAt) / 1000)) : 0;
  if (s.status === 'invited' && s.isInviter) {
    return (
      <Stack gap={space.lg}>
        {hero}
        <Surface style={{ gap: space.sm, alignItems: 'center', borderRadius: 24 }}>
          <Text variant="headline" center>{s.title}</Text>
          <Text variant="small" muted center>{t('connection.togetherInvitedHint', { name: partnerName })}</Text>
          <Pill tone="accentSoft" icon="mail-outline" label={t('connection.togetherInvited')} />
          <Stack gap={6} style={{ width: '100%', paddingVertical: 4 }}>
            {s.steps.map((st, i) => <Row key={st.key} gap={space.xs}><Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>{i + 1}.</Text><Text variant="small" style={{ flex: 1 }}>{st.title}</Text></Row>)}
          </Stack>
          <Button variant="outline" label={t('connection.togetherLeave')} loading={busy} onPress={() => void act('leave')} />
        </Surface>
      </Stack>
    );
  }
  if (s.status === 'invited') {
    return (
      <Stack gap={space.lg}>
        {hero}
        <Surface style={{ gap: space.sm, alignItems: 'center', borderRadius: 24 }}>
          <PersonLabel name={partnerName} role={partnerRole} size={28} caption={t('connection.togetherInvited')} />
          <Text variant="headline" center>{s.title}</Text>
          <Text variant="small" muted center>{s.steps.length} gentle steps · {t('connection.togetherSafe')}</Text>
          <Row gap={space.xs} style={{ width: '100%' }}>
            <Button label={t('connection.togetherAccept')} icon="heart-outline" loading={busy} onPress={() => void act('accept')} style={{ flex: 1 }} />
            <Button variant="outline" label={t('connection.togetherDecline')} loading={busy} onPress={() => void act('decline')} style={{ flex: 1 }} />
          </Row>
        </Surface>
      </Stack>
    );
  }
  if (s.status === 'active') {
    return (
      <Stack gap={space.lg}>
        <Surface style={{ gap: space.sm }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={space.xs}><Icon name="heart-circle-outline" size={18} color={colors.primaryText} /><Text variant="label" color={colors.primaryText}>{t('connection.togetherActive')}</Text></Row>
            <Pill tone="accentSoft" label={`${String(Math.floor(elapsed / 60)).padStart(2, '0')}:${String(elapsed % 60).padStart(2, '0')}`} />
          </Row>
          <Text variant="headline">{s.title}</Text>
          <ProgressBar value={(s.currentStep + 1) / s.steps.length} label={s.title} />
          <Text variant="caption" muted>{t('connection.togetherStep', { current: s.currentStep + 1, total: s.steps.length })}</Text>
          <Row gap={space.xs} wrap>
            <PersonLabel name={myName} role={myRole} size={22} />
            <PersonLabel name={partnerName} role={partnerRole} size={22} />
          </Row>
        </Surface>
        <Surface tone="accentSoft" style={{ gap: space.xs }}>
          <Text variant="label" color={colors.primaryText}>{step?.title}</Text>
          <Text variant="headline" style={{ fontSize: 21, lineHeight: 29 }}>{step?.prompt}</Text>
        </Surface>
        <TextField label={t('connection.togetherResponse')} placeholder={step?.placeholder ?? t('connection.answerPlaceholderShort')} value={response} onChangeText={setResponse} multiline maxLength={1000} />
        {(s.responses?.length ?? 0) > 0 ? (
          <Stack gap={space.xs}>
            {s.responses!.slice(-4).map((r, i) => (
              <Surface key={`${r.createdAt}-${i}`} style={{ gap: 2 }}>
                <Text variant="caption" muted>{r.userId === me?.user.id ? t('common.you') : partnerName} · {t('connection.togetherStep', { current: r.step + 1, total: s.steps.length })}</Text>
                <Text variant="small">{r.response}</Text>
              </Surface>
            ))}
          </Stack>
        ) : null}
        <Row gap={space.xs}>
          <Button label={lastStep ? t('connection.togetherComplete') : t('connection.togetherAdvance')} icon={lastStep ? 'checkmark-circle-outline' : 'arrow-forward-outline'} loading={busy}
            onPress={() => void act(lastStep ? 'complete' : 'advance', { baseVersion: s.version, response: response.trim() || null })} style={{ flex: 1 }} />
          <Button variant="outline" label={t('connection.togetherLeave')} onPress={() => setConfirmLeave(true)} />
        </Row>
        <Text variant="caption" muted center>{t('connection.togetherSafe')}</Text>
        <Dialog visible={confirmLeave} title={t('connection.togetherLeave')} body={t('connection.togetherSafe')} confirmLabel={t('connection.togetherLeave')} loading={busy} onConfirm={() => void act('leave')} onClose={() => setConfirmLeave(false)} />
      </Stack>
    );
  }
  const ended = s.status === 'completed';
  return (
    <Stack gap={space.lg}>
      {hero}
      <Surface style={{ gap: space.sm, alignItems: 'center' }}>
        <CategoryCover category={ended ? 'love' : 'everyday'} width={w} height={130} />
        <Text variant="headline" center>{ended ? t('connection.togetherCompleted') : t('connection.togetherNoActivity')}</Text>
        <Text variant="small" muted center>{ended ? t('connection.togetherCompletedHint') : t('connection.togetherNoActivityHint')}</Text>
        {ended ? <Pill tone="successSoft" icon="checkmark-circle" label={t('connection.togetherStep', { current: s.steps.length, total: s.steps.length })} /> : null}
        <Row gap={space.xs} style={{ width: '100%' }}>
          <Button label={t('connection.togetherStartAgain')} icon="refresh-outline" loading={busy} onPress={() => void act('restart')} style={{ flex: 1 }} />
          <Button variant="secondary" label={t('connection.backToConnect')} onPress={() => router.replace('/connect')} style={{ flex: 1 }} />
        </Row>
      </Surface>
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Long distance                                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

export function LongDistanceScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const w = useW();
  const q = useQuery({ queryKey: ['longDistance'], queryFn: api.longDistance.get });
  const [slots, setSlots] = useState<string[]>([]);
  const [slotText, setSlotText] = useState('');
  const [share, setShare] = useState(false);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (loaded || !q.data) return;
    setLoaded(true); setSlots(q.data.myAvailability.slots); setShare(q.data.myAvailability.share);
  }, [q.data, loaded]);
  const update = useAction((input: Record<string, unknown>) => api.longDistance.update(input as never), {
    invalidate: [['longDistance'], ['overview']],
    onDone: () => { feedback.light(); queryClient.invalidateQueries({ queryKey: ['longDistance'] }); },
  });
  const quick = useAction((key: string) => api.interactions.send(key, null), {
    invalidate: [['interactions'], ['inbox'], ['overview']],
    onDone: () => { feedback.success(); toast({ message: t('connection.gestureSent'), tone: 'success' }); },
  });
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const addSlot = () => {
    const next = slotText.trim();
    if (!next) return;
    const merged = [...new Set([...slots, next])].slice(0, 20);
    setSlots(merged); setSlotText('');
    update.mutate({ slots: merged });
  };
  const saveAvailability = (nextShare: boolean, nextSlots: string[]) => {
    setShare(nextShare); update.mutate({ shareAvailability: nextShare, slots: nextSlots });
  };
  return (
    <Stack gap={space.lg}>
      <View style={[styles.celestial, { backgroundColor: colors.feature.future }]}>
        <CategoryCover category="distance" width={w} height={150} />
        <Stack gap={2} style={{ padding: space.md, alignItems: 'center' }}>
          <Text variant="label" color={colors.primaryText}>{t('connection.longDistanceTitle')}</Text>
          <Text variant="display" style={{ fontSize: 28, lineHeight: 34, textAlign: 'center' }}>{t('connection.longDistanceTagline')}</Text>
        </Stack>
      </View>
      {!d.enabled ? (
        <Surface style={{ gap: space.sm }}>
          <Text variant="small" muted>{t('connection.longDistancePrivacy')}</Text>
          <Button label={t('connection.longDistanceEnable')} icon="airplane-outline" loading={update.isPending} onPress={() => update.mutate({ enabled: true })} />
        </Surface>
      ) : (
        <>
          <Surface style={{ gap: space.sm }}>
            <Row gap={space.sm}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="label" muted>{t('connection.longDistanceMyTime')}</Text>
                <Text variant="title">{d.myLocalTime}</Text>
                <Text variant="caption" muted>{d.myTimeZone.replace(/_/g, ' ')}</Text>
              </Stack>
              <Icon name="swap-horizontal-outline" size={21} color={colors.primaryText} />
              <Stack gap={2} style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text variant="label" muted>{t('connection.longDistancePartnerTime', { name: partnerName })}</Text>
                <Text variant="title">{d.partnerLocalTime ?? '—'}</Text>
                <Text variant="caption" muted>{(d.partnerTimeZone ?? '').replace(/_/g, ' ')}</Text>
              </Stack>
            </Row>
            {d.reunionDays !== null ? (
              <Surface tone="accentSoft" style={{ gap: 2, alignItems: 'center' }}>
                <Text variant="caption" muted>{t('connection.longDistanceCountdown')}</Text>
                <Text variant="numeric">{d.reunionDays}</Text>
                {d.reunionDate ? <Text variant="small" muted>{formatDate(d.reunionDate)}</Text> : null}
              </Surface>
            ) : null}
            <DateField label={t('connection.longDistanceReunion')} value={d.reunionDate} onChange={(date) => update.mutate({ reunionDate: date })} />
          </Surface>
          <Section title={t('connection.longDistanceAvailability')}>
            <Surface style={{ gap: space.sm }}>
              <Toggle label={t('connection.longDistanceShareAvailability', { name: partnerName })} value={share} onChange={(v) => saveAvailability(v, slots)} />
              <Row wrap gap={space.xs}>
                {slots.map((slot) => (
                  <Chip key={slot} label={slot} selected onPress={() => { const next = slots.filter((x) => x !== slot); setSlots(next); update.mutate({ slots: next }); }} />
                ))}
              </Row>
              <Row gap={space.xs} align="flex-end">
                <View style={{ flex: 1 }}><TextField label={t('connection.longDistanceSlots')} placeholder={t('connection.longDistanceSlotPlaceholder')} value={slotText} onChangeText={setSlotText} maxLength={80} /></View>
                <Button size="sm" variant="secondary" label={t('connection.longDistanceAddSlot')} disabled={!slotText.trim()} onPress={addSlot} style={{ marginBottom: 4 }} />
              </Row>
              <Stack gap={2}>
                <Text variant="small" weight="semibold">{t('connection.sharedPreferences', { name: partnerName })}</Text>
                {d.partnerAvailability ? (
                  <Row wrap gap={space.xs}>{d.partnerAvailability.slots.length ? d.partnerAvailability.slots.map((s) => <Pill key={s} tone="surfaceMuted" label={s} />) : <Text variant="small" muted>—</Text>}</Row>
                ) : <Text variant="small" muted>{t('connection.longDistancePartnerHidden')}</Text>}
              </Stack>
            </Surface>
          </Section>
          <Section title={t('connection.longDistanceIdeas')}>
            <Row wrap gap={space.xs}>
              <Button size="sm" variant="secondary" icon="sunny-outline" label={t('connection.longDistanceQuickMorning')} loading={quick.isPending} onPress={() => quick.mutate('good-morning')} />
              <Button size="sm" variant="secondary" icon="moon-outline" label={t('connection.longDistanceQuickNight')} loading={quick.isPending} onPress={() => quick.mutate('good-night')} />
              <Button size="sm" variant="secondary" icon="mail-outline" label={t('connection.longDistancePostcard')} onPress={() => router.push('/connect/postcard-studio')} />
              <Button size="sm" variant="secondary" icon="chatbubbles-outline" label={t('connection.longDistancePack')} onPress={() => router.push('/connect/pack?key=long-distance-love')} />
              <Button size="sm" variant="secondary" icon="calendar-outline" label={t('connection.dateIdeasTitle')} onPress={() => router.push('/connect/date-ideas')} />
              <Button size="sm" variant="secondary" icon="hourglass-outline" label={t('connection.futureTitle')} onPress={() => router.push('/connect/future-letter')} />
            </Row>
          </Section>
          <Text variant="caption" muted center>{t('connection.longDistancePrivacy')}</Text>
          <Button variant="outline" label={t('connection.longDistanceDisable')} loading={update.isPending} onPress={() => update.mutate({ enabled: false })} />
        </>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Date ideas                                                                                                  */
/* ---------------------------------------------------------------------------------------------------------- */

const dateCategoryArt: Record<string, string> = { at_home: 'everyday', outdoor: 'fun', budget: 'everyday', creative: 'growth', cooking: 'gratitude', long_distance: 'distance', weekend: 'fun', anniversary: 'love', family: 'family', meaningful: 'deep', kindness: 'gratitude' };

export function DateIdeasScreen() {
  const me = useMe().data;
  const { partnerName } = usePeople(me);
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const q = useQuery({ queryKey: ['dateIdeas'], queryFn: () => api.dateIdeas.list() });
  const [category, setCategory] = useState<string | null>(null);
  const [ldOnly, setLdOnly] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [plannedFor, setPlannedFor] = useState<string | null>(null);
  const act = useAction(({ id, input }: { id: string; input: { action: 'save' | 'unsave' | 'suggest' | 'accept' | 'decline' | 'plan' | 'complete' | 'reset'; note?: string | null; plannedFor?: string | null } }) => api.dateIdeas.action(id, input), {
    invalidate: [['dateIdeas'], ['overview'], ['timeline'], ['inbox']],
    onDone: () => { setExpanded(null); setNote(''); setPlannedFor(null); feedback.light(); },
  });
  if (q.isLoading) return <Loading layout="cards" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const data = q.data;
  const stateOf = (id: string): CoupleDateIdea | undefined => data.mine.find((m) => m.ideaId === id);
  const plans = data.ideas.filter((i) => { const st = stateOf(i.id); return st && ['accepted', 'planned', 'suggested'].includes(st.status); });
  const filtered = data.ideas.filter((idea) => (!category || idea.category === category) && (!ldOnly || idea.longDistance));
  const ideas = category || ldOnly ? filtered : filtered.slice(0, 18);
  const costLabel = { free: t('connection.dateIdeaCostFree'), low: t('connection.dateIdeaCostLow'), moderate: t('connection.dateIdeaCostModerate') };
  const statusLabel = (status: CoupleDateIdea['status']) => t(({
    saved: 'connection.dateIdeasSaved', suggested: 'connection.dateIdeasSuggested', accepted: 'connection.dateIdeasPlanned',
    declined: 'connection.dateIdeasDecline', planned: 'connection.dateIdeasPlanned', completed: 'connection.dateIdeasCompleted',
  } as const)[status] as never);
  const renderIdea = (idea: DateIdea) => {
    const state = stateOf(idea.id);
    const ownSuggestion = state?.status === 'suggested' && state.suggestedBy === me?.user.id;
    const partnerSuggestion = state?.status === 'suggested' && state.suggestedBy !== me?.user.id;
    const isOpen = expanded === idea.id;
    const canPlan = state?.status === 'accepted' || state?.status === 'planned';
    return (
      <Surface key={idea.id} style={{ gap: space.sm }}>
        <Row gap={space.sm} align="flex-start">
          <CategoryCover category={dateCategoryArt[idea.category] ?? 'love'} width={72} height={72} />
          <Stack gap={3} style={{ flex: 1 }}>
            <Row gap={space.xs} wrap style={{ justifyContent: 'space-between' }}>
              <Text variant="cardTitle" style={{ flexShrink: 1 }}>{idea.title}</Text>
              {state ? <Pill tone={state.status === 'completed' ? 'successSoft' : state.status === 'planned' ? 'accentSoft' : state.status === 'suggested' ? 'rewardSoft' : 'surfaceMuted'} label={statusLabel(state.status)} /> : null}
            </Row>
            <Text variant="small" muted>{idea.description}</Text>
            <Row gap={space.xs} wrap>
              <Pill tone="surfaceMuted" icon="time-outline" label={t('connection.dateIdeasDuration', { minutes: idea.durationMinutes })} />
              <Pill tone="surfaceMuted" label={costLabel[idea.costCategory]} />
              <Pill tone="surfaceMuted" icon={idea.setting === 'indoor' ? 'home-outline' : idea.setting === 'outdoor' ? 'leaf-outline' : 'compass-outline'} label={t(idea.setting === 'indoor' ? 'connection.dateIdeasIndoor' : idea.setting === 'outdoor' ? 'connection.dateIdeasOutdoor' : 'connection.dateIdeasEither')} />
              {idea.longDistance ? <Pill tone="surfaceMuted" icon="airplane-outline" label={t('connection.dateIdeasLongDistance')} /> : null}
            </Row>
            {idea.preparation ? <Text variant="caption" muted>{t('connection.dateIdeasPreparation')}: {idea.preparation}</Text> : null}
            {state?.plannedFor ? <Text variant="caption" muted>{t('connection.dateIdeasPlannedFor')}: {formatDate(state.plannedFor)}</Text> : null}
            {state?.note ? <Text variant="caption" muted>“{state.note}”</Text> : null}
            {ownSuggestion ? <Text variant="caption" muted>{t('connection.dateIdeasSuggestedByYou', { name: partnerName })}</Text> : null}
            {partnerSuggestion ? <Text variant="caption" muted>{t('connection.dateIdeasSuggestedBy', { name: partnerName })}</Text> : null}
          </Stack>
        </Row>
        {isOpen ? (
          <Stack gap={space.xs}>
            <TextField label={t('connection.dateIdeasSuggestNote')} value={note} onChangeText={setNote} maxLength={400} />
            {canPlan ? <DateField label={t('connection.dateIdeasPlannedFor')} value={plannedFor} onChange={setPlannedFor} /> : null}
            <Row gap={space.xs} wrap>
              {!state || state.status === 'declined' || state.status === 'saved' ? <Button size="sm" label={t('connection.dateIdeasSuggest', { name: partnerName })} icon="paper-plane-outline" loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'suggest', note: note.trim() || null } })} /> : null}
              {canPlan ? <Button size="sm" variant="secondary" icon="calendar-outline" label={t('connection.dateIdeasPlan')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'plan', note: note.trim() || null, plannedFor } })} /> : null}
              <Button size="sm" variant="outline" label={t('common.cancel')} onPress={() => setExpanded(null)} />
            </Row>
          </Stack>
        ) : (
          <Row gap={space.xs} wrap>
            {!state || state.status === 'declined' ? <Button size="sm" variant="secondary" icon="bookmark-outline" label={t('connection.dateIdeasSave')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'save' } })} /> : null}
            {state?.status === 'saved' ? (
              <>
                <Button size="sm" icon="paper-plane-outline" label={t('connection.dateIdeasSuggest', { name: partnerName })} onPress={() => setExpanded(idea.id)} />
                <Button size="sm" variant="outline" label={t('connection.dateIdeasUnsave')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'unsave' } })} />
              </>
            ) : null}
            {partnerSuggestion ? (
              <>
                <Button size="sm" icon="checkmark-outline" label={t('connection.dateIdeasAccept')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'accept' } })} />
                <Button size="sm" variant="outline" label={t('connection.dateIdeasDecline')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'decline' } })} />
              </>
            ) : null}
            {canPlan ? (
              <>
                <Button size="sm" variant="secondary" icon="calendar-outline" label={t('connection.dateIdeasPlan')} onPress={() => setExpanded(idea.id)} />
                <Button size="sm" icon="checkmark-circle-outline" label={t('connection.dateIdeasComplete')} loading={act.isPending} onPress={() => act.mutate({ id: idea.id, input: { action: 'complete' } })} />
              </>
            ) : null}
            {state?.status === 'declined' ? <Button size="sm" variant="tertiary" icon="refresh-outline" label={t('connection.dateIdeasUnsave')} onPress={() => act.mutate({ id: idea.id, input: { action: 'reset' } })} /> : null}
          </Row>
        )}
      </Surface>
    );
  };
  void toast;
  return (
    <Stack gap={space.lg}>
      <Row gap={space.sm} style={[styles.hero, { backgroundColor: colors.feature.connect }]}>
        <CategoryCover category="fun" width={90} height={90} />
        <Stack gap={2} style={{ flex: 1 }}>
          <Text variant="headline">{t('connection.dateIdeasTitle')}</Text>
          <Text variant="small" muted>{t('connection.dateIdeasSubtitle')}</Text>
        </Stack>
      </Row>
      <Row wrap gap={space.xs}>
        <Chip label={t('connection.dateIdeasAll')} selected={!category} onPress={() => setCategory(null)} />
        {data.categories.map((c) => <Chip key={c.key} label={c.title} selected={category === c.key} onPress={() => setCategory(category === c.key ? null : c.key)} />)}
      </Row>
      <Toggle label={t('connection.dateIdeasLongDistance')} value={ldOnly} onChange={setLdOnly} />
      {plans.length ? <Section title={t('connection.dateIdeasPlans')}><Stack gap={space.sm}>{plans.map(renderIdea)}</Stack></Section> : null}
      <Section title={category ? data.categories.find((c) => c.key === category)?.title ?? t('connection.dateIdeasTitle') : t('connection.dateIdeasTitle')}>
        {!ideas.length ? <EmptyState art="calendar" title={t('screens.connect.date-ideas.emptyTitle')} compact /> : <Stack gap={space.sm}>{ideas.map(renderIdea)}</Stack>}
      </Section>
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Inbox                                                                                                       */
/* ---------------------------------------------------------------------------------------------------------- */

const inboxTypes: { key: InboxItem['type']; labelKey: string }[] = [
  { key: 'love_note', labelKey: 'connection.inboxTypeLoveNote' }, { key: 'future_letter', labelKey: 'connection.inboxTypeFutureLetter' },
  { key: 'interaction', labelKey: 'connection.inboxTypeInteraction' }, { key: 'appreciation', labelKey: 'connection.inboxTypeAppreciation' },
  { key: 'postcard', labelKey: 'connection.inboxTypePostcard' }, { key: 'voice_letter', labelKey: 'connection.inboxTypeVoiceLetter' },
  { key: 'open_when', labelKey: 'connection.inboxTypeOpenWhen' }, { key: 'drawing', labelKey: 'connection.inboxTypeDrawing' },
];

function InboxArt({ item }: { item: InboxItem }) {
  switch (item.type) {
    case 'postcard': return <PostcardArt templateKey={String(item.meta?.templateKey ?? 'thinking-sun')} width={84} height={68} />;
    case 'voice_letter': return <VoiceCoverArt coverKey={String(item.meta?.coverKey ?? 'voice-cover-1')} size={68} />;
    case 'interaction': return <InteractionArt interactionKey={String(item.meta?.interactionKey ?? 'heart')} size={68} />;
    case 'appreciation': return <AppreciationArt width={84} height={68} />;
    case 'love_note': return <StationeryArt stationeryKey={null} variant="envelope" width={84} height={68} />;
    case 'open_when': return <StationeryArt stationeryKey="far-away" variant="envelope" width={84} height={68} />;
    case 'drawing': return <CategoryCover category="fun" width={84} height={68} />;
    default: return <CategoryCover category="future" width={84} height={68} />;
  }
}

export function InboxScreen() {
  const { colors, feedback } = useTheme();
  const [type, setType] = useState<InboxItem['type'] | null>(null);
  const [view, setView] = useState<'all' | 'saved' | 'archived'>('all');
  const q = useQuery({ queryKey: ['inbox', type, view], queryFn: () => api.inbox.list({ type: type ?? undefined, archived: view === 'archived', saved: view === 'saved' }) });
  const act = useAction(({ item, action }: { item: InboxItem; action: 'archive' | 'unarchive' | 'save' | 'unsave' }) => api.inbox.action(item.type, item.sourceId, action), {
    invalidate: [['inbox'], ['overview']], onDone: () => feedback.light(),
  });
  if (q.isLoading) return <Loading layout="list" />;
  if (q.isError || !q.data) return <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const data = q.data;
  return (
    <Stack gap={space.md}>
      <Row gap={space.xs} wrap>
        <Chip label={t('connection.inboxAll')} selected={!type} onPress={() => setType(null)} />
        {inboxTypes.map((x) => <Chip key={x.key} label={`${t(x.labelKey as never)}${data.counts[x.key] ? ` · ${data.counts[x.key]}` : ''}`} selected={type === x.key} onPress={() => setType(type === x.key ? null : x.key)} />)}
      </Row>
      <Segmented value={view} onChange={setView} options={[{ value: 'all', label: t('connection.inboxUnread') + (data.unread ? ` · ${data.unread}` : '') }, { value: 'saved', label: t('connection.inboxSaved') }, { value: 'archived', label: t('connection.inboxArchived') }]} />
      {!data.items.length ? <EmptyState art="mail" title={t('connection.inboxEmpty')} body={t('connection.inboxEmptyBody')} /> : (
        <Stack gap={space.sm}>
          {data.items.map((item) => (
            <Surface key={item.id} style={{ gap: space.xs }}>
              <PressableScale accessibilityRole="button" accessibilityLabel={item.title} onPress={() => router.push(item.route as never)}>
                <Row gap={space.sm} align="flex-start">
                  <InboxArt item={item} />
                  <Stack gap={3} style={{ flex: 1 }}>
                    <Row gap={space.xs} wrap>
                      <Text weight="semibold" style={{ flexShrink: 1 }}>{item.title}</Text>
                      {!item.opened && view !== 'archived' ? <Pill tone="accentSoft" label={t('connection.inboxUnread')} /> : null}
                      {item.saved ? <Pill tone="rewardSoft" icon="bookmark" label={t('connection.inboxSaved')} /> : null}
                    </Row>
                    {item.preview ? <Text variant="small" muted numberOfLines={2}>{item.preview}</Text> : null}
                    <Text variant="caption" muted>{item.actorName ? `${item.actorName} · ` : ''}{when(item.createdAt)}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={17} color={colors.textMuted} />
                </Row>
              </PressableScale>
              <Row gap={space.xs} wrap>
                <Button size="sm" variant="secondary" icon="mail-open-outline" label={t('connection.inboxOpen')} onPress={() => router.push(item.route as never)} />
                <Button size="sm" variant="tertiary" icon={item.saved ? 'bookmark' : 'bookmark-outline'} label={item.saved ? t('connection.inboxUnsave') : t('connection.inboxSave')} onPress={() => act.mutate({ item, action: item.saved ? 'unsave' : 'save' })} />
                {view === 'archived' ? <Button size="sm" variant="tertiary" icon="arrow-undo-outline" label={t('connection.inboxUnarchive')} onPress={() => act.mutate({ item, action: 'unarchive' })} /> : <Button size="sm" variant="tertiary" icon="archive-outline" label={t('connection.inboxArchive')} onPress={() => act.mutate({ item, action: 'archive' })} />}
              </Row>
            </Surface>
          ))}
        </Stack>
      )}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Monthly recap                                                                                               */
/* ---------------------------------------------------------------------------------------------------------- */

function monthOffset(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y!, m! - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function RecapScreen() {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const currentMonth = new Date().toISOString().slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const candidates = useQuery({ queryKey: ['recapCandidates', month], queryFn: () => api.connection.recapCandidates(month) });
  const existing = useQuery({ queryKey: ['recap', month], queryFn: () => api.connection.recap(month) });
  const recaps = useQuery({ queryKey: ['recaps'], queryFn: api.connection.recaps });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState('Our month together');
  const [note, setNote] = useState('');
  const [loadedKey, setLoadedKey] = useState('');
  useEffect(() => {
    const key = `${month}:${existing.data ? 'saved' : 'new'}`;
    if (loadedKey === key) return;
    if (existing.isLoading) return;
    setLoadedKey(key);
    const r = existing.data?.recap;
    setSelected(new Set(r?.items.map((i) => i.id) ?? []));
    setTitle(r?.title ?? 'Our month together');
    setNote(r?.note ?? '');
  }, [month, existing.data, existing.isLoading, loadedKey]);
  const save = useAction(() => {
    const chosen = (candidates.data?.items ?? []).filter((i) => selected.has(i.id)).map((i) => ({ type: i.type, id: i.id, title: i.title, subtitle: i.subtitle }));
    return api.connection.saveRecap({ month, title: title.trim() || 'Our month together', note: note.trim() || null, items: chosen });
  }, { invalidate: [['recap'], ['recapCandidates'], ['recaps'], ['timeline']], onDone: () => { feedback.success(); toast({ message: t('connection.recapSaved'), tone: 'success' }); } });
  const remove = useAction(() => api.connection.deleteRecap(existing.data?.recap?.id ?? ''), { invalidate: [['recap'], ['recaps']], onDone: () => { feedback.light(); toast({ message: t('common.saved'), tone: 'success' }); } });
  const toggle = (id: string) => { feedback.select(); setSelected((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; }); };
  const items = candidates.data?.items ?? [];
  const selectedItems = items.filter((i) => selected.has(i.id));
  return (
    <Stack gap={space.lg}>
      <Row gap={space.xs} style={{ justifyContent: 'space-between' }}>
        <IconButton icon="chevron-back" label={t('common.previousMonth')} variant="tonal" size={38} onPress={() => setMonth(monthOffset(month, -1))} />
        <Text variant="headline" style={{ flex: 1, textAlign: 'center' }}>{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</Text>
        <IconButton icon="chevron-forward" label={t('common.nextMonth')} variant="tonal" size={38} onPress={() => setMonth(monthOffset(month, 1))} />
      </Row>
      <Text variant="small" muted>{t('connection.recapSubtitle')}</Text>
      {candidates.isLoading ? <Loading layout="list" /> : candidates.isError ? <ErrorState message={errorText(candidates.error)} onRetry={() => void candidates.refetch()} /> : !items.length ? (
        <EmptyState art="memories" title={t('connection.recapEmptyCandidates')} body={t('connection.recapPRivateNote')} />
      ) : (
        <>
          <Section title={t('connection.recapSelectCandidates')}>
            <Stack gap={space.xs}>
              {items.map((c) => {
                const on = selected.has(c.id);
                return (
                  <PressableScale key={c.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={c.title} onPress={() => toggle(c.id)}>
                    <Row gap={space.sm} align="flex-start" style={[styles.candidate, { backgroundColor: on ? colors.primarySoft : colors.surface, borderColor: on ? colors.primary : colors.border }]}>
                      <Icon name={on ? 'checkmark-circle' : 'ellipse-outline'} size={20} color={on ? colors.primaryText : colors.textMuted} />
                      <Stack gap={1} style={{ flex: 1 }}>
                        <Text variant="small" weight="semibold">{c.title}</Text>
                        <Text variant="caption" muted>{c.subtitle} · {when(c.createdAt, { day: 'numeric', month: 'short' })}</Text>
                      </Stack>
                    </Row>
                  </PressableScale>
                );
              })}
            </Stack>
          </Section>
          <Surface style={{ gap: space.sm }}>
            <Text variant="heading">{t('connection.recapPreview')}</Text>
            <TextField label={t('connection.recapTitleLabel')} value={title} onChangeText={setTitle} maxLength={100} placeholder={t('connection.recapTitlePlaceholder')} />
            <TextField label={t('connection.recapNoteLabel')} value={note} onChangeText={setNote} maxLength={600} multiline placeholder={t('connection.recapNotePlaceholder')} />
            {selectedItems.length ? selectedItems.map((i) => (
              <Row key={i.id} gap={space.xs} align="flex-start"><Icon name="heart" size={13} color={colors.primaryText} /><Text variant="small" style={{ flex: 1 }}>{i.title}</Text></Row>
            )) : <Text variant="small" muted>{t('connection.recapSelectCandidates')}</Text>}
          </Surface>
          <Text variant="caption" muted center>{t('connection.recapPRivateNote')}</Text>
          <Row gap={space.xs}>
            <Button label={t('connection.recapSave')} icon="bookmark-outline" loading={save.isPending} disabled={!selectedItems.length} onPress={() => save.mutate(undefined)} style={{ flex: 1 }} />
            {existing.data?.recap ? <Button variant="outline" icon="trash-outline" label={t('connection.recapDelete')} loading={remove.isPending} onPress={() => remove.mutate(undefined)} /> : null}
          </Row>
        </>
      )}
      {(recaps.data?.items.length ?? 0) > 0 ? (
        <Section title={t('connection.recapTitle')}>
          <Stack gap={space.xs}>
            {recaps.data!.items.map((r: ConnectionRecap) => (
              <PressableScale key={r.id} accessibilityRole="button" accessibilityLabel={r.title} onPress={() => setMonth(r.month)}>
                <Row gap={space.sm} style={[styles.candidate, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                  <CategoryCover category="memories" width={48} height={48} />
                  <Stack gap={1} style={{ flex: 1 }}>
                    <Text weight="semibold">{r.title}</Text>
                    <Text variant="caption" muted>{formatDate(`${r.month}-01`, { month: 'long', year: 'numeric' })} · {r.items.length} {t('connection.recapSelected')}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={16} color={colors.textMuted} />
                </Row>
              </PressableScale>
            ))}
          </Stack>
        </Section>
      ) : null}
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Custom ritual editor                                                                                        */
/* ---------------------------------------------------------------------------------------------------------- */

export function RitualEditorScreen() {
  const params = useLocalSearchParams<{ key?: string }>();
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const rituals = useQuery({ queryKey: ['rituals'], queryFn: api.rituals.list });
  const existing = rituals.data?.items.find((r) => r.key === params.key && r.custom);
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [period, setPeriod] = useState<'morning' | 'evening' | 'weekly'>('weekly');
  const [scheduleNote, setScheduleNote] = useState('');
  const [steps, setSteps] = useState<{ key: string; label: string; placeholder: string }[]>([{ key: 's1', label: '', placeholder: '' }]);
  const [active, setActive] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (loaded || !existing) return;
    setLoaded(true);
    setName(existing.title); setPeriod(existing.period); setScheduleNote(existing.scheduleNote ?? '');
    setSteps(existing.steps.length ? existing.steps.map((s, i) => ({ key: s.key || `s${i + 1}`, label: s.label, placeholder: s.placeholder })) : [{ key: 's1', label: '', placeholder: '' }]);
  }, [existing, loaded]);
  const updateStep = (index: number, patch: Partial<{ label: string; placeholder: string }>) => setSteps((prev) => prev.map((s, i) => i === index ? { ...s, ...patch } : s));
  const save = async () => {
    const clean = steps.filter((s) => s.label.trim()).map((s, i) => ({ key: s.key || `s${i + 1}`, label: s.label.trim(), placeholder: s.placeholder.trim() }));
    if (name.trim().length < 2 || !clean.length) { toast({ message: t('connection.ritualSteps'), tone: 'info' }); return; }
    setBusy(true);
    try {
      if (params.key) await api.rituals.updateCustom(params.key, { name: name.trim(), period, scheduleNote: scheduleNote.trim() || null, steps: clean, active });
      else await api.rituals.createCustom({ name: name.trim(), period, scheduleNote: scheduleNote.trim() || null, steps: clean, active });
      await queryClient.invalidateQueries({ queryKey: ['rituals'] });
      feedback.success(); toast({ message: t('connection.ritualSaved'), tone: 'success' });
      router.replace('/connect/rituals');
    } catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!params.key) return;
    setBusy(true);
    try { await api.rituals.deleteCustom(params.key); await queryClient.invalidateQueries({ queryKey: ['rituals'] }); toast({ message: t('connection.ritualDeleted'), tone: 'success' }); router.replace('/connect/rituals'); }
    catch (e) { toast({ message: errorText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  return (
    <Stack gap={space.lg}>
      <Surface style={{ gap: space.sm }}>
        <TextField label={t('connection.ritualName')} placeholder={t('connection.ritualNamePlaceholder')} value={name} onChangeText={setName} maxLength={80} />
        <Stack gap={space.xs}>
          <Text variant="small" weight="semibold">{t('connection.ritualPeriod')}</Text>
          <Row gap={space.xs}>
            {([['morning', 'connection.morning'], ['evening', 'connection.evening'], ['weekly', 'connection.weekly']] as const).map(([key, label]) => <Chip key={key} label={t(label)} selected={period === key} onPress={() => setPeriod(key)} />)}
          </Row>
        </Stack>
        <TextField label={t('connection.ritualScheduleNote')} placeholder={t('connection.ritualSchedulePlaceholder')} value={scheduleNote} onChangeText={setScheduleNote} maxLength={120} />
        <Toggle label={t('connection.ritualActive')} value={active} onChange={setActive} />
      </Surface>
      <Section title={t('connection.ritualSteps')}>
        <Stack gap={space.sm}>
          {steps.map((s, i) => (
            <Surface key={`${s.key}-${i}`} style={{ gap: space.xs }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label" muted>{t('connection.ritualStepLabel', { n: i + 1 })}</Text>
                {steps.length > 1 ? <Button size="sm" variant="tertiary" icon="trash-outline" label={t('connection.ritualRemoveStep')} onPress={() => setSteps((prev) => prev.filter((_, idx) => idx !== i))} /> : null}
              </Row>
              <TextField label={t('connection.ritualStepLabel', { n: i + 1 })} value={s.label} onChangeText={(v) => updateStep(i, { label: v })} maxLength={120} />
              <TextField label={t('fields.note')} placeholder={t('connection.ritualStepPlaceholder')} value={s.placeholder} onChangeText={(v) => updateStep(i, { placeholder: v })} maxLength={160} />
            </Surface>
          ))}
          {steps.length < 6 ? <Button size="sm" variant="secondary" icon="add-outline" label={t('connection.ritualAddStep')} onPress={() => setSteps((prev) => [...prev, { key: `s${Date.now()}`, label: '', placeholder: '' }])} /> : null}
          <Text variant="caption" muted>{t('connection.ritualMaxSteps')}</Text>
        </Stack>
      </Section>
      <Button label={t('connection.saveRitualSettings')} icon="checkmark-outline" loading={busy} disabled={name.trim().length < 2 || !steps.some((s) => s.label.trim())} onPress={() => void save()} />
      {params.key ? <Button variant="outline" icon="trash-outline" label={t('common.delete')} loading={busy} onPress={() => void remove()} /> : null}
      <Button variant="tertiary" label={t('connection.ritualsTitle')} onPress={() => router.replace('/connect/rituals')} />
    </Stack>
  );
}

/* ---------------------------------------------------------------------------------------------------------- */
/* Personalize                                                                                                                                 */
/* ---------------------------------------------------------------------------------------------------------- */

const REVEAL_OPTIONS: [string, string][] = [['envelopes', 'connection.styleEnvelopes'], ['pages', 'connection.stylePages'], ['scrapbook', 'connection.styleScrapbook'], ['cards', 'connection.styleCards'], ['bloom', 'connection.styleBloom'], ['memory', 'connection.styleMemory']];
const MODE_OPTIONS: [string, string][] = [['quick', 'connection.modeQuick'], ['meaningful', 'connection.modeMeaningful'], ['deep', 'connection.modeDeep'], ['playful', 'connection.modePlayful'], ['long_distance', 'connection.modeLongDistance'], ['faith', 'connection.modeFaith']];

export function PersonalizeScreen() {
  const { colors, feedback } = useTheme();
  const toast = useToast();
  const settings = useQuery({ queryKey: ['recommendations'], queryFn: api.questions.recommendationSettings });
  const [dailyMode, setDailyMode] = useState('meaningful');
  const [revealStyle, setRevealStyle] = useState('envelopes');
  const [duration, setDuration] = useState<'short' | 'medium' | 'long' | null>(null);
  const [mix, setMix] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const s = settings.data?.settings;
    if (!s || loaded) return;
    setLoaded(true);
    setDailyMode(s.dailyMode ?? 'meaningful'); setRevealStyle(s.revealStyle ?? 'envelopes'); setDuration(s.preferredDuration ?? null); setMix(s.activityMix ?? []);
  }, [settings.data, loaded]);
  const save = useAction(() => api.questions.updateRecommendationSettings({ dailyMode: dailyMode as never, revealStyle: revealStyle as never, preferredDuration: duration, activityMix: mix as never[] }), {
    invalidate: [['recommendations'], ['daily'], ['discovery'], ['library'], ['overview']],
    onDone: () => { feedback.success(); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  const reset = useAction(() => api.questions.resetRecommendations(), {
    invalidate: [['recommendations'], ['daily'], ['discovery'], ['library'], ['overview']],
    onDone: () => { feedback.light(); toast({ message: t('connection.settingsSaved'), tone: 'success' }); },
  });
  if (settings.isLoading) return <Loading layout="cards" />;
  if (settings.isError) return <ErrorState message={errorText(settings.error)} onRetry={() => void settings.refetch()} />;
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted>{t('connection.personalizeIntro')}</Text>
      <Surface style={{ gap: space.sm }}>
        <Text variant="small" weight="semibold">{t('connection.personalizeDailyMode')}</Text>
        <Row wrap gap={space.xs}>{MODE_OPTIONS.map(([key, label]) => <Chip key={key} label={t(label as never)} selected={dailyMode === key} onPress={() => { setDailyMode(key); feedback.select(); }} />)}</Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeReveal')}</Text>
        <Row wrap gap={space.xs}>{REVEAL_OPTIONS.map(([key, label]) => <Chip key={key} label={t(label as never)} selected={revealStyle === key} onPress={() => { setRevealStyle(key); feedback.select(); }} />)}</Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeDuration')}</Text>
        <Row wrap gap={space.xs}>
          {([['short', 'connection.durationShort'], ['medium', 'connection.durationMedium'], ['long', 'connection.durationLong']] as const).map(([key, label]) => <Chip key={key} label={t(label)} selected={duration === key} onPress={() => setDuration(duration === key ? null : key)} />)}
        </Row>
        <Text variant="small" weight="semibold">{t('connection.personalizeMix')}</Text>
        <Row wrap gap={space.xs}>
          {(['open_question', 'multiple_choice', 'playful_preference', 'shared_reflection', 'memory_prompt', 'appreciation_prompt', 'creative_challenge', 'photo_prompt', 'voice_reflection', 'future_planning', 'acts_of_kindness', 'conversation_starter'] as const).map((a) => (
            <Chip key={a} label={a.replaceAll('_', ' ')} selected={mix.includes(a)} onPress={() => setMix((prev) => prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a])} />
          ))}
        </Row>
        <Row gap={space.xs}>
          <Button label={t('connection.personalizeSave')} loading={save.isPending} onPress={() => save.mutate(undefined)} style={{ flex: 1 }} />
          <Button variant="secondary" label={t('connection.personalizeReset')} loading={reset.isPending} onPress={() => reset.mutate(undefined)} style={{ flex: 1 }} />
        </Row>
        <Text variant="caption" muted>{t('connection.personalizeFeedbackHint')}</Text>
      </Surface>
      <ListGroup title={t('connection.discoveryTitle')}>
        <ListRow icon="airplane-outline" title={t('connection.longDistanceTitle')} onPress={() => router.push('/connect/long-distance')} />
        <ListRow icon="color-palette-outline" tone="accentSoft" title={t('connection.personalizeStudio')} onPress={() => router.push('/connect/stationery')} />
        <ListRow icon="calendar-outline" tone="rewardSoft" title={t('connection.personalizeDateIdeas')} onPress={() => router.push('/connect/date-ideas')} />
        <ListRow icon="mail-unread-outline" tone="accentSoft" title={t('connection.personalizeInbox')} onPress={() => router.push('/connect/inbox')} />
        <ListRow icon="sparkles-outline" tone="surfaceMuted" title={t('connection.personalizeRecap')} onPress={() => router.push('/connect/recap')} />
        <ListRow icon="people-outline" tone="surfaceMuted" title={t('connection.personalizeTogether')} onPress={() => router.push('/connect/together')} />
        <ListRow icon="leaf-outline" tone="surfaceMuted" title={t('connection.personalizeRitual')} onPress={() => router.push('/connect/rituals')} />
      </ListGroup>
      <Button variant="tertiary" label={t('connection.backToConnect')} onPress={() => router.replace('/connect')} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, padding: space.md, alignItems: 'center', flexDirection: 'row' },
  kindTile: { borderRadius: radius.lg, borderWidth: 1.5, padding: space.sm, alignItems: 'center', gap: space.xs, minHeight: 64, flexDirection: 'row' },
  ttHero: {
    borderRadius: 28,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 2,
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.09,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  ttHeroMedia: {
    width: '100%',
    height: 178,
    position: 'relative',
    overflow: 'hidden',
  },
  ttHeroTopBar: {
    position: 'absolute',
    top: 14,
    left: 14,
    right: 14,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ttGlassPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(20, 17, 24, 0.52)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  ttLiveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  ttHeroBody: {
    paddingHorizontal: space[5],
    paddingBottom: space[5],
    paddingTop: space.xs,
  },
  ttAvatarStack: {
    alignItems: 'center',
  },
  ttAvatarRing: {
    borderRadius: 14,
    borderWidth: 2,
    overflow: 'hidden',
  },
  ttAvatarOverlap: {
    marginLeft: -8,
  },
  ttHeroTitle: {
    fontSize: 26,
    lineHeight: 32,
  },
  ttGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: space.sm,
  },
  ttGridItem: {
    width: '48.2%',
  },
  ttCard: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  ttCardThumb: {
    width: '100%',
    height: 72,
    position: 'relative',
    overflow: 'hidden',
  },
  ttThumbOverlay: {
    ...StyleSheet.absoluteFill,
  },
  ttCardIconBadge: {
    position: 'absolute',
    left: 9,
    bottom: 9,
    width: 26,
    height: 26,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
  },
  ttCheckBadge: {
    position: 'absolute',
    right: 9,
    top: 9,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ttCardBody: {
    paddingHorizontal: 11,
    paddingVertical: 10,
    minHeight: 62,
    justifyContent: 'space-between',
  },
  ttFeaturedCard: {
    borderRadius: 20,
    padding: 10,
    alignItems: 'center',
    shadowColor: '#2B1F2E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 2,
  },
  ttFeaturedThumb: {
    width: 78,
    height: 58,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  ttRadio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
  },
  ttCalmRow: {
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  ttCalmIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  celestial: { borderRadius: radius.xl, overflow: 'hidden' },
  candidate: { borderRadius: radius.lg, borderWidth: 1.5, padding: space.sm, alignItems: 'center', flexDirection: 'row', gap: space.sm },
});
