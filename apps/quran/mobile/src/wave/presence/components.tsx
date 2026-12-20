/** Live presence on screen: the worldwide counter, globe layer controls, the region summary and the join choice. */
import { isPublicWave, type PresenceCategory, type PresenceRegion, type PresenceWaveId } from '@noor/validation';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, View } from 'react-native';
import type { StringKey } from '../../i18n';
import { useFormatTime } from '../../life';
import { useStore, useT } from '../../store';
import { useFill, useNumber, useStillness } from '../hooks';
import { Badge, Segmented } from '../prayer/surfaces';
import { REGION_LABEL } from '../regions';
import { wave } from '../tokens';
import { Choices, Glyph, Row, W } from '../ui';
import {
  endPublicly,
  participationRegion,
  PRESENCE_FILTERS,
  presenceBuilt,
  regionSummary,
  setGlobeMode,
  setPresenceFilter,
  useParticipation,
  usePresenceAvailable,
  usePresenceView,
  type PresenceFilter,
  type Visibility,
} from './index';

export const CATEGORY_LABEL: Record<PresenceCategory, StringKey> = {
  salah: 'presenceCatSalah',
  fajr: 'presenceCatFajr',
  quran: 'presenceCatQuran',
  kahf: 'presenceCatKahf',
  tahajjud: 'presenceCatTahajjud',
  adhkar: 'presenceCatAdhkar',
  ramadan: 'presenceCatRamadan',
  seasonal: 'presenceCatSeasonal',
  silent: 'presenceCatSilent',
};

/** Not colour alone: every category also has its own mark. */
export const CATEGORY_ICON: Record<PresenceCategory, Parameters<typeof Glyph>[0]['name']> = {
  salah: 'sunny-outline',
  fajr: 'partly-sunny-outline',
  quran: 'book-outline',
  kahf: 'layers-outline',
  tahajjud: 'moon-outline',
  adhkar: 'ellipse-outline',
  ramadan: 'star-outline',
  seasonal: 'calendar-outline',
  silent: 'radio-button-off-outline',
};

const FILTER_LABEL: Record<PresenceFilter, StringKey> = {
  all: 'presenceFilterAll',
  quran: 'presenceFilterQuran',
  fajr: 'presenceFilterFajr',
  salah: 'presenceFilterSalah',
  tahajjud: 'presenceFilterTahajjud',
  adhkar: 'presenceFilterAdhkar',
  kahf: 'presenceFilterKahf',
  seasonal: 'presenceFilterSeasonal',
};

/**
 * A number that eases to its new value when real data changes. It never counts on its own: the only values it
 * passes through lie between two numbers the server actually sent. Still under reduced motion.
 */
function useEased(target: number, still: boolean) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (still || from.current === target) {
      from.current = target;
      setShown(target);
      return;
    }
    const start = from.current;
    const began = Date.now();
    let frame = 0;
    const step = () => {
      const k = Math.min(1, (Date.now() - began) / 900);
      const eased = 1 - (1 - k) ** 3;
      setShown(Math.round(start + (target - start) * eased));
      if (k < 1) frame = requestAnimationFrame(step);
      else from.current = target;
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, still]);
  return shown;
}

/** The understated worldwide counter. Shows only what the server sent, and says how old it is. */
export function PresenceCounter({ compact = false }: { compact?: boolean }) {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const time = useFormatTime();
  const still = useStillness();
  const { counter, snapshot, receivedAt } = usePresenceView();
  const [explained, explain] = useState(false);
  const eased = useEased(counter.kind === 'available' ? counter.participants : 0, still);
  const opacity = useRef(new Animated.Value(1)).current;
  const kind = counter.kind;
  useEffect(() => {
    if (still) return;
    opacity.setValue(0.4);
    Animated.timing(opacity, { toValue: 1, duration: 600, useNativeDriver: true }).start();
  }, [kind, still, opacity]);

  if (!presenceBuilt()) return null;
  let line: string;
  let detail: string | null = null;
  let icon: Parameters<typeof Glyph>[0]['name'] = 'people-outline';
  switch (counter.kind) {
    case 'loading':
      line = t('presenceLoading');
      break;
    case 'available':
      line = say('presenceCount', { count: number(eased) });
      break;
    case 'few':
      line = t('presenceFew');
      break;
    case 'zero':
      line = t('presenceZero');
      detail = t('presenceZeroInvite');
      icon = 'moon-outline';
      break;
    case 'offline':
      line = t('presenceOffline');
      icon = 'cloud-offline-outline';
      break;
    case 'reconnecting':
      line = t('presenceReconnecting');
      icon = 'sync-outline';
      break;
    case 'unavailable':
      line = t('presenceUnavailable');
      icon = 'lock-closed-outline';
      break;
  }
  const delayed = 'delayed' in counter && counter.delayed;
  const stamp = snapshot && (counter.kind === 'available' || counter.kind === 'few' || counter.kind === 'zero') ? say(delayed ? 'presenceDelayed' : 'presenceUpdated', { time: time(new Date(receivedAt ?? snapshot.asOf)) }) : null;
  const spoken = [line, detail, stamp].filter(Boolean).join('. ');
  return (
    <View style={{ gap: 6 }}>
      <Pressable
        onPress={() => explain(!explained)}
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityHint={t('presenceWhatTitle')}
        accessibilityState={{ expanded: explained }}
        style={({ pressed }) => [{ gap: 3 }, pressed && { opacity: 0.7 }]}
      >
        <Animated.View style={{ opacity }}>
          <Row gap={8}>
            <Glyph name={icon} size={compact ? 14 : 16} color={counter.kind === 'available' ? wave.goldLight : wave.secondary} />
            <W as={compact ? 'support' : 'card'} color={counter.kind === 'available' ? wave.text : wave.ivory} style={{ flexShrink: 1, fontVariant: ['tabular-nums'] }}>
              {line}
            </W>
          </Row>
        </Animated.View>
        {detail && !compact ? (
          <W as="support" color={wave.secondary}>
            {detail}
          </W>
        ) : null}
        {stamp ? (
          <W as="meta" color={delayed ? wave.goldLight : wave.muted}>
            {stamp}
          </W>
        ) : null}
        {snapshot?.status === 'degraded' && !compact ? (
          <W as="meta" color={wave.muted}>
            {t('presenceDegraded')}
          </W>
        ) : null}
      </Pressable>
      {explained ? (
        <W as="support" color={wave.secondary}>
          {t('presenceWhatBody')}
        </W>
      ) : null}
    </View>
  );
}

/** Prayer times, participation, or both; and which participation. Lives in the globe's layer sheet. */
export function PresenceLayerControls() {
  const t = useT();
  const { mode, filter, snapshot } = usePresenceView({ live: false });
  if (!presenceBuilt()) return null;
  return (
    <View style={{ gap: 10, paddingBottom: 8 }}>
      <W as="card">{t('presenceShowTitle')}</W>
      <Segmented
        label={t('presenceShowTitle')}
        value={mode}
        onChange={setGlobeMode}
        options={[
          { key: 'prayer', label: t('presenceModePrayer') },
          { key: 'presence', label: t('presenceModePresence') },
          { key: 'combined', label: t('presenceModeCombined') },
        ]}
      />
      {mode !== 'prayer' ? (
        <Choices label={t('presenceModePresence')} value={filter} onChange={setPresenceFilter} options={PRESENCE_FILTERS.map((f) => ({ key: f, label: t(FILTER_LABEL[f]) }))} />
      ) : null}
      <W as="meta" color={wave.muted}>
        {t('presenceShowNote')}
      </W>
      {mode !== 'prayer' && snapshot && snapshot.regions.length === 0 ? (
        <W as="meta" color={wave.muted}>
          {t('presenceNoRegions')}
        </W>
      ) : null}
    </View>
  );
}

/** Shared participation for a region picked on the globe. Only what passed the server's thresholds. */
export function RegionPresence({ region, onFind }: { region: string | null; onFind?: () => void }) {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const time = useFormatTime();
  const { snapshot, freshness: fresh, receivedAt, mode } = usePresenceView();
  if (!presenceBuilt() || mode === 'prayer') return null;
  const summary = regionSummary(snapshot, region);
  return (
    <View style={{ gap: 8 }}>
      <W as="card">{t('presenceRegionTitle')}</W>
      {summary ? (
        <>
          <W>{say('presenceRegionCount', { count: number(summary.participants) })}</W>
          {summary.categories.length ? (
            <View style={{ gap: 6 }}>
              <W as="meta" color={wave.muted}>
                {t('presenceRegionIn')}
              </W>
              <Row gap={6} style={{ flexWrap: 'wrap' }}>
                {summary.categories.map((c) => (
                  <Badge key={c.category} icon={CATEGORY_ICON[c.category]} label={`${t(CATEGORY_LABEL[c.category])} · ${number(c.participants)}`} />
                ))}
              </Row>
            </View>
          ) : null}
          <W as="meta" color={fresh === 'delayed' ? wave.goldLight : wave.muted}>
            {say(fresh === 'delayed' ? 'presenceDelayed' : 'presenceUpdated', { time: time(new Date(receivedAt ?? snapshot?.asOf ?? Date.now())) })}
          </W>
        </>
      ) : (
        <W as="support" color={wave.secondary}>
          {t('presenceRegionHidden')}
        </W>
      )}
      {onFind ? (
        <Pressable accessibilityRole="button" onPress={onFind} style={({ pressed }) => [{ paddingVertical: 8 }, pressed && { opacity: 0.6 }]}>
          <W as="support" color={wave.goldLight}>
            {t('presenceRegionFind')}
          </W>
        </Pressable>
      ) : null}
    </View>
  );
}

/** How to take part in a session: privately, or anonymously counted. Offered only when presence is open. */
export function VisibilityChoice({ wave: id, value, onChange }: { wave: PresenceWaveId; value: Visibility; onChange: (v: Visibility) => void }) {
  const t = useT();
  const say = useFill();
  const available = usePresenceAvailable();
  const place = useStore((s) => s.place);
  const region = participationRegion();
  // A wave that is always private, or presence that is closed, leaves only the private way.
  if (!available || !isPublicWave(id)) return null;
  const options: { key: Visibility; title: string; body: string; icon: Parameters<typeof Glyph>[0]['name'] }[] = [
    { key: 'private', title: t('presencePrivate'), body: t('presencePrivateBody'), icon: 'lock-closed-outline' },
    { key: 'global', title: t('presenceGlobal'), body: t('presenceGlobalBody'), icon: 'globe-outline' },
    {
      key: 'region',
      title: t('presenceRegion'),
      body: region ? say('presenceRegionBody', { region: t(REGION_LABEL[region as PresenceRegion]) }) : t('presenceRegionMissing'),
      icon: 'earth-outline',
    },
  ];
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t('presenceHowTitle')} style={{ gap: 2 }}>
      {options.map((o) => {
        const selected = o.key === value;
        const disabled = o.key === 'region' && (!region || !place);
        return (
          <Pressable
            key={o.key}
            disabled={disabled}
            onPress={() => onChange(o.key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected, disabled }}
            accessibilityLabel={`${o.title}. ${o.body}`}
            style={({ pressed }) => [
              { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 12, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: selected ? wave.gold : 'transparent' },
              selected && { backgroundColor: '#D9B97814' },
              disabled && { opacity: 0.45 },
              pressed && { opacity: 0.7 },
            ]}
          >
            <Glyph name={selected ? 'radio-button-on' : 'radio-button-off'} size={18} color={selected ? wave.goldLight : wave.muted} style={{ marginTop: 2 }} />
            <View style={{ flex: 1, gap: 2 }}>
              <Row gap={6}>
                <Glyph name={o.icon} size={14} color={wave.secondary} />
                <W as="card">{o.title}</W>
              </Row>
              <W as="support" color={wave.secondary}>
                {o.body}
              </W>
            </View>
          </Pressable>
        );
      })}
      <W as="meta" color={wave.muted} style={{ marginTop: 6 }}>
        {t('presencePrivacyNote')}
      </W>
    </View>
  );
}

/** Where this session's public participation stands, in a line. The local session goes on either way. */
export function ParticipationLine({ localSessionId }: { localSessionId: string }) {
  const t = useT();
  const say = useFill();
  const time = useFormatTime();
  const p = useParticipation();
  const last = useRef<string | null>(null);
  // Once this session was public, its end states stay visible here too.
  const seen = useRef(false);
  if (p.localSessionId === localSessionId || p.pending?.localSessionId === localSessionId) seen.current = true;
  let text: string | null = null;
  let note: string | null = null;
  let counted = false;
  if (seen.current) {
    switch (p.state) {
      case 'joining':
        text = t('presenceJoining');
        break;
      case 'active-foreground':
      case 'active-screen-free':
        counted = true;
        text = p.session?.region ? say('presenceCountedIn', { region: t(REGION_LABEL[p.session.region as PresenceRegion]) }) : t('presenceCounted');
        note = p.session?.plannedEndAt
          ? say('presenceScreenFreeTimed', { time: time(new Date(p.session.plannedEndAt - p.skew)) })
          : t('presenceScreenFreeOpen');
        break;
      case 'reconnecting':
        counted = true;
        text = t('presenceCountedReconnecting');
        break;
      case 'failed':
        text = t('presenceFailed');
        break;
      case 'expired':
        text = t('presenceExpired');
        break;
      case 'ended':
      case 'ending':
        text = t('presenceEnded');
        break;
      default:
        text = null;
    }
  }
  useEffect(() => {
    if (text && text !== last.current) AccessibilityInfo.announceForAccessibility?.(text);
    last.current = text;
  }, [text]);
  if (!text) return null;
  return (
    <View style={{ gap: 6, alignItems: 'center' }} accessibilityLiveRegion="polite">
      <Row gap={6}>
        <Glyph name={counted ? 'globe-outline' : 'lock-closed-outline'} size={14} color={counted ? wave.goldLight : wave.secondary} />
        <W as="support" center color={counted ? wave.ivory : wave.secondary}>
          {text}
        </W>
      </Row>
      {note ? (
        <W as="meta" center color={wave.muted}>
          {note}
        </W>
      ) : null}
      {counted ? (
        <Pressable accessibilityRole="button" onPress={() => void endPublicly()} hitSlop={8} style={({ pressed }) => [{ padding: 6 }, pressed && { opacity: 0.6 }]}>
          <W as="meta" color={wave.secondary}>
            {t('presenceLeave')}
          </W>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Opens a wave's page from anywhere in presence. */
export const findWave = (category?: PresenceCategory) => router.push(category === 'quran' ? { pathname: '/wave/waves/[id]', params: { id: 'global-quran' } } : '/wave/waves');
