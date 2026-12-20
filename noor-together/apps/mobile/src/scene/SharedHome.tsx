import { PhotoPreview, usePhoto } from './Photo';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useQuality } from './Quality';
import { Ambience } from './Ambience';
import { Residents, type Hits } from './Residents';
import { WorldBook, useWorld } from './WorldBook';
/**
 * The shared living room: the stage on Home, and the immersive decoration editor.
 *
 * Behaviour is unchanged from Phase 2: edits are a local draft with undo/redo, only committed layouts are shared,
 * saves carry the base revision and an idempotency key, and a revision conflict asks to reload. Phase 2.1 changed
 * only the controls around the scene. The room itself looks the same on both phones.
 */
import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import {
  asset,
  inverse,
  furniture,
  history,
  invalid,
  themes,
  times,
  weather,
  type Layout,
  type Placement,
  type Salon,
} from '@noor-together/types';
import {
  Button,
  Chip,
  DevelopmentNote,
  ErrorState,
  Icon,
  IconButton,
  Loading,
  Pill,
  Row,
  SearchField,
  Segmented,
  Sheet,
  Stack,
  Text,
  TextField,
  useTheme,
} from '@noor-together/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useRef, useState, type ReactNode } from 'react';
import { Modal, I18nManager, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, errorText, queryClient } from '../lib/api';
import { isCode, useMe } from '../lib/hooks';
import { SanctuarySky } from './SanctuarySky';
import { SeasonalStageOverlay } from './SeasonalOverlay';
import { Camera, Sprite } from './SalonView';

type Panel = 'Home' | 'Inventory' | 'Style' | 'Store' | 'Objects';
const destinations = {
  play: '/play',
  question: '/connect/question',
  lessons: '/learn/dashboard',
  memories: '/memories/overview',
} as const;
const wallSwatch = { cream: '#EFE5D3', sage: '#B9C9B4', rose: '#E9C3C3' } as const;
const floorSwatch = { oak: '#C89B6A', walnut: '#7A5639' } as const;

function unpack({ revision, name, room, wall, floor, time, weather, items, wishlist }: Salon) {
  const layout: Layout = { name, room, wall, floor, time, weather, items, wishlist };
  return { base: revision, past: [] as Layout[], current: layout, future: [] as Layout[] };
}

const label = (key: string) => {
  const k = `decor.values.${key}`;
  const v = t(k);
  return v === k ? key.charAt(0).toUpperCase() + key.slice(1) : v;
};

function Strip({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
      {children}
    </ScrollView>
  );
}

/** A labelled icon control used around the stage. */
function Tool({
  icon,
  text,
  onPress,
  disabled,
  active,
  tone,
  compact,
}: {
  compact?: boolean;
  icon: string;
  text: string;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  tone?: 'danger';
}) {
  const { colors, tap } = useTheme();
  const fg = tone === 'danger' ? colors.danger : active ? colors.primaryText : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      accessibilityState={{ disabled, selected: active }}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.tool, { opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <View
        style={[
          styles.toolIcon,
          compact && styles.compactIcon,
          {
            backgroundColor: active ? colors.primary : tone === 'danger' ? colors.dangerSoft : colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <Icon name={icon} size={compact ? 21 : 20} color={active ? colors.surface : fg} />
      </View>
      <Text variant="caption" weight="semibold" color={fg} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

function Previews() {
  const { colors, reduceMotion } = useTheme();
  const q = useQuery({ queryKey: ['home', 'previews'], queryFn: api.previews });
  const [selection, set] = useState('');
  const id = selection || q.data?.[0]?.id || '';
  const item = q.data?.find((p) => p.id === id);
  const preview = useQuery({
    queryKey: ['preview', item?.hash],
    queryFn: () => api.previewImage(id),
    enabled: !!item,
    staleTime: Infinity,
  });
  if (q.isError)
    return (
      <Button size="sm" variant="secondary" label={t('decor.retryCollections')} onPress={() => void q.refetch()} />
    );
  if (q.isLoading) return <Loading layout="grid" />;
  if (!q.data?.length)
    return (
      <Text variant="small" muted>
        {t('decor.noPreviews')}
      </Text>
    );
  return (
    <Stack gap={space.sm}>
      <Strip>
        {q.data.map((p) => (
          <Chip key={p.id} label={p.name} selected={id === p.id} onPress={() => set(p.id)} />
        ))}
      </Strip>
      {item ? (
        <Animated.View
          entering={reduceMotion ? undefined : FadeIn}
          style={[styles.previewCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <View style={[styles.previewArt, { backgroundColor: colors.stage }]}>
            {preview.data ? (
              <Image
                source={{ uri: preview.data.uri }}
                accessibilityLabel={item.name}
                style={{ height: 224, width: 224 }}
                resizeMode="contain"
              />
            ) : preview.isError ? (
              <Button
                size="sm"
                variant="secondary"
                label={t('decor.retryImage')}
                onPress={() => void preview.refetch()}
              />
            ) : (
              <Loading layout="cards" />
            )}
          </View>
          <Text variant="cardTitle">{item.name}</Text>
          <Row gap={6} wrap>
            <Pill label={item.collection} tone="surfaceMuted" />
            <Pill label={item.category} tone="surfaceMuted" />
            <Pill
              label={t(item.premium ? 'decor.premiumPreview' : 'decor.preview')}
              tone={item.premium ? 'accentSoft' : 'rewardSoft'}
              icon="eye-outline"
            />
          </Row>
          <Text variant="caption" muted>
            {t('decor.previewNote')}
          </Text>
        </Animated.View>
      ) : (
        <Text variant="small" muted>
          {t('decor.pickPreview')}
        </Text>
      )}
    </Stack>
  );
}

/**
 * `initial` 'Home' is the stage on the Home tab. Any other value is the immersive editor or shop, opened as its own
 * route; `onExit` leaves it.
 */
export function SharedHome({ initial = 'Home', onExit }: { initial?: Panel; onExit?: () => void }) {
  const id = useMe().data?.couple?.id;
  const q = useQuery({ queryKey: ['home', id], queryFn: api.home, enabled: !!id, refetchOnReconnect: true });
  if (!id) return null;
  if (!q.data)
    return q.isError ? (
      <ErrorState message={errorText(q.error)} onRetry={() => void q.refetch()} />
    ) : (
      <Loading layout="home" />
    );
  return <Editor key={id} id={id} snapshot={q.data} initial={initial} onExit={onExit} />;
}

function Editor({
  id,
  snapshot,
  initial,
  onExit,
}: {
  id: string;
  snapshot: Salon;
  initial: Panel;
  onExit?: () => void;
}) {
  const { colors, reduceMotion, feedback, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const model = useWorld(id);
  const { quality, controls } = useQuality();
  const cameraFrame = useRef<React.ComponentRef<typeof View>>(null);
  const photo = usePhoto(cameraFrame);
  const [options, showOptions] = useState(false);
  const [expanded, expand] = useState(false);
  const hits = useRef<Hits>({ plants: [] }).current;
  const immersive = initial !== 'Home';
  const [size, setSize] = useState(0);
  const [panel, setPanel] = useState(initial);
  const [draft, setDraft] = useState(() =>
    initial === 'Inventory' || initial === 'Style' ? unpack(snapshot) : null,
  );
  const [selected, select] = useState<string>();
  const [preview, setPreview] = useState<Placement>();
  const [search, setSearch] = useState(''),
    [filter, setFilter] = useState('All');
  const [detail, setDetail] = useState<string>();
  const [effects, setEffects] = useState(true),
    [debug, setDebug] = useState(false);
  const [objects, showObjects] = useState(false);
  const [showRoom, setShowRoom] = useState(false);
  const [sort, setSort] = useState(false);
  const pending = useRef({ json: '', requestId: '' });
  const { data: rewards } = useQuery({ queryKey: ['rewards'], queryFn: api.rewards });
  const state = draft ?? unpack(snapshot);
  const current = state.current;
  const replace = (p: Placement) => ({ ...current, items: current.items.map((q) => (p.id === q.id ? p : q)) });
  const layout = preview ? replace(preview) : current;
  const issue = invalid(layout.items, snapshot.owned);
  const chosen = layout.items.find((p) => p.id === selected);
  const stale = draft && draft.base !== snapshot.revision;
  function close() {
    setDraft(null);
    setPanel('Home');
    select(undefined);
    setDetail(undefined);
    setPreview(undefined);
  }
  const save = useMutation({
    mutationFn: async (next: Layout) => {
      const json = JSON.stringify([state.base, next]);
      if (pending.current.json !== json) pending.current = { json, requestId: randomUUID() };
      return api.saveHome({ baseVersion: state.base, layout: next, requestId: pending.current.requestId });
    },
    onSuccess: (result) => {
      queryClient.setQueryData<Salon>(['home', id], (prev) =>
        prev && prev.revision > result.revision ? prev : result,
      );
      feedback.success();
      const wasEditing = Boolean(draft);
      close();
      if (immersive && wasEditing) onExit?.();
    },
    onError: () => {
      feedback.warning();
      void queryClient.invalidateQueries({ queryKey: ['home', id] });
    },
  });
  function edit(change: Layout | 'undo' | 'redo') {
    setDraft({ ...state, ...history<Layout>(state.past, current, state.future, change) });
  }
  function open(next: Panel) {
    setPanel(next);
    setDetail(undefined);
    if (!draft && (next === 'Inventory' || next === 'Style')) setDraft(state);
  }
  function choose(p?: Placement, inspect = false) {
    if (save.isPending) return;
    select(p?.id);
    setDetail(undefined);
    if (!p) return;
    feedback.select();
    const a = asset(p.key);
    if (inspect) {
      setDetail(p.key);
      return;
    }
    if (draft) return;
    if (a.action === 'light') {
      save.mutate(replace({ ...p, on: !p.on }));
      return;
    }
    if (a.action === 'info') setDetail(a.id);
    else router.push(destinations[a.action]);
  }
  function place(key: string) {
    const copy = snapshot.owned.find((o) => o.key === key && !current.items.some((p) => p.id === o.id));
    if (!copy) return;
    let p = { ...copy, x: 0, y: 0, rotation: 0, on: true };
    for (let i = 0; i < 100; i++) {
      p = { ...p, x: i % 10, y: Math.floor(i / 10) };
      if (!invalid([...current.items, p], snapshot.owned)) break;
    }
    feedback.medium();
    select(p.id);
    edit({ ...current, items: [...current.items, p] });
    setPanel('Inventory');
    setDetail(undefined);
  }
  const step = (dx: number, dy: number) =>
    chosen && edit(replace({ ...chosen, x: chosen.x + dx, y: chosen.y + dy }));
  const shown = furniture.filter(
    (a) =>
      (a.name + ' ' + a.category).toLowerCase().includes(search.toLowerCase()) &&
      (filter === 'All' ||
        a.category === filter ||
        (filter === 'Saved' && current.wishlist.includes(a.id)) ||
        (filter === 'Available' &&
          snapshot.owned.some((o) => o.key === a.id && !current.items.some((p) => p.id === o.id)))),
  );
  if (sort) shown.sort((a, b) => a.name.localeCompare(b.name));
  const info = detail ? asset(detail) : null;
  const infoFree = info
    ? snapshot.owned.some((o) => o.key === info.id && !current.items.some((p) => p.id === o.id))
    : false;
  const toggleWish = (key: string) => {
    const next = {
      ...current,
      wishlist: current.wishlist.includes(key)
        ? current.wishlist.filter((k) => k !== key)
        : [...current.wishlist, key],
    };
    if (draft) edit(next);
    else save.mutate(next);
  };
  const canSave = !issue && !stale && !!layout.name.trim() && !!layout.room.trim() && !save.isPending;
  const conflict = stale || isCode(save.error, 'version_conflict');

  const stage = (
    <View
      pointerEvents={save.isPending ? 'none' : 'auto'}
      onLayout={(e) => setSize(e.nativeEvent.layout.width)}
      style={[styles.stage, { backgroundColor: 'transparent', minHeight: size || 280 }]}
      accessibilityLabel={t('home.sceneLabel')}
    >
      {size > 0 && (
        <Camera
          layout={layout}
          photoTarget={expanded ? cameraFrame : undefined}
          size={size}
          children={
            !draft && !immersive && model.query.data ? (
              <Residents
                low={quality === 'Low'}
                world={model.query.data}
                received={model.query.dataUpdatedAt}
                scale={size / 1254}
                items={layout.items}
                hits={hits}
                effects={effects && !reduceMotion}
              />
            ) : null
          }
          pickResident={(x, y, gesture) => {
            if (immersive) return false;
            const near = (p: { x: number; y: number }) => Math.hypot(p.x - x, p.y - 60 - y) < 78;
            if (hits.friend?.pet && near(hits.friend.pet) && (!hits.pet || !near(hits.pet))) {
              hits.friend.react?.(gesture === 'stroke' ? 'pet' : 'greet');
              feedback.select();
              if (gesture === 'hold') {
                expand(false);
                model.show('Pets');
              }
              return true;
            }
            if (hits.pet && near(hits.pet)) {
              if (gesture === 'hold') {
                expand(false);
                model.show('Pets');
              } else {
                feedback.select();
                hits.react?.(gesture === 'stroke' ? 'pet' : 'greet');
              }
              return true;
            }
            if (gesture === 'stroke') return false;
            if (gesture === 'tap' && expanded && effects && !reduceMotion && hits.pet) {
              const pt = inverse(x, y);
              if (pt.x >= 0 && pt.y >= 0 && pt.x < 10 && pt.y < 10 && !hits.plants.some(near)) {
                hits.react?.(Math.floor(pt.x) + 10 * Math.floor(pt.y));
                return true;
              }
            }
            if (hits.plants.some(near)) {
              expand(false);
              model.show('Garden');
              return true;
            }
            return false;
          }}
          grid={!!draft}
          selected={selected}
          problem={issue}
          density={quality === 'High' ? 32 : quality === 'Medium' ? 18 : 6}
          effects={effects && !reduceMotion}
          debug={debug}
          select={(p, inspect) => {
            if (expanded && p) expand(false);
            choose(p, inspect);
          }}
          window={() => {
            expand(false);
            if (immersive) open('Style');
            else router.push('/home/customize');
          }}
          cancel={() => setPreview(undefined)}
          move={(p, finish) => {
            select(p.id);
            setPreview(finish ? undefined : p);
            if (finish) {
              const next = replace(p);
              if (invalid(next.items, snapshot.owned)) feedback.warning();
              else feedback.light();
              edit(next);
            }
          }}
        />
      )}
      <SeasonalStageOverlay />
      {save.isPending ? (
        <View style={[StyleSheet.absoluteFill, styles.saving, { backgroundColor: colors.overlay }]}>
          <Loading layout="cards" />
        </View>
      ) : null}
    </View>
  );

  const messages = conflict ? (
    <Row
      align="flex-start"
      style={[styles.note, { backgroundColor: colors.rewardSoft }]}
      accessibilityLiveRegion="polite"
    >
      <Icon name="people-outline" size={18} color={colors.reward} />
      <Stack gap={space.xs} style={{ flex: 1 }}>
        <Text variant="small" color={colors.reward}>
          {t('decor.conflict')}
        </Text>
        <Button
          size="sm"
          variant="secondary"
          label={t('decor.reload')}
          onPress={() => {
            close();
            save.reset();
            void queryClient.invalidateQueries({ queryKey: ['home', id] });
          }}
        />
      </Stack>
    </Row>
  ) : save.error ? (
    <Row style={[styles.note, { backgroundColor: colors.dangerSoft }]} accessibilityLiveRegion="polite">
      <Icon name="alert-circle" size={18} color={colors.danger} />
      <Text variant="small" color={colors.danger} style={{ flex: 1 }}>
        {errorText(save.error)} {t('decor.trySaveAgain')}
      </Text>
    </Row>
  ) : null;

  const detailSheet = (
    <Sheet
      visible={!!info}
      title={info?.name ?? ''}
      subtitle={info ? `${info.category} · ${info.w} × ${info.d}` : undefined}
      onClose={() => setDetail(undefined)}
      footer={
        info ? (
          <Row gap={space.sm}>
            <Button
              style={{ flex: 1 }}
              variant="secondary"
              icon={current.wishlist.includes(info.id) ? 'bookmark' : 'bookmark-outline'}
              label={t(current.wishlist.includes(info.id) ? 'decor.unsave' : 'decor.save')}
              onPress={() => toggleWish(info.id)}
            />
            {draft || immersive ? (
              <Button
                style={{ flex: 1 }}
                icon="add"
                label={t('decor.place')}
                disabled={!infoFree}
                onPress={() => {
                  if (!draft) open('Inventory');
                  place(info.id);
                }}
              />
            ) : null}
          </Row>
        ) : undefined
      }
    >
      {info ? (
        <Stack gap={space.sm}>
          <View style={[styles.detailArt, { backgroundColor: colors.stage }]}>
            <Sprite
              a={info}
              width={Math.min(200, (160 * info.crop[2]) / info.crop[3])}
              height={Math.min(160, (200 * info.crop[3]) / info.crop[2])}
            />
          </View>
          <Text muted>{info.description}</Text>
          <Row gap={6}>
            <Pill label={t('decor.included')} tone="successSoft" icon="checkmark" />
            {!infoFree && (draft || immersive) ? <Pill label={t('decor.allPlaced')} tone="surfaceMuted" /> : null}
          </Row>
        </Stack>
      ) : null}
    </Sheet>
  );

  const objectsSheet = (
    <Sheet
      visible={objects}
      title={t('decor.objects')}
      subtitle={t('decor.objectsBody')}
      onClose={() => showObjects(false)}
    >
      <Stack gap={14}>
        {/* Summary & Quick Customize Strip */}
        <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
          <Row
            gap={6}
            style={{
              backgroundColor: colors.primarySoft,
              paddingHorizontal: 11,
              paddingVertical: 5,
              borderRadius: 999,
            }}
          >
            <Icon name="cube-outline" size={13} color={colors.primaryText} />
            <Text
              variant="caption"
              weight="bold"
              color={colors.primaryText}
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {layout.items.length} placed in {layout.room}
            </Text>
          </Row>
          {!draft && (
            <Button
              size="sm"
              variant="secondary"
              icon="color-wand-outline"
              label="Decorate"
              onPress={() => {
                showObjects(false);
                router.push('/home/inventory');
              }}
            />
          )}
        </Row>

        {layout.items.length === 0 ? (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 24,
              paddingVertical: 28,
              paddingHorizontal: 20,
              alignItems: 'center',
              gap: 10,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: colors.border,
            }}
          >
            <View
              style={{
                width: 52,
                height: 52,
                borderRadius: 18,
                backgroundColor: colors.surfaceMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon name="cube-outline" size={24} color={colors.textSubtle} />
            </View>
            <Text variant="small" weight="bold" center>
              This room is open
            </Text>
            <Text variant="caption" muted center>
              Add furniture from your collection to make it yours.
            </Text>
            {!draft && (
              <Button
                size="sm"
                icon="add"
                label="Open inventory"
                onPress={() => {
                  showObjects(false);
                  router.push('/home/inventory');
                }}
              />
            )}
          </View>
        ) : (
          <View
            style={{
              backgroundColor: colors.surface,
              borderRadius: 24,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: colors.border,
              overflow: 'hidden',
              shadowColor: '#1B2235',
              shadowOffset: { width: 0, height: 6 },
              shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
              shadowRadius: 14,
              elevation: 3,
            }}
          >
            {layout.items.map((p, idx) => {
              const info = asset(p.key);
              const active = selected === p.id;
              const meta = `${label(info.category)} · ${info.mount === 'wall' ? 'Wall' : 'Floor'}`;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${info.name}, ${t('decor.position', { x: p.x, y: p.y })}`}
                  onPress={() => {
                    feedback.select();
                    showObjects(false);
                    choose(p);
                  }}
                  style={({ pressed }) => ({
                    backgroundColor: active
                      ? colors.primarySoft
                      : pressed
                        ? colors.surfaceMuted
                        : 'transparent',
                  })}
                >
                  <Row
                    gap={12}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 11,
                      alignItems: 'center',
                      borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: 14,
                        backgroundColor: colors.stage,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(28,39,60,0.06)',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Sprite a={info} width={40} height={40} />
                    </View>
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text
                        variant="small"
                        weight="bold"
                        color={active ? colors.primaryText : colors.text}
                        numberOfLines={1}
                        style={{ fontSize: 15 }}
                      >
                        {info.name}
                      </Text>
                      <Text variant="caption" muted numberOfLines={1}>
                        {meta}
                      </Text>
                    </Stack>
                    <Row gap={6} style={{ alignItems: 'center' }}>
                      <Row
                        gap={4}
                        style={{
                          backgroundColor: active ? colors.surface : colors.surfaceMuted,
                          paddingHorizontal: 8,
                          paddingVertical: 4,
                          borderRadius: 999,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: active ? colors.primaryText + '44' : colors.border,
                        }}
                      >
                        <Icon
                          name="grid-outline"
                          size={10}
                          color={active ? colors.primaryText : colors.textSubtle}
                        />
                        <Text
                          variant="caption"
                          weight="semibold"
                          color={active ? colors.primaryText : colors.textMuted}
                          style={{ fontSize: 11, fontVariant: ['tabular-nums'] }}
                        >
                          {p.x}, {p.y}
                        </Text>
                      </Row>
                      <Icon
                        name="chevron-forward"
                        size={15}
                        color={active ? colors.primaryText : colors.textSubtle}
                      />
                    </Row>
                  </Row>
                </Pressable>
              );
            })}
          </View>
        )}
      </Stack>
    </Sheet>
  );

  /* The stage on the Home tab. ------------------------------------------------------------------------------ */
  if (!immersive && !draft) {
    return (
      <Stack gap={space.md}>
        <View style={[styles.sanctuary, { backgroundColor: colors.surface }]}>
          <View style={styles.sky}>
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <SanctuarySky />
            </View>
            <Row style={styles.roomHeader}>
              <Stack gap={0} style={{ flex: 1 }}>
                <Text
                  variant="display"
                  style={{ fontSize: 29, lineHeight: 34 }}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                >
                  {layout.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  hitSlop={8}
                  onPress={() => {
                    feedback.select();
                    router.push('/home/rooms');
                  }}
                >
                  <Row gap={4}>
                    <Text variant="small" weight="semibold" muted numberOfLines={1} style={{ flexShrink: 1 }}>
                      {layout.room}
                    </Text>
                    <Icon name="chevron-down" size={13} color={colors.textMuted} />
                  </Row>
                </Pressable>
              </Stack>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See coins and progress"
                onPress={() => model.show('Journal')}
              >
                <Row
                  gap={6}
                  style={[styles.balance, { backgroundColor: scheme === 'dark' ? colors.rewardSoft : '#FFF9EB' }]}
                >
                  <View style={styles.coin}>
                    <Icon name="star" size={10} color="#FFF7CC" />
                  </View>
                  <Text variant="caption" weight="bold" color={scheme === 'dark' ? colors.text : '#795016'}>
                    {t('decor.coins', { count: rewards?.coins ?? 0 })}
                  </Text>
                </Row>
              </Pressable>
            </Row>
            <View style={{ marginHorizontal: 10 }}>
              {expanded ? (
                <Modal visible animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={() => expand(false)}>
                  <GestureHandlerRootView style={{ flex: 1 }}>
                    <View style={{ flex: 1, backgroundColor: colors.stage }}>
                      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                        <SanctuarySky />
                      </View>
                      <ScrollView
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={{
                          flexGrow: 1,
                          justifyContent: 'space-between',
                          paddingTop: insets.top + 8,
                          paddingBottom: Math.max(insets.bottom, 18) + 8,
                          paddingHorizontal: 16,
                          gap: 16,
                        }}
                      >
                        {/* Editorial Top Bar */}
                        <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                          <Stack gap={2} style={{ flex: 1 }}>
                            <Text
                              variant="display"
                              style={{ fontSize: 30, lineHeight: 34, letterSpacing: -0.3 }}
                              numberOfLines={1}
                            >
                              {layout.room}
                            </Text>
                            <Row gap={6} style={{ alignItems: 'center' }}>
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 999,
                                  backgroundColor: effects && !reduceMotion ? '#36A868' : colors.textSubtle,
                                }}
                              />
                              <Text variant="caption" weight="semibold" muted numberOfLines={1}>
                                {layout.name} · {effects && !reduceMotion ? 'Live' : 'Calm'}
                              </Text>
                            </Row>
                          </Stack>
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel="Exit full screen"
                            onPress={() => {
                              feedback.select();
                              expand(false);
                            }}
                            style={({ pressed }) => ({
                              width: 42,
                              height: 42,
                              borderRadius: 21,
                              alignItems: 'center',
                              justifyContent: 'center',
                              backgroundColor:
                                scheme === 'dark' ? 'rgba(34, 30, 44, 0.88)' : 'rgba(255, 255, 255, 0.9)',
                              borderWidth: 1,
                              borderColor:
                                scheme === 'dark' ? 'rgba(255, 255, 255, 0.14)' : 'rgba(28, 39, 60, 0.08)',
                              shadowColor: '#1B2235',
                              shadowOffset: { width: 0, height: 4 },
                              shadowOpacity: scheme === 'dark' ? 0.35 : 0.1,
                              shadowRadius: 10,
                              elevation: 3,
                              opacity: pressed ? 0.72 : 1,
                            })}
                          >
                            <Icon name="close" size={20} color={colors.text} />
                          </Pressable>
                        </Row>

                        {/* Framed Elevated Room Stage */}
                        <Stack gap={12}>
                          <View
                            style={{
                              borderRadius: 28,
                              overflow: 'hidden',
                              borderWidth: 1,
                              borderColor:
                                scheme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.85)',
                              shadowColor: '#3B2816',
                              shadowOffset: { width: 0, height: 14 },
                              shadowOpacity: scheme === 'dark' ? 0.45 : 0.16,
                              shadowRadius: 24,
                              elevation: 8,
                            }}
                          >
                            {stage}
                          </View>

                          {/* Subtle Interaction Hint Pill */}
                          <Row
                            gap={6}
                            style={{
                              alignSelf: 'center',
                              backgroundColor:
                                scheme === 'dark' ? 'rgba(34, 30, 44, 0.76)' : 'rgba(255, 255, 255, 0.78)',
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor:
                                scheme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(28, 39, 60, 0.07)',
                              paddingHorizontal: 14,
                              paddingVertical: 7,
                              borderRadius: 999,
                            }}
                          >
                            <Icon name="hand-left-outline" size={13} color={colors.primaryText} />
                            <Text variant="caption" weight="medium" color={colors.textMuted}>
                              {effects && !reduceMotion
                                ? 'Tap floor to toss a ball · Stroke pet for care'
                                : 'Stroke your pet or hold for care'}
                            </Text>
                          </Row>
                        </Stack>

                        {/* Bottom Controls Stack */}
                        <Stack gap={12}>
                          {/* Photo Preview Card */}
                          {photo.image ? (
                            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(260)}>
                              <PhotoPreview
                                image={photo.image}
                                working={photo.working}
                                onShare={photo.share}
                                onDiscard={photo.discard}
                              />
                            </Animated.View>
                          ) : null}

                          {/* Luxury 4-Button Action Dock */}
                          <View
                            style={{
                              backgroundColor:
                                scheme === 'dark' ? 'rgba(34, 30, 44, 0.92)' : 'rgba(255, 255, 255, 0.92)',
                              borderRadius: 24,
                              padding: 8,
                              borderWidth: 1,
                              borderColor:
                                scheme === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(28, 39, 60, 0.08)',
                              shadowColor: '#1B2235',
                              shadowOffset: { width: 0, height: 10 },
                              shadowOpacity: scheme === 'dark' ? 0.4 : 0.12,
                              shadowRadius: 18,
                              elevation: 6,
                            }}
                          >
                            <Row gap={6}>
                              {[
                                {
                                  key: 'photo',
                                  label: 'Photo',
                                  icon: 'camera-outline' as const,
                                  active: Boolean(photo.image),
                                  disabled: !photo.supported || photo.working,
                                  tint: scheme === 'dark' ? 'rgba(130, 148, 255, 0.18)' : '#EEF0FF',
                                  fg: scheme === 'dark' ? '#B8C4FF' : '#4355BF',
                                  onPress: () => {
                                    feedback.light();
                                    void photo.shutter();
                                  },
                                },
                                {
                                  key: 'decorate',
                                  label: 'Decorate',
                                  icon: 'color-wand-outline' as const,
                                  active: false,
                                  disabled: false,
                                  tint: scheme === 'dark' ? 'rgba(235, 165, 100, 0.18)' : '#FFF1E4',
                                  fg: scheme === 'dark' ? '#F8BE92' : '#B35D28',
                                  onPress: () => {
                                    feedback.select();
                                    expand(false);
                                    router.push('/home/inventory');
                                  },
                                },
                                {
                                  key: 'style',
                                  label: 'Style',
                                  icon: 'color-palette-outline' as const,
                                  active: false,
                                  disabled: false,
                                  tint: scheme === 'dark' ? 'rgba(218, 125, 148, 0.18)' : '#FCEEF2',
                                  fg: scheme === 'dark' ? '#F4A9BD' : '#B54B68',
                                  onPress: () => {
                                    feedback.select();
                                    expand(false);
                                    router.push('/home/customize');
                                  },
                                },
                                {
                                  key: 'controls',
                                  label: options ? 'Done' : 'Atmosphere',
                                  icon: options ? ('checkmark-circle' as const) : ('options-outline' as const),
                                  active: options,
                                  disabled: false,
                                  tint: scheme === 'dark' ? 'rgba(84, 190, 165, 0.18)' : '#E6F5F1',
                                  fg: scheme === 'dark' ? '#88DFCC' : '#267D6E',
                                  onPress: () => {
                                    feedback.select();
                                    showOptions(!options);
                                  },
                                },
                              ].map((btn) => (
                                <Pressable
                                  key={btn.key}
                                  accessibilityRole="button"
                                  accessibilityLabel={btn.label}
                                  accessibilityState={{ selected: btn.active, disabled: btn.disabled }}
                                  disabled={btn.disabled}
                                  onPress={btn.onPress}
                                  style={({ pressed }) => ({
                                    flex: 1,
                                    alignItems: 'center',
                                    gap: 6,
                                    paddingVertical: 9,
                                    paddingHorizontal: 4,
                                    borderRadius: 17,
                                    backgroundColor: btn.active ? colors.primarySoft : pressed ? colors.surfaceMuted : 'transparent',
                                    opacity: btn.disabled ? 0.42 : pressed ? 0.78 : 1,
                                  })}
                                >
                                  <View
                                    style={{
                                      width: 40,
                                      height: 40,
                                      borderRadius: 14,
                                      backgroundColor: btn.active ? colors.action : btn.tint,
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                    }}
                                  >
                                    <Icon
                                      name={btn.icon}
                                      size={19}
                                      color={btn.active ? colors.textOnPrimary : btn.fg}
                                    />
                                  </View>
                                  <Text
                                    variant="caption"
                                    weight={btn.active ? 'bold' : 'semibold'}
                                    color={btn.active ? colors.primaryText : colors.text}
                                    numberOfLines={1}
                                    style={{ fontSize: 11 }}
                                  >
                                    {btn.label}
                                  </Text>
                                </Pressable>
                              ))}
                            </Row>
                          </View>

                          {/* Expandable Atmosphere & Customization Panel */}
                          <View style={{ display: options ? 'flex' : 'none' }}>
                            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(260)}>
                              <View
                                style={{
                                  backgroundColor:
                                    scheme === 'dark' ? 'rgba(34, 30, 44, 0.94)' : 'rgba(255, 255, 255, 0.94)',
                                  borderRadius: 24,
                                  padding: 16,
                                  gap: 16,
                                  borderWidth: 1,
                                  borderColor:
                                    scheme === 'dark' ? 'rgba(255, 255, 255, 0.1)' : 'rgba(28, 39, 60, 0.08)',
                                  shadowColor: '#1B2235',
                                  shadowOffset: { width: 0, height: 8 },
                                  shadowOpacity: scheme === 'dark' ? 0.35 : 0.1,
                                  shadowRadius: 16,
                                  elevation: 4,
                                }}
                              >
                                {/* Ambient Motion Toggle */}
                                <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                                  <Row gap={10} style={{ alignItems: 'center', flex: 1 }}>
                                    <View
                                      style={{
                                        width: 36,
                                        height: 36,
                                        borderRadius: 12,
                                        backgroundColor: colors.primarySoft,
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                      }}
                                    >
                                      <Icon
                                        name={effects && !reduceMotion ? 'play-outline' : 'pause-outline'}
                                        size={18}
                                        color={colors.primaryText}
                                      />
                                    </View>
                                    <Stack gap={1}>
                                      <Text variant="small" weight="bold">
                                        Ambient motion
                                      </Text>
                                      <Text variant="caption" muted>
                                        {reduceMotion
                                          ? 'Paused by system accessibility'
                                          : effects
                                            ? 'Soft movement and pet play active'
                                            : 'Calm still room mode'}
                                      </Text>
                                    </Stack>
                                  </Row>
                                  <Button
                                    size="sm"
                                    variant={effects && !reduceMotion ? 'secondary' : 'outline'}
                                    label={effects && !reduceMotion ? 'Pause' : 'Resume'}
                                    disabled={reduceMotion}
                                    onPress={() => setEffects(!effects)}
                                  />
                                </Row>

                                <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />

                                {/* Sound Control */}
                                <Ambience rain={layout.weather === 'rain'} />

                                {/* Visual Quality Control */}
                                {controls}

                                <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />

                                {/* Quick Room Customization Links */}
                                <Stack gap={8}>
                                  <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                                    QUICK CUSTOMIZE
                                  </Text>
                                  <Row gap={8} wrap>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      icon="home-outline"
                                      label="Switch room"
                                      onPress={() => {
                                        expand(false);
                                        router.push('/home/rooms');
                                      }}
                                    />
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      icon="bag-handle-outline"
                                      label="Furniture shop"
                                      onPress={() => {
                                        expand(false);
                                        router.push('/home/store');
                                      }}
                                    />
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      icon="cube-outline"
                                      label="Inspect items"
                                      onPress={() => {
                                        expand(false);
                                        showObjects(true);
                                      }}
                                    />
                                  </Row>
                                </Stack>
                              </View>
                            </Animated.View>
                          </View>
                        </Stack>
                      </ScrollView>
                    </View>
                  </GestureHandlerRootView>
                </Modal>
              ) : (
                stage
              )}
              <View style={{ position: 'absolute', top: 10, end: 10 }}>
                <IconButton
                  size={40}
                  variant="filled"
                  icon="expand-outline"
                  label="Explore full screen"
                  onPress={() => expand(true)}
                />
              </View>
              <View style={{ position: 'absolute', bottom: 10, start: 10 }}>
                <IconButton
                  size={40}
                  variant="filled"
                  icon={effects && !reduceMotion ? 'pause' : 'play'}
                  disabled={reduceMotion}
                  label={
                    reduceMotion
                      ? t('decor.motionOff')
                      : effects
                        ? t('decor.pauseMotion')
                        : t('decor.resumeMotion')
                  }
                  onPress={() => setEffects(!effects)}
                />
              </View>
            </View>
          </View>
          <Row gap={6} wrap style={styles.dock}>
            <Tool
              compact
              icon="color-wand-outline"
              text={t('decor.decorate')}
              active
              onPress={() => router.push('/home/inventory')}
            />
            <Tool
              compact
              icon="color-palette-outline"
              text={t('decor.style')}
              onPress={() => router.push('/home/customize')}
            />

            <Tool
              compact
              icon="bag-handle-outline"
              text={t('decor.shop')}
              onPress={() => router.push('/home/store')}
            />
            <Tool compact icon="cube-outline" text={t('decor.inspect')} onPress={() => showObjects(true)} />
          </Row>
        </View>
        {messages}
        <WorldBook model={model} />
        {detailSheet}
        {objectsSheet}
      </Stack>
    );
  }

  /* The immersive editor and shop. ------------------------------------------------------------------------- */
  const exit = () => {
    save.reset();
    close();
    onExit?.();
  };
  const tabs = draft ? (
    <Segmented
      label={t('decor.panels')}
      value={panel === 'Style' ? 'Style' : 'Inventory'}
      onChange={(v) => open(v)}
      options={[
        { value: 'Inventory', label: t('decor.furniture'), icon: 'cube-outline' },
        { value: 'Style', label: t('decor.style'), icon: 'color-palette-outline' },
      ]}
    />
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Row
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + 6,
            paddingBottom: 10,
            backgroundColor: colors.background,
            borderColor: colors.border,
          },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={draft ? t('common.cancel') : t('common.back')}
          onPress={() => {
            feedback.select();
            exit();
          }}
          style={({ pressed }) => ({
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surface,
            borderWidth: StyleSheet.hairlineWidth * 2,
            borderColor: colors.border,
            shadowColor: '#1B2235',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
            shadowRadius: 6,
            elevation: 2,
            opacity: pressed ? 0.72 : 1,
          })}
        >
          <Icon
            name={draft ? 'close' : I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'}
            size={20}
            color={colors.text}
          />
        </Pressable>
        <Stack gap={0} style={{ flex: 1, alignItems: 'center' }}>
          <Text variant="display" style={{ fontSize: 24, lineHeight: 28, letterSpacing: -0.2 }} numberOfLines={1}>
            {draft ? t('decor.editing') : t('decor.shopTitle')}
          </Text>
          <Text variant="caption" weight="semibold" muted numberOfLines={1}>
            {layout.name}
          </Text>
        </Stack>
        {draft ? (
          <Row
            gap={0}
            style={{
              backgroundColor: colors.surface,
              borderRadius: 20,
              borderWidth: StyleSheet.hairlineWidth * 2,
              borderColor: colors.border,
              overflow: 'hidden',
              shadowColor: '#1B2235',
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
              shadowRadius: 6,
              elevation: 2,
            }}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('decor.undo')}
              accessibilityState={{ disabled: !draft.past.length }}
              disabled={!draft.past.length}
              onPress={() => {
                feedback.select();
                edit('undo');
              }}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: !draft.past.length ? 0.3 : pressed ? 0.65 : 1,
              })}
            >
              <Icon name="arrow-undo-outline" size={18} color={colors.text} />
            </Pressable>
            <View style={{ width: StyleSheet.hairlineWidth, height: 20, backgroundColor: colors.border }} />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('decor.redo')}
              accessibilityState={{ disabled: !draft.future.length }}
              disabled={!draft.future.length}
              onPress={() => {
                feedback.select();
                edit('redo');
              }}
              style={({ pressed }) => ({
                width: 38,
                height: 38,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: !draft.future.length ? 0.3 : pressed ? 0.65 : 1,
              })}
            >
              <Icon name="arrow-redo-outline" size={18} color={colors.text} />
            </Pressable>
          </Row>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </Row>
      <ScrollView
        contentContainerStyle={[styles.editorBody, { paddingBottom: insets.bottom + 108 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {!draft && panel === 'Store' ? (
          <Stack gap={12}>
            {/* Luxury Room Preview + Coins Card */}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${layout.room}, ${showRoom ? 'hide' : 'preview'} room`}
              onPress={() => {
                feedback.select();
                setShowRoom(!showRoom);
              }}
              style={({ pressed }) => ({
                backgroundColor: colors.surface,
                borderRadius: 22,
                paddingHorizontal: 14,
                paddingVertical: 12,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                shadowRadius: 12,
                elevation: 2,
                opacity: pressed ? 0.85 : 1,
              })}
            >
              <Row gap={12} style={{ alignItems: 'center' }}>
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 14,
                    backgroundColor: colors.primarySoft,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name="home-outline" size={20} color={colors.primaryText} />
                </View>
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="small" weight="bold" style={{ fontSize: 15 }}>
                    {layout.room}
                  </Text>
                  <Text variant="caption" muted>
                    {showRoom ? 'Tap to hide live preview' : 'Tap to preview your space'}
                  </Text>
                </Stack>
                <Row
                  gap={5}
                  style={{
                    backgroundColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.16)' : '#FFF6E1',
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.28)' : '#F0D595',
                    paddingHorizontal: 9,
                    paddingVertical: 5,
                    borderRadius: 999,
                  }}
                >
                  <Icon name="star" size={12} color="#D69524" />
                  <Text
                    variant="caption"
                    weight="bold"
                    color={scheme === 'dark' ? '#FFD880' : '#9C6812'}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {rewards?.coins ?? 0}
                  </Text>
                </Row>
                <Icon
                  name={showRoom ? 'chevron-up' : 'chevron-down'}
                  size={16}
                  color={colors.textSubtle}
                />
              </Row>
            </Pressable>

            {/* Quick Customize Actions */}
            <Row gap={8}>
              {[
                {
                  label: 'Decorate',
                  icon: 'color-wand-outline' as const,
                  tint: scheme === 'dark' ? 'rgba(235, 165, 100, 0.16)' : '#FFF1E4',
                  fg: scheme === 'dark' ? '#F8BE92' : '#B35D28',
                  onPress: () => {
                    feedback.select();
                    open('Inventory');
                  },
                },
                {
                  label: 'Style',
                  icon: 'color-palette-outline' as const,
                  tint: scheme === 'dark' ? 'rgba(218, 125, 148, 0.16)' : '#FCEEF2',
                  fg: scheme === 'dark' ? '#F4A9BD' : '#B54B68',
                  onPress: () => {
                    feedback.select();
                    open('Style');
                  },
                },
                {
                  label: 'Rooms',
                  icon: 'grid-outline' as const,
                  tint: scheme === 'dark' ? 'rgba(84, 190, 165, 0.16)' : '#E6F5F1',
                  fg: scheme === 'dark' ? '#88DFCC' : '#267D6E',
                  onPress: () => {
                    feedback.select();
                    router.push('/home/rooms');
                  },
                },
              ].map((action) => (
                <Pressable
                  key={action.label}
                  accessibilityRole="button"
                  onPress={action.onPress}
                  style={({ pressed }) => ({
                    flex: 1,
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    paddingVertical: 10,
                    paddingHorizontal: 8,
                    borderRadius: 16,
                    backgroundColor: colors.surface,
                    borderWidth: StyleSheet.hairlineWidth * 2,
                    borderColor: colors.border,
                    shadowColor: '#1B2235',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: scheme === 'dark' ? 0.2 : 0.04,
                    shadowRadius: 6,
                    elevation: 1,
                    opacity: pressed ? 0.75 : 1,
                  })}
                >
                  <View
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: 8,
                      backgroundColor: action.tint,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon name={action.icon} size={13} color={action.fg} />
                  </View>
                  <Text variant="caption" weight="bold" color={colors.text}>
                    {action.label}
                  </Text>
                </Pressable>
              ))}
            </Row>
          </Stack>
        ) : null}
        {draft || panel !== 'Store' || showRoom ? (
          <View
            style={{
              overflow: 'hidden',
              borderRadius: 28,
              borderWidth: 1,
              borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.9)',
              shadowColor: '#3B2816',
              shadowOffset: { width: 0, height: 10 },
              shadowOpacity: scheme === 'dark' ? 0.4 : 0.12,
              shadowRadius: 20,
              elevation: 6,
            }}
          >
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <SanctuarySky />
            </View>
            {stage}
          </View>
        ) : null}
        {messages}
        {draft ? (
          <Animated.View
            entering={reduceMotion ? undefined : FadeInDown}
            style={[
              styles.status,
              {
                backgroundColor: issue ? colors.dangerSoft : colors.surface,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: issue ? colors.danger + '44' : colors.border,
                borderRadius: 18,
                paddingHorizontal: 12,
                paddingVertical: 10,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.04,
                shadowRadius: 8,
                elevation: 1,
              },
            ]}
            accessibilityLiveRegion="polite"
          >
            <View
              style={{
                width: 30,
                height: 30,
                borderRadius: 10,
                backgroundColor: issue
                  ? colors.danger + '20'
                  : chosen
                    ? colors.primarySoft
                    : colors.surfaceMuted,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Icon
                name={issue ? 'warning-outline' : chosen ? 'move-outline' : 'hand-left-outline'}
                size={16}
                color={issue ? colors.danger : chosen ? colors.primaryText : colors.textMuted}
              />
            </View>
            <Text
              variant="small"
              weight={chosen || issue ? 'semibold' : 'medium'}
              color={issue ? colors.danger : chosen ? colors.text : colors.textMuted}
              style={{ flex: 1 }}
            >
              {issue
                ? issue
                : chosen
                  ? `${asset(chosen.key).name} · ${t('decor.position', { x: chosen.x, y: chosen.y })} · ${t('decor.valid')}`
                  : t('decor.hint')}
            </Text>
          </Animated.View>
        ) : null}
        {draft && chosen ? (
          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)}>
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 12,
                gap: 10,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.06,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Row gap={8}>
                {(
                  [
                    { label: 'Left', icon: 'arrow-back' as const, dx: -1, dy: 0 },
                    { label: 'Up', icon: 'arrow-up' as const, dx: 0, dy: -1 },
                    { label: 'Down', icon: 'arrow-down' as const, dx: 0, dy: 1 },
                    { label: 'Right', icon: 'arrow-forward' as const, dx: 1, dy: 0 },
                  ] as const
                ).map((dir) => (
                  <Pressable
                    key={dir.label}
                    accessibilityRole="button"
                    accessibilityLabel={`Move ${dir.label.toLowerCase()}`}
                    onPress={() => {
                      feedback.select();
                      step(dir.dx, dir.dy);
                    }}
                    style={({ pressed }) => ({
                      flex: 1,
                      alignItems: 'center',
                      gap: 5,
                      paddingVertical: 10,
                      borderRadius: 15,
                      backgroundColor: pressed ? colors.primarySoft : colors.surfaceMuted,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: pressed ? colors.primaryText + '55' : colors.border,
                    })}
                  >
                    <Icon name={dir.icon} size={18} color={colors.text} />
                    <Text variant="caption" weight="semibold" color={colors.textMuted} style={{ fontSize: 11 }}>
                      {dir.label}
                    </Text>
                  </Pressable>
                ))}
              </Row>
              <Row
                gap={8}
                style={{
                  paddingTop: 10,
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: colors.border,
                  justifyContent: 'space-between',
                }}
              >
                {asset(chosen.key).rotations.length > 1 ? (
                  <View style={{ flex: 1 }}>
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="refresh-outline"
                      label={t('decor.rotate')}
                      style={{ alignSelf: 'stretch' }}
                      onPress={() => edit(replace({ ...chosen, rotation: chosen.rotation ? 0 : 90 }))}
                    />
                  </View>
                ) : null}
                <View style={{ flex: 1 }}>
                  <Button
                    size="sm"
                    variant="danger"
                    icon="trash-outline"
                    label={t('decor.remove')}
                    style={{ alignSelf: 'stretch' }}
                    onPress={() => {
                      edit({ ...current, items: current.items.filter((p) => p.id !== chosen.id) });
                      select(undefined);
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Button
                    size="sm"
                    variant="outline"
                    icon="checkmark"
                    label="Done"
                    style={{ alignSelf: 'stretch' }}
                    onPress={() => select(undefined)}
                  />
                </View>
              </Row>
            </View>
          </Animated.View>
        ) : null}
        {tabs}
        {panel === 'Style' && draft ? (
          <Stack gap={14}>
            {/* Identity Card */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 16,
                gap: 12,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                ROOM IDENTITY
              </Text>
              <TextField
                label={t('decor.homeName')}
                value={current.name}
                maxLength={40}
                onChangeText={(name) => edit({ ...current, name })}
              />
              <TextField
                label={t('decor.roomName')}
                value={current.room}
                maxLength={40}
                onChangeText={(room) => edit({ ...current, room })}
              />
            </View>

            {/* Surfaces Card */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 16,
                gap: 14,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Stack gap={10}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  WALL FINISH
                </Text>
                <Row gap={space.md}>
                  {(['cream', 'sage', 'rose'] as const).map((wall) => (
                    <Swatch
                      key={wall}
                      color={wallSwatch[wall]}
                      text={label(wall)}
                      on={wall === layout.wall}
                      onPress={() => edit({ ...current, wall })}
                    />
                  ))}
                </Row>
              </Stack>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
              <Stack gap={10}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  FLOOR WOOD
                </Text>
                <Row gap={space.md}>
                  {(['oak', 'walnut'] as const).map((floor) => (
                    <Swatch
                      key={floor}
                      color={floorSwatch[floor]}
                      text={label(floor)}
                      on={floor === layout.floor}
                      onPress={() => edit({ ...current, floor })}
                    />
                  ))}
                </Row>
              </Stack>
            </View>

            {/* Atmosphere Card */}
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 16,
                gap: 14,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Stack gap={8}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  {t('decor.light').toUpperCase()}
                </Text>
                <Strip>
                  {times.map((time) => (
                    <Chip
                      key={time}
                      label={label(time)}
                      selected={time === layout.time}
                      onPress={() => edit({ ...current, time })}
                    />
                  ))}
                </Strip>
                <Text variant="caption" muted>
                  {t('decor.lightNote')}
                </Text>
              </Stack>
              <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border }} />
              <Stack gap={8}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  {t('decor.weather').toUpperCase()}
                </Text>
                <Strip>
                  {weather.map((w) => (
                    <Chip
                      key={w}
                      label={label(w)}
                      selected={w === layout.weather}
                      onPress={() => edit({ ...current, weather: w })}
                    />
                  ))}
                </Strip>
              </Stack>
            </View>
          </Stack>
        ) : null}
        {panel === 'Inventory' || (panel === 'Store' && !draft) ? (
          <Stack gap={12}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
              <Row gap={8} style={{ alignItems: 'center' }}>
                <Text variant="cardTitle" weight="bold" style={{ fontSize: 19 }}>
                  {t('decor.collection')}
                </Text>
                <View
                  style={{
                    backgroundColor: colors.surfaceMuted,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: 999,
                  }}
                >
                  <Text
                    variant="caption"
                    weight="bold"
                    color={colors.textMuted}
                    style={{ fontVariant: ['tabular-nums'] }}
                  >
                    {shown.length}
                  </Text>
                </View>
              </Row>
              <Button
                size="sm"
                variant={sort ? 'secondary' : 'outline'}
                icon={sort ? 'checkmark' : 'swap-vertical'}
                label={t('decor.sort')}
                onPress={() => setSort(!sort)}
              />
            </Row>
            <SearchField value={search} onChangeText={setSearch} placeholder={t('decor.search')} />
            <Strip>
              {['All', 'Available', 'Saved', ...new Set(furniture.map((a) => a.category))].map((f) => (
                <Chip key={f} label={label(f)} selected={filter === f} onPress={() => setFilter(f)} />
              ))}
            </Strip>
            <View
              style={styles.catalog}
              onLayout={(e) => {
                if (!draft && !showRoom) setSize(e.nativeEvent.layout.width);
              }}
            >
              {shown.map((a) => {
                const total = snapshot.owned.filter((o) => o.key === a.id).length,
                  used = current.items.filter((p) => p.key === a.id).length;
                const free = total - used;
                const on = detail === a.id;
                return (
                  <Pressable
                    key={a.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${a.name}, ${t('decor.free', { free, total })}`}
                    onPress={() => {
                      feedback.select();
                      setDetail(a.id);
                    }}
                    style={({ pressed }) => [
                      styles.item,
                      {
                        backgroundColor: on ? colors.primarySoft : colors.surface,
                        borderColor: on ? colors.primary : colors.border,
                        borderRadius: 20,
                        padding: 8,
                        gap: 6,
                        shadowColor: '#1B2235',
                        shadowOffset: { width: 0, height: 4 },
                        shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                        shadowRadius: 10,
                        elevation: 2,
                        opacity: pressed ? 0.82 : 1,
                      },
                    ]}
                  >
                    <View
                      style={[
                        styles.itemArt,
                        {
                          backgroundColor: colors.stage,
                          borderRadius: 14,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(28,39,60,0.05)',
                        },
                      ]}
                    >
                      <Sprite
                        a={a}
                        width={Math.min((size || 240) * 0.36, (110 * a.crop[2]) / a.crop[3])}
                        height={Math.min(110, ((size || 240) * 0.36 * a.crop[3]) / a.crop[2])}
                      />
                      {current.wishlist.includes(a.id) ? (
                        <View
                          style={[
                            styles.saved,
                            {
                              backgroundColor: colors.surface,
                              top: 6,
                              end: 6,
                              width: 24,
                              height: 24,
                              borderRadius: 12,
                              shadowColor: '#000',
                              shadowOffset: { width: 0, height: 1 },
                              shadowOpacity: 0.14,
                              shadowRadius: 3,
                            },
                          ]}
                        >
                          <Icon name="bookmark" size={12} color={colors.primary} />
                        </View>
                      ) : null}
                    </View>
                    <Stack gap={4} style={{ paddingHorizontal: 2, paddingBottom: 2 }}>
                      <Text variant="small" weight="bold" numberOfLines={2}>
                        {a.name}
                      </Text>
                      <View
                        style={{
                          alignSelf: 'flex-start',
                          backgroundColor: free > 0 ? colors.successSoft : colors.surfaceMuted,
                          paddingHorizontal: 8,
                          paddingVertical: 2,
                          borderRadius: 999,
                        }}
                      >
                        <Text
                          variant="caption"
                          weight="semibold"
                          color={free > 0 ? colors.success : colors.textMuted}
                          style={{ fontSize: 11 }}
                        >
                          {t('decor.free', { free, total })}
                        </Text>
                      </View>
                    </Stack>
                  </Pressable>
                );
              })}
            </View>
            {!shown.length ? (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 22,
                  padding: 22,
                  alignItems: 'center',
                  gap: 10,
                  borderWidth: StyleSheet.hairlineWidth * 2,
                  borderColor: colors.border,
                }}
              >
                <Icon name="search-outline" size={24} color={colors.textSubtle} />
                <Text muted center>
                  {t('decor.noMatches')}
                </Text>
                <Button
                  size="sm"
                  variant="secondary"
                  label={t('common.clear')}
                  onPress={() => {
                    setFilter('All');
                    setSearch('');
                  }}
                />
              </View>
            ) : null}
          </Stack>
        ) : null}
        {panel === 'Store' && !draft ? (
          <Stack gap={14} style={{ marginTop: 6 }}>
            <Stack gap={10}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                <Text variant="cardTitle" weight="bold" style={{ fontSize: 19 }}>
                  {t('decor.collections')}
                </Text>
                <Row
                  gap={4}
                  style={{
                    backgroundColor: colors.primarySoft,
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: 999,
                  }}
                >
                  <Icon name="sparkles" size={11} color={colors.primaryText} />
                  <Text variant="caption" weight="bold" color={colors.primaryText}>
                    Curated
                  </Text>
                </Row>
              </Row>
              <DevelopmentNote title={t('decor.shopNoteTitle')} body={t('decor.shopNote')} />
              <Previews />
            </Stack>

            <Stack gap={10}>
              <Text variant="cardTitle" weight="bold" style={{ fontSize: 19, paddingHorizontal: 2 }}>
                {t('decor.houseThemes')}
              </Text>
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 22,
                  borderWidth: StyleSheet.hairlineWidth * 2,
                  borderColor: colors.border,
                  overflow: 'hidden',
                  shadowColor: '#1B2235',
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                  shadowRadius: 12,
                  elevation: 2,
                }}
              >
                {themes.map((th, idx) => (
                  <Row
                    key={th.name}
                    gap={12}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 12,
                      alignItems: 'center',
                      borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: 12,
                        backgroundColor: th.available ? colors.successSoft : colors.surfaceMuted,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon
                        name={th.available ? 'checkmark-circle' : 'time-outline'}
                        size={18}
                        color={th.available ? colors.success : colors.textSubtle}
                      />
                    </View>
                    <Text variant="small" weight="bold" style={{ flex: 1 }}>
                      {th.name}
                    </Text>
                    <Pill
                      label={t(th.available ? 'decor.included' : 'decor.planned')}
                      tone={th.available ? 'successSoft' : 'surfaceMuted'}
                    />
                  </Row>
                ))}
              </View>
            </Stack>
          </Stack>
        ) : null}
        {!draft && immersive ? (
          <Button
            variant="secondary"
            icon="color-wand-outline"
            label={t('decor.decorate')}
            onPress={() => open('Inventory')}
          />
        ) : null}
        <Row gap={8} style={{ justifyContent: 'center', paddingTop: 4 }}>
          <Button
            size="sm"
            variant="outline"
            icon="list-outline"
            label={t('decor.objects')}
            onPress={() => showObjects(true)}
          />
          <Button
            size="sm"
            variant="outline"
            icon={effects && !reduceMotion ? 'pause-outline' : 'play-outline'}
            disabled={reduceMotion}
            label={
              reduceMotion ? t('decor.motionOff') : effects ? t('decor.pauseMotion') : t('decor.resumeMotion')
            }
            onPress={() => setEffects(!effects)}
          />
        </Row>
        {__DEV__ ? (
          <Row gap={space.xs} style={{ justifyContent: 'center' }}>
            <Button
              size="sm"
              variant="tertiary"
              label={`Debug · v${snapshot.revision}`}
              onPress={() => setDebug(!debug)}
            />
            {debug && draft ? (
              <Button
                size="sm"
                variant="tertiary"
                label={t('decor.resetDraft')}
                onPress={() => setDraft(unpack(snapshot))}
              />
            ) : null}
          </Row>
        ) : null}
      </ScrollView>
      {draft ? (
        <View
          style={[
            styles.saveBar,
            {
              paddingBottom: insets.bottom + 10,
              paddingTop: 12,
              backgroundColor: scheme === 'dark' ? 'rgba(22, 20, 30, 0.94)' : 'rgba(255, 255, 255, 0.94)',
              borderColor: colors.border,
              shadowColor: '#1B2235',
              shadowOffset: { width: 0, height: -4 },
              shadowOpacity: scheme === 'dark' ? 0.35 : 0.08,
              shadowRadius: 12,
              elevation: 8,
            },
          ]}
        >
          <Button
            label={t('decor.saveHome')}
            icon="checkmark"
            loading={save.isPending}
            disabled={!canSave}
            onPress={() => save.mutate(current)}
            accessibilityHint={issue ?? undefined}
          />
        </View>
      ) : null}
      {detailSheet}
      {objectsSheet}
    </View>
  );
}

function Swatch({ color, text, on, onPress }: { color: string; text: string; on: boolean; onPress: () => void }) {
  const { colors, tap } = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={text}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.swatch, { opacity: pressed ? 0.75 : 1 }]}
    >
      <View
        style={{
          padding: 3,
          borderRadius: radius.pill,
          borderWidth: 2,
          borderColor: on ? colors.primaryText : 'transparent',
        }}
      >
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.pill,
            backgroundColor: color,
            borderWidth: 1,
            borderColor: 'rgba(0,0,0,0.12)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {on ? <Icon name="checkmark" size={16} color={color === '#7A5639' ? '#FFFFFF' : '#2A2232'} /> : null}
        </View>
      </View>
      <Text
        variant="caption"
        weight={on ? 'bold' : 'medium'}
        color={on ? colors.primaryText : colors.textMuted}
        numberOfLines={1}
      >
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sanctuary: {
    marginHorizontal: -6,
    borderRadius: 30,
    shadowColor: '#3E315E',
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  sky: { paddingBottom: 10, borderRadius: 30, overflow: 'hidden' },
  roomHeader: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 3 },
  balance: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 20 },
  coin: {
    backgroundColor: '#E7A02E',
    borderWidth: 2,
    borderColor: '#FFCF60',
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dock: { paddingHorizontal: 8, paddingVertical: 9, justifyContent: 'space-between' },
  strip: { gap: space.xs, paddingVertical: 2 },
  stage: { borderRadius: radius.xl, overflow: 'hidden' },
  saving: { alignItems: 'center', justifyContent: 'center', padding: space.xl },
  tools: { justifyContent: 'space-between' },
  tool: { alignItems: 'center', gap: 4, minWidth: 48, flexGrow: 1 },
  compactIcon: { width: 40, height: 40 },
  toolIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 0,
  },
  note: { borderRadius: radius.md, padding: space.sm, gap: space.sm },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    borderRadius: radius.md,
    paddingVertical: space.xs,
    paddingHorizontal: space.sm,
    minHeight: 44,
  },
  topBar: {
    paddingHorizontal: space.md,
    paddingBottom: space.xs,
    gap: space.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  editorBody: { padding: space.md, gap: space.md, width: '100%', maxWidth: 680, alignSelf: 'center' },
  catalog: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { width: '48.5%', padding: space.xs, gap: 4, borderRadius: radius.md, borderWidth: 1.5 },
  itemArt: { height: 128, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  saved: {
    position: 'absolute',
    top: 4,
    end: 4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailArt: { height: 200, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  previewCard: { borderRadius: radius.lg, borderWidth: 1.5, padding: space.sm, gap: space.xs },
  previewArt: { height: 248, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  objectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    minHeight: 56,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.sm,
  },
  objectArt: { width: 44, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  swatch: { alignItems: 'center', gap: 4, minWidth: 48 },
  saveBar: {
    position: 'absolute',
    start: 0,
    end: 0,
    bottom: 0,
    paddingHorizontal: space.gutter,
    paddingTop: space.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
