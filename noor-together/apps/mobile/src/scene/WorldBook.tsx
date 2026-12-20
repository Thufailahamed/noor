import { Switcher, Album, LevelBanner, Nook, Terrace, CareTray } from './WorldScenes';
import { Panorama, DateField } from '@noor-together/ui';
const sections = ['Today', 'Letters', 'Album', 'History'] as const;
type Section = (typeof sections)[number];
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';
import { router } from 'expo-router';
import {
  companions,
  silks,
  type Silk,
  type Species,
  activities,
  milestones,
  ageStage,
  dayMs,
  care,
  economy,
  growth,
  flowers,
  type Flower,
  levelFor,
  personalities,
  type Nature,
  type World,
  type WorldAction,
} from '@noor-together/types';
import {
  Button,
  Chip,
  Icon,
  ErrorState,
  Loading,
  Row,
  Sheet,
  Stack,
  Text,
  TextField,
  useTheme,
} from '@noor-together/ui';
import { useMutation, useQuery } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient as SvgLinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { api, errorText, queryClient } from '../lib/api';
import { useMe, useOffline } from '../lib/hooks';
import { Portrait } from './Residents';

export const tabs = ['Pets', 'Garden', 'Journal'] as const;
type Tab = (typeof tabs)[number];
export function useWorld(id: string, initial?: Tab) {
  const [page, show] = useState<Tab | undefined>(initial);
  const key = ['world', id];
  const query = useQuery({
    queryKey: key,
    queryFn: api.world,
    enabled: !!id,
    refetchOnReconnect: true,
    structuralSharing: (old, next) => ((old as World)?.revision > (next as World).revision ? old : next),
  });
  const { feedback } = useTheme();
  const mutation = useMutation({
    mutationFn: api.act,
    retry: (n, e) => n < 1 && (!('status' in e) || !e.status || Number(e.status) >= 500),
    onSuccess: (w) => {
      queryClient.setQueryData<World>(key, (prev) => (prev && prev.revision > w.revision ? prev : w));
      feedback.success();
      void queryClient.invalidateQueries({ queryKey: ['rewards'] });
    },
    onError: () => void query.refetch(),
  });
  function act(action: WorldAction) {
    if (id && query.data && !mutation.isPending)
      mutation.mutate({ requestId: randomUUID(), revision: query.data.revision, action });
  }
  return { query, page, show, act, mutation };
}
export function WorldBook({
  model,
  inline = false,
  initial = 'Today',
  sample,
  sampleAction,
}: {
  model: ReturnType<typeof useWorld>;
  inline?: boolean;
  initial?: Section;
  sample?: World;
  sampleAction?: { id: string; kind: string };
}) {
  const [section, read] = useState<Section>(initial);
  const [selected, choosePlant] = useState<string>();
  const [history, timeline] = useState(false);
  const [arrange, place] = useState(false);
  const demo = __DEV__ ? sample : undefined;
  const { query, page, show, act, mutation } = model;
  const [gift, selectGift] = useState<Flower>('Rose');
  const [message, setMessage] = useState('');
  const [compose, setCompose] = useState(false);
  useEffect(() => {
    if (mutation.isSuccess && mutation.variables?.action.kind === 'gift') {
      setMessage('');
      setCompose(false);
    }
    if (mutation.isSuccess && mutation.variables?.action.kind === 'plant') {
      form(false);
      choosePlant(mutation.data?.plants[0]?.id);
      place(false);
    }
  }, [mutation.isSuccess, mutation.variables]);
  const [action, animate] = useState<{ kind: string; id: string }>();
  useEffect(() => {
    animate(undefined);
  }, [page, query.data?.pet?.id]);
  useEffect(() => {
    if (!action) return;
    const id = setTimeout(() => animate(undefined), 2200);
    return () => clearTimeout(id);
  }, [action]);
  const [trial, testSilk] = useState<Silk>();
  useEffect(() => {
    testSilk(undefined);
  }, [query.data?.pet?.id, query.data?.pet?.silk, mutation.isSuccess]);
  const [preview, tryBow] = useState(false);
  useEffect(() => {
    tryBow(false);
  }, [query.data?.pet?.id, query.data?.owned]);
  const [clock, tick] = useState(Date.now);
  useEffect(() => {
    if (!page && !inline) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [page, inline, query.dataUpdatedAt]);
  const w = demo ?? query.data,
    p = w?.pet,
    q = w?.proposal;
  const offline = useOffline();
  const account = useMe().data;
  const me = demo ? undefined : account;
  const home = useQuery({
    queryKey: demo ? ['sample-home'] : ['home', me?.couple?.id],
    queryFn: api.home,
    enabled: !demo && !!me?.couple?.id && page === 'Journal',
  });
  const rewards = useQuery({
    queryKey: demo ? ['sample-rewards'] : ['rewards'],
    queryFn: api.rewards,
    enabled: !demo && !!me?.couple?.id,
  });
  const [name, set] = useState(''),
    [nature, choose] = useState<Nature>('Calm');
  const [rose, label] = useState('First light'),
    [note, write] = useState(''),
    [date, when] = useState(new Date().toISOString().slice(0, 10));
  const [choice, pick] = useState<Species>('snow');
  const [adding, discover] = useState(false);
  const [flower, sow] = useState<Flower>('Rose');
  const [planting, form] = useState(false);
  const { colors, reduceMotion, scheme, tap } = useTheme();
  const [blink, smile] = useState(false);
  useEffect(() => {
    if (reduceMotion || (page ?? (inline ? 'Pets' : null)) !== 'Pets') return;
    let timeout: ReturnType<typeof setTimeout>;
    const interval = setInterval(() => {
      smile(true);
      timeout = setTimeout(() => smile(false), 520);
    }, 4300);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [reduceMotion, page, inline]);
  const tab = page ?? 'Pets';
  if (!w)
    return query.isError ? (
      <ErrorState message={errorText(query.error)} onRetry={() => void query.refetch()} />
    ) : (
      <Loading layout="cards" />
    );
  const now = demo ? w.now : w.now + Math.max(0, clock - query.dataUpdatedAt);
  const available = (Object.keys(companions) as Species[]).filter(
    (id) => id !== p?.species && !w.resting?.some((r) => r.species === id),
  );
  const species = available.includes(choice) ? choice : (available[0] ?? 'snow');
  const profile = p && !adding && !q;
  const nextLevel = 2 + (w.resting?.length ?? 0);
  const focused = w.plants.find((r) => r.id === selected) ?? w.plants[0];
  const visit = (t: Tab) => {
    if (t === 'Journal' && w.gifts?.some((g) => g.recipient === me?.user.id && !g.opened)) read('Letters');
    show(t);
  };
  const chosen = trial ?? p?.silk ?? 'Rose';
  const ownedSilk = chosen === 'Rose' ? w.owned : w.silks?.includes(chosen);
  const rank = levelFor(demo ? 235 : (rewards.data?.xp ?? 0));
  const busy = offline || mutation.isPending;
  const button = (title: string, a: WorldAction) => (
    <Button
      key={'id' in a ? a.id + title : title}
      label={title}
      size="sm"
      variant="secondary"
      disabled={busy}
      onPress={() => act(a)}
    />
  );
  const last = w.log[0];
  const moments: Record<string, string> = {
    position: 'arranged a plant',
    displayGift: 'arranged a flower card',
    tailor: 'chose a new silk',
    gift: 'sent a flower card',
    openGift: 'opened a flower card',
    feature: 'chose a garden centerpiece',
    portrait: 'saved a portrait',
    propose: 'suggested a companion',
    confirm: 'welcomed a new pet',
    cancel: 'closed an invitation',
    plant: 'planted a flower',
    water: 'watered the garden',
    pot: 'changed a pot',
    move: 'moved a plant',
    harvest: 'picked a flower',
    buy: 'chose a rose ribbon',
    wear: 'changed a ribbon',
    restSpot: 'picked a nap spot',
    visit: 'brought a pet into the room',
    feed: 'served a meal',
    drink: 'filled the water bowl',
    greet: 'said hello',
    pet: 'gave a cuddle',
    play: 'played together',
    brush: 'brushed a pet',
    treat: 'gave a treat',
    sleep: 'settled a pet for a nap',
  };
  // A saved portrait uses the four durable poses, even while a longer clip plays.
  const savedPose =
    action?.kind === 'sleep' ? 10 : action?.kind === 'feed' || action?.kind === 'treat' ? 11 : action ? 9 : 8;

  const frame = blink ? 9 : 8;
  const respond = (kind: (typeof care)[number]) => {
    animate({ kind, id: randomUUID() });
    if (!busy) act({ kind });
  };
  const body = (
    <Stack gap={14}>
      <Switcher options={tabs} value={tab} onChange={visit} />
      {offline && <Text muted>Offline · Reconnect to share changes.</Text>}
      {query.isError || mutation.isError ? (
        <ErrorState
          message={errorText(mutation.error ?? query.error)}
          onRetry={() => {
            mutation.reset();
            void query.refetch();
          }}
        />
      ) : null}
      {tab === 'Pets' ? (
        <Stack gap={16}>
          <Nook
            action={demo && sampleAction ? sampleAction : action}
            key={profile ? p.id : species}
            pet={profile ? p : undefined}
            species={profile ? p.species : (q?.species ?? species)}
            frame={blink && (!profile || frame === 8) ? 9 : profile ? frame : 8}
            silk={chosen}
            ribbon={profile && (p.ribbon || !!trial || (!w.owned && preview))}
            onCare={respond}
          />

          {/* Companion Identity Header */}
          <Stack gap={6} style={{ alignItems: 'center' }}>
            <Text center variant="display" style={{ fontSize: 32, lineHeight: 36 }}>
              {profile ? p.name : (q?.name ?? companions[species].species)}
            </Text>
            <Row
              gap={6}
              style={{
                backgroundColor: colors.surfaceMuted,
                paddingHorizontal: 12,
                paddingVertical: 5,
                borderRadius: 999,
              }}
            >
              <Icon
                name={profile ? 'paw-outline' : 'sparkles-outline'}
                size={12}
                color={colors.primaryText}
              />
              <Text variant="caption" weight="semibold" color={colors.textMuted}>
                {profile
                  ? [companions[p.species].species, ageStage(p.born, now), p.nature].join(' · ')
                  : q
                    ? `${q.nature} · Adoption invitation`
                    : p
                      ? 'Meet a new friend'
                      : 'Your first companion is free'}
              </Text>
            </Row>
            {profile && (
              <Text variant="caption" center muted style={{ paddingHorizontal: 16 }}>
                Home since {new Date(p.born).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })} · Loves {companions[p.species].food} and the {personalities[p.nature][0]}
              </Text>
            )}
          </Stack>

          {profile ? (
            <Stack gap={16}>
              <CareTray busy={busy} act={respond} />

              {/* Little Comforts Card */}
              <Stack gap={10}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                  <Text variant="cardTitle" weight="bold">
                    Little comforts
                  </Text>
                  <Row
                    gap={4}
                    style={{
                      backgroundColor: w.owned
                        ? scheme === 'dark'
                          ? 'rgba(56, 176, 115, 0.16)'
                          : '#E7F6EE'
                        : colors.surfaceMuted,
                      paddingHorizontal: 9,
                      paddingVertical: 4,
                      borderRadius: 999,
                    }}
                  >
                    <Icon
                      name={w.owned ? 'ribbon' : 'sparkles-outline'}
                      size={11}
                      color={w.owned ? colors.success : colors.primaryText}
                    />
                    <Text
                      variant="caption"
                      weight="bold"
                      color={w.owned ? colors.success : colors.textMuted}
                    >
                      {w.owned ? `${p.silk ?? 'Rose'} silk` : 'Silk & ribbon'}
                    </Text>
                  </Row>
                </Row>

                <View
                  style={{
                    backgroundColor: colors.surface,
                    borderRadius: 22,
                    padding: 14,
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
                  {w.owned ? (
                    <Stack gap={12}>
                      <Row gap={6}>
                        {(Object.keys(silks) as Silk[]).map((key) => {
                          const active = chosen === key;
                          return (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={'Preview ' + key + ' silk'}
                              accessibilityState={{ selected: active }}
                              key={key}
                              style={({ pressed }) => ({
                                flex: 1,
                                alignItems: 'center',
                                gap: 5,
                                opacity: pressed ? 0.72 : 1,
                              })}
                              onPress={() => {
                                tap();
                                testSilk(key);
                              }}
                            >
                              <View
                                style={{
                                  padding: 3,
                                  borderRadius: 999,
                                  borderWidth: 2,
                                  borderColor: active ? colors.primaryText : 'transparent',
                                }}
                              >
                                <View
                                  style={{
                                    width: 34,
                                    height: 34,
                                    borderRadius: 17,
                                    backgroundColor: silks[key].color,
                                    borderWidth: StyleSheet.hairlineWidth,
                                    borderColor: 'rgba(0,0,0,0.12)',
                                  }}
                                />
                              </View>
                              <Text
                                variant="caption"
                                weight={active ? 'bold' : 'medium'}
                                color={active ? colors.primaryText : colors.textMuted}
                                style={{ fontSize: 11 }}
                              >
                                {key}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </Row>

                      {trial && (
                        <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(260)}>
                          <Row
                            gap={12}
                            style={{
                              backgroundColor: colors.surfaceMuted,
                              borderRadius: 18,
                              padding: 10,
                              alignItems: 'center',
                            }}
                          >
                            <View
                              style={{
                                width: 72,
                                height: 72,
                                borderRadius: 14,
                                backgroundColor: colors.surface,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Portrait size={64} species={p.species} frame={8} silk={trial} ribbon />
                            </View>
                            <Stack gap={6} style={{ flex: 1 }}>
                              <Text variant="small" weight="bold">
                                {trial} silk preview
                              </Text>
                              <Row gap={6} wrap>
                                <Button
                                  size="sm"
                                  label={
                                    ownedSilk
                                      ? `Wear ${trial}`
                                      : rank < silks[trial].level
                                        ? `Level ${silks[trial].level}`
                                        : `Buy · ${silks[trial].price} coins`
                                  }
                                  disabled={
                                    busy ||
                                    (!ownedSilk &&
                                      (rank < silks[trial].level ||
                                        (rewards.data?.coins ?? 0) < silks[trial].price))
                                  }
                                  onPress={() => act({ kind: 'tailor', silk: trial })}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  label="Cancel"
                                  onPress={() => testSilk(undefined)}
                                />
                              </Row>
                            </Stack>
                          </Row>
                        </Animated.View>
                      )}
                    </Stack>
                  ) : (
                    <Row gap={12} style={{ alignItems: 'center' }}>
                      <View
                        style={{
                          width: 72,
                          height: 72,
                          borderRadius: 16,
                          backgroundColor: scheme === 'dark' ? '#33222B' : '#FCEEF2',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Portrait size={64} species={p.species} frame={8} ribbon />
                      </View>
                      <Stack gap={4} style={{ flex: 1 }}>
                        <Text variant="small" weight="bold">
                          Rose silk ribbon
                        </Text>
                        <Text variant="caption" muted>
                          A timeless keepsake bow shared by all your companions.
                        </Text>
                        <Row gap={6} style={{ marginTop: 2 }}>
                          <Chip
                            selected={preview}
                            label={preview ? 'Remove preview' : 'Try it on'}
                            onPress={() => tryBow(!preview)}
                          />
                        </Row>
                      </Stack>
                    </Row>
                  )}

                  {/* Quick Comfort Toggles */}
                  <Row
                    gap={8}
                    wrap
                    style={{
                      paddingTop: 12,
                      borderTopWidth: StyleSheet.hairlineWidth,
                      borderTopColor: colors.border,
                    }}
                  >
                    <Button
                      size="sm"
                      variant="secondary"
                      icon="moon-outline"
                      label={`Nap by ${p.spot}`}
                      disabled={busy}
                      onPress={() => act({ kind: 'restSpot' })}
                    />
                    {!trial &&
                      (w.owned ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          icon="ribbon-outline"
                          label={p.ribbon ? 'Remove ribbon' : 'Wear ribbon'}
                          disabled={busy}
                          onPress={() => act({ kind: 'wear' })}
                        />
                      ) : (
                        <Button
                          size="sm"
                          icon="star"
                          label={`Buy ribbon · ${economy.ribbon}`}
                          disabled={busy}
                          onPress={() => act({ kind: 'buy' })}
                        />
                      ))}
                    {!trial && !(!w.owned && preview) && (
                      <Button
                        size="sm"
                        variant="outline"
                        icon="camera-outline"
                        label="Save portrait"
                        disabled={busy}
                        onPress={() =>
                          act({
                            kind: 'portrait',
                            frame: blink && savedPose === 8 ? 9 : savedPose,
                          })
                        }
                      />
                    )}
                  </Row>
                </View>
              </Stack>

              {/* Companions & Visiting */}
              {(!!w.resting?.length || available.length > 0) && (
                <Stack gap={10}>
                  <Text variant="cardTitle" weight="bold" style={{ paddingHorizontal: 2 }}>
                    Companions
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
                    {w.resting?.map((r, idx) => (
                      <Row
                        key={r.id}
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
                            width: 46,
                            height: 46,
                            borderRadius: 14,
                            backgroundColor: colors.surfaceMuted,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Portrait size={42} species={r.species} frame={8} silk={r.silk} ribbon={r.ribbon} />
                        </View>
                        <Stack gap={1} style={{ flex: 1 }}>
                          <Text variant="small" weight="bold">
                            {r.name}
                          </Text>
                          <Text variant="caption" muted>
                            {companions[r.species].species} · Resting
                          </Text>
                        </Stack>
                        <Button
                          size="sm"
                          variant="secondary"
                          label="Invite in"
                          disabled={busy}
                          onPress={() => act({ kind: 'visit', id: r.id })}
                        />
                      </Row>
                    ))}
                    {available.length > 0 && (
                      <View
                        style={{
                          padding: 14,
                          borderTopWidth: w.resting?.length ? StyleSheet.hairlineWidth : 0,
                          borderTopColor: colors.border,
                        }}
                      >
                        <Button
                          size="md"
                          variant={levelFor(rewards.data?.xp ?? 0) >= nextLevel ? 'primary' : 'outline'}
                          icon={levelFor(rewards.data?.xp ?? 0) >= nextLevel ? 'paw-outline' : 'lock-closed-outline'}
                          label={
                            levelFor(rewards.data?.xp ?? 0) >= nextLevel
                              ? 'Meet another friend'
                              : `New friend unlocks at level ${nextLevel}`
                          }
                          disabled={levelFor(rewards.data?.xp ?? 0) < nextLevel}
                          onPress={() => discover(true)}
                        />
                      </View>
                    )}
                  </View>
                </Stack>
              )}

              {/* Portrait Gallery */}
              {!!p.portraits?.length && (
                <Stack gap={10}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                    <Text variant="cardTitle" weight="bold">
                      Portrait gallery
                    </Text>
                    <View
                      style={{
                        backgroundColor: colors.surfaceMuted,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                      }}
                    >
                      <Text
                        variant="caption"
                        weight="bold"
                        color={colors.textMuted}
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {p.portraits.length} / 6
                      </Text>
                    </View>
                  </Row>
                  <View
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: 22,
                      padding: 12,
                      borderWidth: StyleSheet.hairlineWidth * 2,
                      borderColor: colors.border,
                      shadowColor: '#1B2235',
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                      shadowRadius: 12,
                      elevation: 2,
                    }}
                  >
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                      {p.portraits.map((photo) => (
                        <View
                          key={photo.at}
                          style={{
                            width: '30.5%',
                            alignItems: 'center',
                            backgroundColor: colors.surfaceMuted,
                            borderRadius: 16,
                            paddingTop: 8,
                            paddingBottom: 7,
                            paddingHorizontal: 4,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: colors.border,
                            gap: 4,
                          }}
                        >
                          <Portrait
                            frame={photo.frame}
                            size={72}
                            species={p.species}
                            silk={photo.silk}
                            ribbon={photo.ribbon}
                          />
                          <Text variant="caption" muted style={{ fontSize: 10 }}>
                            {new Date(photo.at).toLocaleDateString(undefined, {
                              month: 'short',
                              day: 'numeric',
                            })}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                </Stack>
              )}

              {/* Recent Care Log */}
              {Object.keys(p.actions).length > 0 && (
                <Stack gap={10}>
                  <Text variant="cardTitle" weight="bold" style={{ paddingHorizontal: 2 }}>
                    Care rhythms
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
                    {Object.entries(p.actions).map(([kind, time], idx) => (
                      <Row
                        key={kind}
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
                            width: 34,
                            height: 34,
                            borderRadius: 11,
                            backgroundColor: colors.primarySoft,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="heart-outline" size={16} color={colors.primaryText} />
                        </View>
                        <Text variant="small" weight="semibold" style={{ flex: 1, textTransform: 'capitalize' }}>
                          {kind === 'drink' ? 'Water' : kind}
                        </Text>
                        <Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
                          {new Date(time).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                          {new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                        </Text>
                      </Row>
                    ))}
                  </View>
                </Stack>
              )}
            </Stack>
          ) : q ? (
            /* Adoption Proposal Card */
            <View
              style={{
                backgroundColor: scheme === 'dark' ? '#2F2538' : '#F8F4FF',
                borderRadius: 24,
                padding: 20,
                gap: 14,
                alignItems: 'center',
                borderWidth: 1.5,
                borderColor: scheme === 'dark' ? 'rgba(182, 166, 255, 0.35)' : '#DCD0FA',
                shadowColor: '#3A2D5C',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: scheme === 'dark' ? 0.3 : 0.08,
                shadowRadius: 14,
                elevation: 3,
              }}
            >
              <View
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 26,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="heart" size={22} color={colors.primaryText} />
              </View>
              <Stack gap={4} style={{ alignItems: 'center' }}>
                <Text variant="cardTitle" weight="bold" center>
                  {q.actor === me?.user.id ? 'Invitation sent' : `Welcome ${q.name} home?`}
                </Text>
                <Text variant="small" muted center style={{ maxWidth: 260 }}>
                  {q.actor === me?.user.id
                    ? 'Your invitation is waiting for your partner to confirm.'
                    : `Your partner would love to adopt ${q.name} (${companions[q.species].species}) with you.`}
                </Text>
              </Stack>
              <Row gap={10} style={{ alignSelf: 'stretch', justifyContent: 'center' }}>
                {q.actor !== me?.user.id && (
                  <Button
                    size="md"
                    label="Welcome home"
                    icon="checkmark-circle-outline"
                    disabled={busy}
                    onPress={() => act({ kind: 'confirm' })}
                  />
                )}
                <Button
                  size="md"
                  variant="outline"
                  label="Choose again"
                  disabled={busy}
                  onPress={() => act({ kind: 'cancel' })}
                />
              </Row>
            </View>
          ) : (
            /* Adopt a Companion Sub-page */
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 24,
                padding: 16,
                gap: 16,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
                shadowRadius: 14,
                elevation: 3,
              }}
            >
              <Stack gap={8}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  CHOOSE A COMPANION
                </Text>
                <Row gap={8} wrap>
                  {available.map((id) => {
                    const active = species === id;
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          tap();
                          pick(id);
                        }}
                        style={({ pressed }) => ({
                          flex: 1,
                          minWidth: 72,
                          alignItems: 'center',
                          gap: 4,
                          paddingVertical: 8,
                          paddingHorizontal: 4,
                          borderRadius: 16,
                          borderWidth: 1.5,
                          borderColor: active ? colors.primaryText : colors.border,
                          backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                          opacity: pressed ? 0.72 : 1,
                        })}
                      >
                        <Portrait size={48} species={id} frame={8} />
                        <Text
                          variant="caption"
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.primaryText : colors.textMuted}
                          numberOfLines={1}
                          style={{ fontSize: 11 }}
                        >
                          {companions[id].species.split(' ').pop() ?? id}
                        </Text>
                      </Pressable>
                    );
                  })}
                </Row>
              </Stack>

              <TextField
                label="What shall we call them?"
                value={name}
                onChangeText={set}
                maxLength={32}
              />

              <Stack gap={8}>
                <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                  PERSONALITY
                </Text>
                <Row wrap gap={6}>
                  {Object.keys(personalities).map((n) => (
                    <Chip key={n} label={n} selected={nature === n} onPress={() => choose(n as Nature)} />
                  ))}
                </Row>
                <Row
                  gap={6}
                  style={{
                    backgroundColor: colors.surfaceMuted,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 12,
                  }}
                >
                  <Icon name="home-outline" size={14} color={colors.primaryText} />
                  <Text variant="caption" muted>
                    Favourite corner · The {personalities[nature][0]}
                  </Text>
                </Row>
              </Stack>

              <Stack gap={8}>
                <Button
                  label="Invite my partner to adopt"
                  icon="heart-outline"
                  disabled={busy || !name.trim() || !me?.couple?.partner}
                  onPress={() => {
                    discover(false);
                    act({ kind: 'propose', name, nature, species });
                  }}
                />
                {p && (
                  <Button
                    variant="outline"
                    size="md"
                    label="Back to my pet"
                    onPress={() => discover(false)}
                  />
                )}
              </Stack>

              {!me?.couple?.partner && (
                <Text variant="caption" muted center>
                  Pair with your partner to choose a companion together.
                </Text>
              )}
            </View>
          )}
        </Stack>
      ) : tab === 'Garden' ? (
        <Stack gap={16}>
          <Terrace
            watering={
              mutation.isPending && mutation.variables.action.kind === 'water'
                ? mutation.variables.action.id
                : undefined
            }
            plants={w.plants}
            now={now}
            selected={focused?.id}
            onSelect={(id) => {
              choosePlant(id);
              timeline(false);
              form(false);
              place(false);
              tap();
            }}
          />

          {/* Garden Header */}
          <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
            <Stack gap={1}>
              <Text variant="display" style={{ fontSize: 28, lineHeight: 32 }}>
                Memory garden
              </Text>
              <Text variant="caption" muted>
                Tend moments that bloom over time
              </Text>
            </Stack>
            {!!w.plants.length && (
              <Chip
                label={history ? 'Close timeline' : 'Timeline'}
                selected={history}
                onPress={() => {
                  timeline(!history);
                  form(false);
                }}
              />
            )}
          </Row>

          {/* Seasonal Events */}
          {w.events?.map((e) => {
            const tended = Boolean(w.seasons?.[e]);
            return (
              <Row
                key={e}
                gap={10}
                style={{
                  backgroundColor: scheme === 'dark' ? 'rgba(92, 175, 118, 0.14)' : '#EAF6ED',
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: scheme === 'dark' ? 'rgba(130, 215, 155, 0.28)' : '#CBE6D1',
                  paddingHorizontal: 14,
                  paddingVertical: 11,
                  borderRadius: 18,
                  alignItems: 'center',
                }}
              >
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 11,
                    backgroundColor: scheme === 'dark' ? 'rgba(110, 200, 140, 0.22)' : '#D7EEDC',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={tended ? 'checkmark-circle' : 'sparkles-outline'} size={17} color="#2F7D49" />
                </View>
                <Stack gap={1} style={{ flex: 1 }}>
                  <Text variant="small" weight="bold">
                    {e}
                  </Text>
                  <Text variant="caption" muted>
                    {tended ? 'Seasonal flower tended together' : 'Water a plant to join this season'}
                  </Text>
                </Stack>
              </Row>
            );
          })}

          {/* Empty State */}
          {!w.plants.length && !planting && (
            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 24,
                paddingVertical: 28,
                paddingHorizontal: 22,
                alignItems: 'center',
                gap: 10,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
              }}
            >
              <View
                style={{
                  width: 56,
                  height: 56,
                  borderRadius: 20,
                  backgroundColor: scheme === 'dark' ? 'rgba(98, 185, 125, 0.16)' : '#E8F5EB',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon name="leaf-outline" size={26} color={scheme === 'dark' ? '#9EE0B0' : '#327A48'} />
              </View>
              <Text variant="cardTitle" weight="bold" center>
                Plant your first memory
              </Text>
              <Text variant="small" muted center style={{ maxWidth: 260 }}>
                Add a date and a few words to revisit together whenever it blooms.
              </Text>
            </View>
          )}

          {/* Primary Plant Toggle */}
          {w.plants.length < 8 && (
            <Button
              variant={planting ? 'outline' : 'primary'}
              icon={planting ? 'close' : 'leaf-outline'}
              label={planting ? 'Close planting tray' : 'Plant a flower'}
              onPress={() => {
                form(!planting);
                timeline(false);
              }}
            />
          )}

          {/* Planting Sub-page */}
          {planting && (
            <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(300)}>
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 24,
                  padding: 16,
                  gap: 14,
                  borderWidth: StyleSheet.hairlineWidth * 2,
                  borderColor: colors.border,
                  shadowColor: '#1B2235',
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
                  shadowRadius: 14,
                  elevation: 3,
                }}
              >
                {/* Live Bloom Preview */}
                <Row
                  gap={14}
                  style={{
                    backgroundColor: scheme === 'dark' ? '#202E24' : '#EAF4EA',
                    borderRadius: 20,
                    padding: 14,
                    alignItems: 'center',
                    borderWidth: 1,
                    borderColor: scheme === 'dark' ? 'rgba(130, 210, 150, 0.18)' : '#D0E6D2',
                  }}
                >
                  <View
                    style={{
                      width: 82,
                      height: 82,
                      borderRadius: 18,
                      backgroundColor: scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.75)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Portrait size={74} frame={3} flower={flower} />
                  </View>
                  <Stack gap={3} style={{ flex: 1 }}>
                    <Text variant="cardTitle" weight="bold">
                      {rose.trim() || flower}
                    </Text>
                    <Text variant="caption" muted>
                      {flower} · Blooms in {flowers[flower].days} days
                    </Text>
                  </Stack>
                </Row>

                {/* Flower Selector */}
                <Stack gap={8}>
                  <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                    CHOOSE A SEED
                  </Text>
                  <Row gap={8}>
                    {(Object.keys(flowers) as Flower[]).map((f) => {
                      const active = f === flower;
                      return (
                        <Pressable
                          key={f}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            tap();
                            sow(f);
                          }}
                          style={({ pressed }) => ({
                            flex: 1,
                            alignItems: 'center',
                            gap: 4,
                            paddingVertical: 7,
                            borderRadius: 14,
                            borderWidth: 1.5,
                            borderColor: active ? '#3B7F50' : colors.border,
                            backgroundColor: active
                              ? scheme === 'dark'
                                ? 'rgba(90, 175, 118, 0.18)'
                                : '#E9F5EC'
                              : colors.surfaceMuted,
                            opacity: pressed ? 0.72 : 1,
                          })}
                        >
                          <Portrait size={42} frame={3} flower={f} />
                          <Text
                            variant="caption"
                            weight={active ? 'bold' : 'medium'}
                            color={active ? (scheme === 'dark' ? '#A8E6B8' : '#2D6E41') : colors.textMuted}
                            style={{ fontSize: 11 }}
                          >
                            {f}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </Row>
                </Stack>

                <TextField label="Plant name" value={rose} onChangeText={label} maxLength={32} />
                <DateField
                  label="Occasion"
                  value={date}
                  onChange={(next) => {
                    if (next) when(next);
                  }}
                />
                <TextField label="A memory (optional)" value={note} onChangeText={write} maxLength={240} />
                <Button
                  label="Plant together"
                  icon="leaf-outline"
                  disabled={busy || !rose.trim()}
                  onPress={() => {
                    act({ kind: 'plant', flower, name: rose, note, date });
                  }}
                />
              </View>
            </Animated.View>
          )}

          {/* Focused Plant Card / Timeline List */}
          {!planting &&
            (history ? [...w.plants] : focused ? [focused] : [])
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((r) => {
                const stage = growth(r, now);
                const stageName = ['Seed', 'Sprout', 'Young', 'In bloom'][stage];
                const watered = r.last !== undefined && Math.floor(r.last / dayMs) === Math.floor(now / dayMs);
                const progress = Math.max(
                  0,
                  Math.min(1, ((now - r.planted) / dayMs + r.water / 4) / flowers[r.flower].days),
                );
                const pct = Math.round(progress * 100);
                return (
                  <View
                    key={r.id}
                    style={{
                      backgroundColor: colors.surface,
                      borderRadius: 24,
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
                    <Row gap={14} style={{ alignItems: 'center' }}>
                      <View
                        style={{
                          width: 96,
                          height: 96,
                          borderRadius: 20,
                          backgroundColor: scheme === 'dark' ? '#233227' : '#E2EFE0',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Animated.View key={stage} entering={reduceMotion ? undefined : ZoomIn.duration(480)}>
                          <Portrait size={88} flower={r.flower} frame={stage} jade={r.jade} />
                        </Animated.View>
                      </View>
                      <Stack style={{ flex: 1 }} gap={5}>
                        <Text variant="cardTitle" weight="bold" style={{ fontSize: 18 }}>
                          {r.name}
                        </Text>
                        <Text variant="caption" muted>
                          {r.flower} · {r.date}
                        </Text>
                        <Row gap={6} wrap>
                          <Row
                            gap={4}
                            style={{
                              backgroundColor:
                                stage === 3
                                  ? scheme === 'dark'
                                    ? 'rgba(232, 174, 65, 0.16)'
                                    : '#FFF6E1'
                                  : scheme === 'dark'
                                    ? 'rgba(92, 175, 118, 0.16)'
                                    : '#E7F5EB',
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 999,
                            }}
                          >
                            <Icon
                              name={stage === 3 ? 'sparkles' : 'leaf-outline'}
                              size={11}
                              color={stage === 3 ? '#D69524' : '#327A48'}
                            />
                            <Text
                              variant="caption"
                              weight="bold"
                              color={
                                stage === 3
                                  ? scheme === 'dark'
                                    ? '#FFD880'
                                    : '#9C6812'
                                  : scheme === 'dark'
                                    ? '#9CE0B0'
                                    : '#2D6E41'
                              }
                              style={{ fontSize: 11 }}
                            >
                              {stageName}
                            </Text>
                          </Row>
                          <View
                            style={{
                              backgroundColor: colors.surfaceMuted,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 999,
                            }}
                          >
                            <Text
                              variant="caption"
                              weight="semibold"
                              color={colors.textMuted}
                              style={{ fontSize: 11, fontVariant: ['tabular-nums'] }}
                            >
                              {r.flowers} picked
                            </Text>
                          </View>
                        </Row>
                      </Stack>
                    </Row>

                    {/* Growth Meter */}
                    <Stack gap={6}>
                      <View
                        style={{
                          height: 7,
                          borderRadius: 999,
                          backgroundColor: colors.surfaceMuted,
                          overflow: 'hidden',
                        }}
                      >
                        <View
                          style={{
                            height: 7,
                            borderRadius: 999,
                            width: `${Math.max(4, pct)}%`,
                            backgroundColor: stage === 3 ? '#E0A83A' : '#65945C',
                          }}
                        />
                      </View>
                      <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text variant="caption" muted>
                          {watered ? 'Watered today · soil is moist' : 'Ready for a gentle watering'}
                        </Text>
                        <Text variant="caption" weight="bold" muted style={{ fontVariant: ['tabular-nums'] }}>
                          {pct}%
                        </Text>
                      </Row>
                    </Stack>

                    {/* Memory Quote Box */}
                    {r.note ? (
                      <View
                        style={{
                          backgroundColor: colors.surfaceMuted,
                          borderRadius: 14,
                          paddingHorizontal: 12,
                          paddingVertical: 10,
                          borderLeftWidth: 3,
                          borderLeftColor: '#749669',
                        }}
                      >
                        <Text variant="small" style={{ lineHeight: 20 }}>
                          {r.note}
                        </Text>
                      </View>
                    ) : null}

                    {/* Actions */}
                    {history ? (
                      <Button
                        size="md"
                        variant="secondary"
                        icon="water-outline"
                        label="Tend this plant"
                        onPress={() => {
                          choosePlant(r.id);
                          timeline(false);
                          place(false);
                        }}
                      />
                    ) : (
                      <Stack gap={10}>
                        <Row
                          gap={8}
                          wrap
                          style={{
                            paddingTop: 10,
                            borderTopWidth: StyleSheet.hairlineWidth,
                            borderTopColor: colors.border,
                          }}
                        >
                          {(!watered || !r.wateredBy?.includes(me?.user.id ?? '')) && (
                            <Button
                              size="sm"
                              icon="water-outline"
                              label={watered ? 'Water together' : 'Water'}
                              disabled={busy}
                              onPress={() => act({ kind: 'water', id: r.id })}
                            />
                          )}
                          {stage === 3 && (
                            <Button
                              size="sm"
                              variant="secondary"
                              icon="flower-outline"
                              label="Pick a flower"
                              disabled={busy}
                              onPress={() => act({ kind: 'harvest', id: r.id })}
                            />
                          )}
                          <Button
                            size="sm"
                            variant={arrange ? 'outline' : 'secondary'}
                            icon={arrange ? 'checkmark-outline' : 'move-outline'}
                            label={arrange ? 'Done arranging' : 'Arrange'}
                            onPress={() => place(!arrange)}
                          />
                        </Row>

                        {arrange && (
                          <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(220)}>
                            <Stack
                              gap={8}
                              style={{
                                backgroundColor: colors.surfaceMuted,
                                borderRadius: 16,
                                padding: 12,
                              }}
                            >
                              <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                                PLACEMENT & POT
                              </Text>
                              <Row gap={6} wrap>
                                {button('Front of salon', { kind: 'feature', id: r.id })}
                                {button(r.jade ? 'Clay pot' : 'Jade pot', { kind: 'pot', id: r.id })}
                                {button(r.inside ? 'To garden' : 'Bring inside', { kind: 'move', id: r.id })}
                                {r.inside && button('Left corner', { kind: 'position', id: r.id, tile: 92 })}
                                {r.inside && button('By the window', { kind: 'position', id: r.id, tile: 19 })}
                              </Row>
                            </Stack>
                          </Animated.View>
                        )}
                      </Stack>
                    )}
                  </View>
                );
              })}
        </Stack>
      ) : (
        <>
          <Switcher options={sections} value={section} onChange={read} variant="underline" />
          {section === 'Today' &&
            (() => {
              const doneMap = activities.map((a) =>
                Math.floor(now / dayMs) === w.day ? (w.today[a]?.length ?? 0) > 0 : false,
              );
              const doneCount = doneMap.filter(Boolean).length;
              const allDone = doneCount === activities.length;
              const meta: Record<
                (typeof activities)[number],
                {
                  title: string;
                  subtitle: string;
                  icon: 'water-outline' | 'tennisball-outline' | 'brush-outline';
                  tint: string;
                  darkTint: string;
                  iconColor: string;
                }
              > = {
                play: {
                  title: 'Play together',
                  subtitle: 'Share a joyful moment',
                  icon: 'tennisball-outline',
                  tint: '#EEF0FF',
                  darkTint: 'rgba(130, 148, 255, 0.16)',
                  iconColor: '#4A5CC7',
                },
                water: {
                  title: 'Water a plant',
                  subtitle: 'Keep your garden blooming',
                  icon: 'water-outline',
                  tint: '#E7F5F2',
                  darkTint: 'rgba(84, 190, 170, 0.16)',
                  iconColor: '#2B7F73',
                },
                brush: {
                  title: 'Brush your pet',
                  subtitle: 'A calm ritual of care',
                  icon: 'brush-outline',
                  tint: '#FFF0EA',
                  darkTint: 'rgba(240, 150, 115, 0.16)',
                  iconColor: '#B85D3E',
                },
              };
              return (
                <Stack gap={16}>
                  <LevelBanner
                    xp={demo ? 235 : (rewards.data?.xp ?? 0)}
                    coins={demo ? 540 : (rewards.data?.coins ?? 0)}
                  />
                  <Stack gap={10}>
                    <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                      <Text variant="cardTitle" weight="bold">
                        Today together
                      </Text>
                      <Row
                        gap={5}
                        style={{
                          backgroundColor: allDone
                            ? scheme === 'dark'
                              ? 'rgba(56, 176, 115, 0.18)'
                              : '#E6F6EE'
                            : colors.surfaceMuted,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                        }}
                      >
                        {allDone && <Icon name="checkmark-circle" size={13} color={colors.success} />}
                        <Text
                          variant="caption"
                          weight="bold"
                          color={allDone ? colors.success : colors.textMuted}
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {allDone ? 'All done' : `${doneCount} / ${activities.length}`}
                        </Text>
                      </Row>
                    </Row>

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
                      {activities.map((a, idx) => {
                        const done = doneMap[idx];
                        const item = meta[a];
                        return (
                          <Pressable
                            key={a}
                            accessibilityRole="button"
                            onPress={() => visit(a === 'water' ? 'Garden' : 'Pets')}
                            style={({ pressed }) => ({
                              backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                            })}
                          >
                            <Row
                              gap={12}
                              style={{
                                paddingHorizontal: 14,
                                paddingVertical: 13,
                                minHeight: 64,
                                alignItems: 'center',
                                borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                                borderTopColor: colors.border,
                              }}
                            >
                              <View
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 14,
                                  backgroundColor: scheme === 'dark' ? item.darkTint : item.tint,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon name={item.icon} size={21} color={item.iconColor} />
                              </View>
                              <Stack gap={2} style={{ flex: 1 }}>
                                <Text
                                  weight="bold"
                                  variant="small"
                                  color={done ? colors.textMuted : colors.text}
                                  style={{ fontSize: 15 }}
                                >
                                  {item.title}
                                </Text>
                                <Text variant="caption" muted numberOfLines={1}>
                                  {item.subtitle}
                                </Text>
                              </Stack>
                              {done ? (
                                <Row
                                  gap={4}
                                  style={{
                                    backgroundColor:
                                      scheme === 'dark' ? 'rgba(56, 176, 115, 0.16)' : '#E7F6EE',
                                    paddingHorizontal: 9,
                                    paddingVertical: 5,
                                    borderRadius: 999,
                                  }}
                                >
                                  <Icon name="checkmark" size={13} color={colors.success} />
                                  <Text variant="caption" weight="bold" color={colors.success}>
                                    Done
                                  </Text>
                                </Row>
                              ) : (
                                <Row gap={6} style={{ alignItems: 'center' }}>
                                  <Row
                                    gap={3}
                                    style={{
                                      backgroundColor:
                                        scheme === 'dark' ? 'rgba(232, 174, 65, 0.16)' : '#FFF6E1',
                                      borderWidth: StyleSheet.hairlineWidth,
                                      borderColor:
                                        scheme === 'dark' ? 'rgba(232, 174, 65, 0.28)' : '#F0D595',
                                      paddingHorizontal: 8,
                                      paddingVertical: 4,
                                      borderRadius: 999,
                                    }}
                                  >
                                    <Text
                                      variant="caption"
                                      weight="bold"
                                      color={scheme === 'dark' ? '#FFD880' : '#9C6812'}
                                      style={{ fontVariant: ['tabular-nums'] }}
                                    >
                                      +{economy.daily}
                                    </Text>
                                    <Icon name="star" color="#D69524" size={12} />
                                  </Row>
                                  <Icon name="chevron-forward" size={15} color={colors.textSubtle} />
                                </Row>
                              )}
                            </Row>
                          </Pressable>
                        );
                      })}
                    </View>

                    <Text variant="caption" muted center style={{ paddingHorizontal: 8, opacity: 0.85 }}>
                      Each activity earns {economy.xp} XP and {economy.daily} coins once per home per UTC day.
                    </Text>
                  </Stack>
                </Stack>
              );
            })()}
          {section === 'Letters' &&
            (() => {
              const gifts = w.gifts ?? [];
              const unreadCount = gifts.filter((g) => !g.opened && g.recipient === me?.user.id).length;
              const coins = rewards.data?.coins ?? 0;
              const canAfford = coins >= economy.gift;
              return (
                <Stack gap={16}>
                  {/* Editorial Hero Banner */}
                  <View
                    style={{
                      borderRadius: 26,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(28,39,60,0.08)',
                      backgroundColor: colors.surface,
                      shadowColor: '#1B2235',
                      shadowOffset: { width: 0, height: 8 },
                      shadowOpacity: scheme === 'dark' ? 0.35 : 0.1,
                      shadowRadius: 16,
                      elevation: 4,
                    }}
                  >
                    <Panorama name="mail" rounded={false} />
                    <Svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 360 160"
                      preserveAspectRatio="none"
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    >
                      <Defs>
                        <SvgLinearGradient id="mailScrim" x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0" stopColor="#261724" stopOpacity="0.06" />
                          <Stop offset="0.45" stopColor="#261724" stopOpacity="0.16" />
                          <Stop offset="1" stopColor="#261724" stopOpacity="0.78" />
                        </SvgLinearGradient>
                      </Defs>
                      <Rect x="0" y="0" width="360" height="160" fill="url(#mailScrim)" />
                    </Svg>
                    {unreadCount > 0 && (
                      <Row
                        gap={5}
                        style={{
                          position: 'absolute',
                          top: 14,
                          right: 14,
                          backgroundColor: '#C84E68',
                          paddingHorizontal: 10,
                          paddingVertical: 5,
                          borderRadius: 999,
                          shadowColor: '#000',
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.25,
                          shadowRadius: 4,
                        }}
                      >
                        <Icon name="mail-unread" size={12} color="#FFFFFF" />
                        <Text variant="caption" weight="bold" color="#FFFFFF">
                          {unreadCount} unread
                        </Text>
                      </Row>
                    )}
                    <Stack
                      gap={2}
                      style={{ position: 'absolute', bottom: 14, left: 18, right: 18 }}
                    >
                      <Text
                        variant="display"
                        color="#FFF8EE"
                        style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.3 }}
                      >
                        Little letters
                      </Text>
                      <Text variant="caption" color="#F3E5E9" weight="medium">
                        Notes and pressed flowers tucked between you
                      </Text>
                    </Stack>
                  </View>

                  {/* Action / Compose Toggle */}
                  <Button
                    variant={compose ? 'outline' : 'primary'}
                    icon={compose ? 'close' : 'create-outline'}
                    label={compose ? 'Close letter draft' : `Write a flower card · ${economy.gift} coins`}
                    onPress={() => setCompose(!compose)}
                  />

                  {/* Stationery Composer */}
                  {compose && (
                    <Animated.View entering={reduceMotion ? undefined : FadeInDown.duration(320)}>
                      <View
                        style={{
                          backgroundColor: colors.surface,
                          borderRadius: 24,
                          padding: 16,
                          gap: 14,
                          borderWidth: StyleSheet.hairlineWidth * 2,
                          borderColor: colors.border,
                          shadowColor: '#1B2235',
                          shadowOffset: { width: 0, height: 6 },
                          shadowOpacity: scheme === 'dark' ? 0.3 : 0.06,
                          shadowRadius: 14,
                          elevation: 3,
                        }}
                      >
                        {/* Live Postcard Preview */}
                        <View
                          style={{
                            borderRadius: 20,
                            padding: 18,
                            alignItems: 'center',
                            gap: 10,
                            backgroundColor: scheme === 'dark' ? '#36232D' : '#FFF1E8',
                            borderWidth: 1,
                            borderColor: scheme === 'dark' ? 'rgba(255, 200, 175, 0.16)' : '#F0D7C8',
                          }}
                        >
                          <View
                            style={{
                              width: '100%',
                              alignItems: 'center',
                              paddingVertical: 8,
                              paddingHorizontal: 10,
                              borderRadius: 14,
                              borderWidth: 1,
                              borderStyle: 'dashed',
                              borderColor: scheme === 'dark' ? 'rgba(255, 215, 195, 0.22)' : 'rgba(176, 114, 96, 0.28)',
                              gap: 8,
                            }}
                          >
                            <Portrait size={118} frame={3} flower={gift} />
                            <Text
                              center
                              variant="heading"
                              color={scheme === 'dark' ? '#FCEAE0' : '#5E343D'}
                              style={{ paddingHorizontal: 6 }}
                            >
                              {message.trim() || 'Thinking of you'}
                            </Text>
                            <Text
                              variant="caption"
                              color={scheme === 'dark' ? '#D6B6BE' : '#9E6E74'}
                              style={{ letterSpacing: 0.6 }}
                            >
                              {gift} · Sent with love
                            </Text>
                          </View>
                        </View>

                        {/* Flower Picker */}
                        <Stack gap={8}>
                          <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
                            CHOOSE A FLOWER
                          </Text>
                          <Row gap={8}>
                            {(Object.keys(flowers) as Flower[]).map((f) => {
                              const active = gift === f;
                              return (
                                <Pressable
                                  key={f}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: active }}
                                  onPress={() => {
                                    tap();
                                    selectGift(f);
                                  }}
                                  style={({ pressed }) => ({
                                    flex: 1,
                                    alignItems: 'center',
                                    gap: 4,
                                    paddingVertical: 7,
                                    borderRadius: 14,
                                    borderWidth: 1.5,
                                    borderColor: active ? colors.primaryText : colors.border,
                                    backgroundColor: active ? colors.primarySoft : colors.surfaceMuted,
                                    opacity: pressed ? 0.72 : 1,
                                  })}
                                >
                                  <Portrait size={42} frame={3} flower={f} />
                                  <Text
                                    variant="caption"
                                    weight={active ? 'bold' : 'medium'}
                                    color={active ? colors.primaryText : colors.textMuted}
                                    style={{ fontSize: 11 }}
                                  >
                                    {f}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </Row>
                        </Stack>

                        <TextField
                          label="Your note (optional)"
                          value={message}
                          onChangeText={setMessage}
                          maxLength={140}
                        />

                        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                          <Row
                            gap={5}
                            style={{
                              backgroundColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.14)' : '#FFF6E1',
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.28)' : '#F0D595',
                              paddingHorizontal: 10,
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
                              {coins} coins available
                            </Text>
                          </Row>
                          <Text variant="caption" muted style={{ fontVariant: ['tabular-nums'] }}>
                            {message.length} / 140
                          </Text>
                        </Row>

                        <Button
                          label={`Send letter · ${economy.gift} coins`}
                          icon="paper-plane-outline"
                          disabled={busy || !canAfford}
                          onPress={() => {
                            act({ kind: 'gift', flower: gift, message });
                          }}
                        />

                        <Text variant="caption" muted center style={{ opacity: 0.8 }}>
                          Cards use shared coins. The latest 24 stay in your box, including every unopened card.
                        </Text>
                      </View>
                    </Animated.View>
                  )}

                  {/* Letterbox Header */}
                  {gifts.length > 0 && (
                    <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                      <Text variant="cardTitle" weight="bold">
                        Your letterbox
                      </Text>
                      <View
                        style={{
                          backgroundColor: colors.surfaceMuted,
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                        }}
                      >
                        <Text
                          variant="caption"
                          weight="bold"
                          color={colors.textMuted}
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {gifts.length} {gifts.length === 1 ? 'card' : 'cards'}
                        </Text>
                      </View>
                    </Row>
                  )}

                  {/* Empty State */}
                  {!gifts.length && !compose && (
                    <View
                      style={{
                        backgroundColor: colors.surface,
                        borderRadius: 24,
                        paddingVertical: 28,
                        paddingHorizontal: 22,
                        alignItems: 'center',
                        gap: 10,
                        borderWidth: StyleSheet.hairlineWidth * 2,
                        borderColor: colors.border,
                      }}
                    >
                      <View
                        style={{
                          width: 56,
                          height: 56,
                          borderRadius: 20,
                          backgroundColor: scheme === 'dark' ? 'rgba(204, 118, 138, 0.16)' : '#FCEEF1',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Icon name="mail-open-outline" size={26} color={scheme === 'dark' ? '#F0A8B8' : '#B54E68'} />
                      </View>
                      <Text variant="cardTitle" weight="bold" center>
                        Your letterbox is quiet
                      </Text>
                      <Text variant="small" muted center style={{ maxWidth: 260 }}>
                        Choose a flower and tuck a warm note inside for your partner to open.
                      </Text>
                    </View>
                  )}

                  {/* Letter Cards */}
                  {gifts.map((g) => {
                    const fromMe = g.sender === me?.user.id;
                    const needsOpen = !g.opened && g.recipient === me?.user.id;
                    const displayed = w.displayedGift === g.id;
                    const dateLabel = new Date(g.at).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    });

                    if (needsOpen) {
                      return (
                        <View
                          key={g.id}
                          style={{
                            backgroundColor: scheme === 'dark' ? '#33222B' : '#FFF4EC',
                            borderRadius: 24,
                            padding: 18,
                            gap: 14,
                            borderWidth: 1.5,
                            borderColor: scheme === 'dark' ? 'rgba(232, 165, 135, 0.35)' : '#EAC2AE',
                            shadowColor: '#8B4A38',
                            shadowOffset: { width: 0, height: 6 },
                            shadowOpacity: scheme === 'dark' ? 0.3 : 0.1,
                            shadowRadius: 14,
                            elevation: 3,
                          }}
                        >
                          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                            <Row gap={10} style={{ alignItems: 'center' }}>
                              <View
                                style={{
                                  width: 44,
                                  height: 44,
                                  borderRadius: 22,
                                  backgroundColor: '#C84E68',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon name="heart" size={18} color="#FFF4F6" />
                              </View>
                              <Stack gap={2}>
                                <Text weight="bold" variant="small" style={{ fontSize: 15 }}>
                                  A sealed flower card
                                </Text>
                                <Text variant="caption" muted>
                                  From your partner · {dateLabel}
                                </Text>
                              </Stack>
                            </Row>
                            <View
                              style={{
                                backgroundColor: scheme === 'dark' ? 'rgba(200, 78, 104, 0.28)' : '#FBE4E9',
                                paddingHorizontal: 9,
                                paddingVertical: 4,
                                borderRadius: 999,
                              }}
                            >
                              <Text variant="caption" weight="bold" color={scheme === 'dark' ? '#FFA8BA' : '#B23A55'}>
                                New
                              </Text>
                            </View>
                          </Row>
                          <Button
                            size="md"
                            label="Open your flower card"
                            icon="mail-open-outline"
                            disabled={busy}
                            onPress={() => act({ kind: 'openGift', id: g.id })}
                          />
                        </View>
                      );
                    }

                    return (
                      <Animated.View
                        key={g.id + String(g.opened)}
                        entering={reduceMotion ? undefined : FadeInDown.duration(380)}
                      >
                        <View
                          style={{
                            backgroundColor: colors.surface,
                            borderRadius: 22,
                            padding: 14,
                            gap: 12,
                            borderWidth: StyleSheet.hairlineWidth * 2,
                            borderColor: displayed
                              ? scheme === 'dark'
                                ? 'rgba(232, 174, 65, 0.45)'
                                : '#E8C97E'
                              : colors.border,
                            shadowColor: '#1B2235',
                            shadowOffset: { width: 0, height: 4 },
                            shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                            shadowRadius: 12,
                            elevation: 2,
                          }}
                        >
                          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                            <Row gap={6} style={{ alignItems: 'center' }}>
                              <View
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: 999,
                                  backgroundColor: fromMe ? colors.primaryText : '#C84E68',
                                }}
                              />
                              <Text variant="caption" weight="bold" color={colors.textMuted}>
                                {fromMe ? 'From you' : 'For you'} · {dateLabel}
                              </Text>
                            </Row>
                            {displayed && (
                              <Row
                                gap={4}
                                style={{
                                  backgroundColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.16)' : '#FFF6E1',
                                  paddingHorizontal: 8,
                                  paddingVertical: 3,
                                  borderRadius: 999,
                                }}
                              >
                                <Icon name="sparkles" size={11} color="#D69524" />
                                <Text
                                  variant="caption"
                                  weight="bold"
                                  color={scheme === 'dark' ? '#FFD880' : '#9C6812'}
                                  style={{ fontSize: 11 }}
                                >
                                  In salon
                                </Text>
                              </Row>
                            )}
                          </Row>

                          <Row gap={12} style={{ alignItems: 'center' }}>
                            <View
                              style={{
                                width: 78,
                                height: 78,
                                borderRadius: 18,
                                backgroundColor: scheme === 'dark' ? '#2F212B' : '#FFF2EA',
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Portrait size={68} flower={g.flower} frame={3} />
                            </View>
                            <Stack gap={4} style={{ flex: 1 }}>
                              <Text
                                variant="small"
                                weight="medium"
                                style={{ fontSize: 15, lineHeight: 21 }}
                              >
                                {g.message || 'Thinking of you'}
                              </Text>
                              <Text variant="caption" muted>
                                {g.flower} flower card
                              </Text>
                            </Stack>
                          </Row>

                          {!!g.opened && (
                            <Row
                              style={{
                                paddingTop: 10,
                                borderTopWidth: StyleSheet.hairlineWidth,
                                borderTopColor: colors.border,
                                justifyContent: 'space-between',
                                alignItems: 'center',
                              }}
                            >
                              <Text variant="caption" muted>
                                {displayed ? 'Displayed on your table' : 'Keep it close in your salon'}
                              </Text>
                              <Button
                                size="sm"
                                variant={displayed ? 'outline' : 'secondary'}
                                icon={displayed ? 'eye-off-outline' : 'home-outline'}
                                label={displayed ? 'Take down' : 'Display'}
                                disabled={busy}
                                onPress={() => act({ kind: 'displayGift', id: g.id })}
                              />
                            </Row>
                          )}
                        </View>
                      </Animated.View>
                    );
                  })}
                </Stack>
              );
            })()}
          {section === 'Album' && (
            <Stack gap={14}>
              <Album world={w} />
              <Stack gap={10}>
                <Text variant="cardTitle" weight="bold" style={{ paddingHorizontal: 2 }}>
                  Keepsakes & home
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
                  <Row
                    gap={12}
                    style={{
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      alignItems: 'center',
                    }}
                  >
                    <View
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        backgroundColor: scheme === 'dark' ? 'rgba(218, 125, 148, 0.16)' : '#FCEEF2',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon name="ribbon-outline" size={20} color={scheme === 'dark' ? '#F2A8BA' : '#B84B68'} />
                    </View>
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text variant="small" weight="bold" style={{ fontSize: 15 }}>
                        Rose silk ribbon
                      </Text>
                      <Text variant="caption" muted>
                        A keepsake bow for every companion
                      </Text>
                    </Stack>
                    {w.owned ? (
                      <Row
                        gap={4}
                        style={{
                          backgroundColor: scheme === 'dark' ? 'rgba(56, 176, 115, 0.16)' : '#E7F6EE',
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: 999,
                        }}
                      >
                        <Icon name="checkmark" size={12} color={colors.success} />
                        <Text variant="caption" weight="bold" color={colors.success}>
                          Owned
                        </Text>
                      </Row>
                    ) : (
                      <Row
                        gap={3}
                        style={{
                          backgroundColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.16)' : '#FFF6E1',
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: scheme === 'dark' ? 'rgba(232, 174, 65, 0.28)' : '#F0D595',
                          paddingHorizontal: 9,
                          paddingVertical: 5,
                          borderRadius: 999,
                        }}
                      >
                        <Icon name="star" size={11} color="#D69524" />
                        <Text
                          variant="caption"
                          weight="bold"
                          color={scheme === 'dark' ? '#FFD880' : '#9C6812'}
                          style={{ fontVariant: ['tabular-nums'] }}
                        >
                          {economy.ribbon}
                        </Text>
                      </Row>
                    )}
                  </Row>

                  {home.data && (
                    <Row
                      gap={10}
                      style={{
                        paddingHorizontal: 14,
                        paddingVertical: 13,
                        borderTopWidth: StyleSheet.hairlineWidth,
                        borderTopColor: colors.border,
                      }}
                    >
                      {[
                        { label: 'Furnishings', value: home.data.owned.length },
                        { label: 'Placed', value: home.data.items.length },
                        { label: 'Walls', value: home.data.wall },
                      ].map((stat, idx) => (
                        <View
                          key={stat.label}
                          style={{
                            flex: 1,
                            alignItems: 'center',
                            borderLeftWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                            borderLeftColor: colors.border,
                            gap: 2,
                          }}
                        >
                          <Text
                            variant="cardTitle"
                            weight="bold"
                            style={{ fontVariant: ['tabular-nums'] }}
                          >
                            {stat.value}
                          </Text>
                          <Text variant="caption" muted>
                            {stat.label}
                          </Text>
                        </View>
                      ))}
                    </Row>
                  )}
                </View>
              </Stack>
            </Stack>
          )}
          {section === 'Today' &&
            (() => {
              const entries = Object.entries(milestones);
              const unlocked = Object.keys(w.badges).length;
              const total = entries.length;
              const badgePct = total > 0 ? Math.min(100, (100 * unlocked) / total) : 0;
              return (
                <Stack gap={10} style={{ marginTop: 4 }}>
                  <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                    <Text variant="cardTitle" weight="bold">
                      Achievements
                    </Text>
                    <Row
                      gap={5}
                      style={{
                        backgroundColor: colors.surfaceMuted,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                      }}
                    >
                      <Icon name="trophy-outline" size={12} color={colors.primaryText} />
                      <Text
                        variant="caption"
                        weight="bold"
                        color={colors.primaryText}
                        style={{ fontVariant: ['tabular-nums'] }}
                      >
                        {unlocked} / {total}
                      </Text>
                    </Row>
                  </Row>

                  <View
                    style={{
                      height: 4,
                      borderRadius: 999,
                      backgroundColor: colors.surfaceMuted,
                      overflow: 'hidden',
                      marginHorizontal: 2,
                    }}
                  >
                    <View
                      style={{
                        height: 4,
                        width: `${badgePct}%`,
                        borderRadius: 999,
                        backgroundColor: colors.primaryText,
                      }}
                    />
                  </View>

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
                    {entries.map(([name, [description, icon]], idx) => {
                      const time = w.badges[name];
                      const rewardCoins = name === 'Welcome Home' ? economy.welcome : economy.badge;
                      return (
                        <Row
                          key={name}
                          gap={12}
                          style={{
                            paddingHorizontal: 14,
                            paddingVertical: 13,
                            alignItems: 'center',
                            borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                            borderTopColor: colors.border,
                            opacity: time ? 1 : 0.72,
                          }}
                        >
                          <View
                            style={{
                              width: 44,
                              height: 44,
                              borderRadius: 14,
                              backgroundColor: time
                                ? scheme === 'dark'
                                  ? 'rgba(134, 114, 212, 0.22)'
                                  : '#F0ECFF'
                                : colors.surfaceMuted,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: time
                                ? scheme === 'dark'
                                  ? 'rgba(182, 166, 255, 0.35)'
                                  : '#DAD0FF'
                                : colors.border,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Icon
                              name={icon}
                              size={20}
                              color={time ? colors.primaryText : colors.textSubtle}
                            />
                            {time ? (
                              <View
                                style={{
                                  position: 'absolute',
                                  right: -3,
                                  bottom: -3,
                                  width: 16,
                                  height: 16,
                                  borderRadius: 999,
                                  backgroundColor: colors.success,
                                  borderWidth: 2,
                                  borderColor: colors.surface,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon name="checkmark" size={9} color="#FFFFFF" />
                              </View>
                            ) : null}
                          </View>
                          <Stack gap={2} style={{ flex: 1 }}>
                            <Text
                              variant="small"
                              weight={time ? 'bold' : 'semibold'}
                              color={time ? colors.text : colors.textMuted}
                              style={{ fontSize: 15 }}
                            >
                              {name}
                            </Text>
                            <Text variant="caption" muted numberOfLines={2}>
                              {time ? `Unlocked ${new Date(time).toLocaleDateString()}` : description}
                            </Text>
                          </Stack>
                          <Row
                            gap={3}
                            style={{
                              backgroundColor: time
                                ? scheme === 'dark'
                                  ? 'rgba(232, 174, 65, 0.16)'
                                  : '#FFF6E1'
                                : colors.surfaceMuted,
                              borderWidth: StyleSheet.hairlineWidth,
                              borderColor: time
                                ? scheme === 'dark'
                                  ? 'rgba(232, 174, 65, 0.28)'
                                  : '#F0D595'
                                : colors.border,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 999,
                            }}
                          >
                            <Icon
                              name="star"
                              size={11}
                              color={time ? '#D69524' : colors.textSubtle}
                            />
                            <Text
                              variant="caption"
                              weight="bold"
                              color={time ? (scheme === 'dark' ? '#FFD880' : '#9C6812') : colors.textMuted}
                              style={{ fontVariant: ['tabular-nums'] }}
                            >
                              {rewardCoins}
                            </Text>
                          </Row>
                        </Row>
                      );
                    })}
                    {Object.keys(w.seasons ?? {}).map((e) => (
                      <Row
                        key={e}
                        gap={12}
                        style={{
                          paddingHorizontal: 14,
                          paddingVertical: 13,
                          alignItems: 'center',
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: colors.border,
                        }}
                      >
                        <View
                          style={{
                            width: 44,
                            height: 44,
                            borderRadius: 14,
                            backgroundColor: scheme === 'dark' ? 'rgba(92, 170, 118, 0.18)' : '#E8F4EB',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="leaf-outline" size={20} color="#3B7F50" />
                        </View>
                        <Stack gap={2} style={{ flex: 1 }}>
                          <Text variant="small" weight="bold" style={{ fontSize: 15 }}>
                            {e}
                          </Text>
                          <Text variant="caption" muted>
                            Seasonal keepsake
                          </Text>
                        </Stack>
                      </Row>
                    ))}
                  </View>
                </Stack>
              );
            })()}
          {section === 'History' &&
            (() => {
              const kindStyle = (kind: string) => {
                if (['water', 'plant', 'harvest', 'pot', 'move', 'position', 'feature'].includes(kind)) {
                  return {
                    icon: 'leaf-outline' as const,
                    bg: scheme === 'dark' ? 'rgba(84, 190, 140, 0.16)' : '#E7F5EE',
                    fg: scheme === 'dark' ? '#8BE0B2' : '#2D7B52',
                  };
                }
                if (['gift', 'openGift', 'displayGift'].includes(kind)) {
                  return {
                    icon: 'mail-outline' as const,
                    bg: scheme === 'dark' ? 'rgba(218, 125, 148, 0.16)' : '#FCEEF2',
                    fg: scheme === 'dark' ? '#F2A8BA' : '#B84B68',
                  };
                }
                if (['feed', 'drink', 'greet', 'pet', 'play', 'brush', 'treat', 'sleep', 'restSpot'].includes(kind)) {
                  return {
                    icon: 'paw-outline' as const,
                    bg: scheme === 'dark' ? 'rgba(240, 155, 110, 0.16)' : '#FFF0E6',
                    fg: scheme === 'dark' ? '#F7B892' : '#B45A2D',
                  };
                }
                return {
                  icon: 'sparkles-outline' as const,
                  bg: scheme === 'dark' ? 'rgba(145, 125, 225, 0.16)' : '#F0ECFF',
                  fg: scheme === 'dark' ? '#C4B3FF' : '#5844A6',
                };
              };
              const formatWhen = (ms: number) => {
                const d = new Date(ms);
                const today = new Date().toDateString() === d.toDateString();
                const time = d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
                return today
                  ? `Today · ${time}`
                  : `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} · ${time}`;
              };
              const settingsItems = [
                {
                  title: 'Motion & accessibility',
                  subtitle: 'Adjust animations and gentle effects',
                  icon: 'accessibility-outline' as const,
                  path: '/settings/accessibility' as const,
                  bg: scheme === 'dark' ? 'rgba(130, 148, 255, 0.16)' : '#EEF0FF',
                  fg: scheme === 'dark' ? '#AAB8FF' : '#4A5CC7',
                },
                {
                  title: 'Home alerts',
                  subtitle: 'Choose what we gently remind you of',
                  icon: 'notifications-outline' as const,
                  path: '/notifications/preferences' as const,
                  bg: scheme === 'dark' ? 'rgba(84, 190, 170, 0.16)' : '#E7F5F2',
                  fg: scheme === 'dark' ? '#88DDD0' : '#2B7F73',
                },
                {
                  title: 'Quiet hours',
                  subtitle: 'Pause notifications while you rest',
                  icon: 'moon-outline' as const,
                  path: '/notifications/quiet' as const,
                  bg: scheme === 'dark' ? 'rgba(180, 145, 235, 0.16)' : '#F2ECFF',
                  fg: scheme === 'dark' ? '#D0B5FF' : '#6A47B0',
                },
              ];
              return (
                <Stack gap={16}>
                  {/* Editorial Hero Banner */}
                  <View
                    style={{
                      borderRadius: 26,
                      overflow: 'hidden',
                      borderWidth: 1,
                      borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(28,39,60,0.08)',
                      backgroundColor: colors.surface,
                      shadowColor: '#1B2235',
                      shadowOffset: { width: 0, height: 8 },
                      shadowOpacity: scheme === 'dark' ? 0.35 : 0.1,
                      shadowRadius: 16,
                      elevation: 4,
                    }}
                  >
                    <Panorama name="memories" rounded={false} />
                    <Svg
                      width="100%"
                      height="100%"
                      viewBox="0 0 360 160"
                      preserveAspectRatio="none"
                      style={StyleSheet.absoluteFill}
                      pointerEvents="none"
                    >
                      <Defs>
                        <SvgLinearGradient id="historyScrim" x1="0" y1="0" x2="0" y2="1">
                          <Stop offset="0" stopColor="#1D1A2B" stopOpacity="0.06" />
                          <Stop offset="0.45" stopColor="#1D1A2B" stopOpacity="0.16" />
                          <Stop offset="1" stopColor="#1D1A2B" stopOpacity="0.78" />
                        </SvgLinearGradient>
                      </Defs>
                      <Rect x="0" y="0" width="360" height="160" fill="url(#historyScrim)" />
                    </Svg>
                    <Stack
                      gap={2}
                      style={{ position: 'absolute', bottom: 14, left: 18, right: 18 }}
                    >
                      <Text
                        variant="display"
                        color="#FFF8EE"
                        style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.3 }}
                      >
                        Shared moments
                      </Text>
                      <Text variant="caption" color="#E8E2F4" weight="medium">
                        A chronicle of your living home together
                      </Text>
                    </Stack>
                  </View>

                  {/* Timeline Section */}
                  <Stack gap={10}>
                    <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                      <Text variant="cardTitle" weight="bold">
                        Recent activity
                      </Text>
                      {w.log.length > 0 && (
                        <View
                          style={{
                            backgroundColor: colors.surfaceMuted,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                          }}
                        >
                          <Text
                            variant="caption"
                            weight="bold"
                            color={colors.textMuted}
                            style={{ fontVariant: ['tabular-nums'] }}
                          >
                            {Math.min(w.log.length, 8)} latest
                          </Text>
                        </View>
                      )}
                    </Row>

                    {!last ? (
                      <View
                        style={{
                          backgroundColor: colors.surface,
                          borderRadius: 22,
                          paddingVertical: 26,
                          paddingHorizontal: 20,
                          alignItems: 'center',
                          gap: 8,
                          borderWidth: StyleSheet.hairlineWidth * 2,
                          borderColor: colors.border,
                        }}
                      >
                        <View
                          style={{
                            width: 48,
                            height: 48,
                            borderRadius: 16,
                            backgroundColor: colors.surfaceMuted,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Icon name="time-outline" size={22} color={colors.textSubtle} />
                        </View>
                        <Text variant="small" weight="bold" center>
                          No moments yet
                        </Text>
                        <Text variant="caption" muted center>
                          Your shared pet care, garden, and letter moments will appear here.
                        </Text>
                      </View>
                    ) : (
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
                        {w.log.slice(0, 8).map((l, i, arr) => {
                          const style = kindStyle(l.kind);
                          const isMe = l.actor === me?.user.id;
                          return (
                            <Row
                              key={`${l.at}-${i}`}
                              gap={12}
                              style={{
                                paddingHorizontal: 14,
                                paddingVertical: 12,
                                alignItems: 'center',
                              }}
                            >
                              <View style={{ alignItems: 'center' }}>
                                {i > 0 && (
                                  <View
                                    style={{
                                      position: 'absolute',
                                      top: -16,
                                      width: 1.5,
                                      height: 16,
                                      backgroundColor: colors.border,
                                    }}
                                  />
                                )}
                                {i < arr.length - 1 && (
                                  <View
                                    style={{
                                      position: 'absolute',
                                      bottom: -16,
                                      width: 1.5,
                                      height: 16,
                                      backgroundColor: colors.border,
                                    }}
                                  />
                                )}
                                <View
                                  style={{
                                    width: 36,
                                    height: 36,
                                    borderRadius: 12,
                                    backgroundColor: style.bg,
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                  }}
                                >
                                  <Icon name={style.icon} size={17} color={style.fg} />
                                </View>
                              </View>
                              <Stack gap={2} style={{ flex: 1 }}>
                                <Text variant="small" weight="semibold" style={{ fontSize: 14.5 }}>
                                  {isMe ? 'You' : 'Partner'} {moments[l.kind] ?? l.kind}
                                </Text>
                                <Text variant="caption" muted>
                                  {formatWhen(l.at)}
                                </Text>
                              </Stack>
                            </Row>
                          );
                        })}
                      </View>
                    )}
                  </Stack>

                  {/* Settings Card */}
                  <Stack gap={10}>
                    <Text variant="cardTitle" weight="bold" style={{ paddingHorizontal: 2 }}>
                      Living world settings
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
                      {settingsItems.map((item, idx) => (
                        <Pressable
                          key={item.path}
                          accessibilityRole="button"
                          onPress={() => {
                            tap();
                            show(undefined);
                            router.push(item.path);
                          }}
                          style={({ pressed }) => ({
                            backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                          })}
                        >
                          <Row
                            gap={12}
                            style={{
                              paddingHorizontal: 14,
                              paddingVertical: 13,
                              alignItems: 'center',
                              borderTopWidth: idx === 0 ? 0 : StyleSheet.hairlineWidth,
                              borderTopColor: colors.border,
                            }}
                          >
                            <View
                              style={{
                                width: 40,
                                height: 40,
                                borderRadius: 13,
                                backgroundColor: item.bg,
                                alignItems: 'center',
                                justifyContent: 'center',
                              }}
                            >
                              <Icon name={item.icon} size={19} color={item.fg} />
                            </View>
                            <Stack gap={1} style={{ flex: 1 }}>
                              <Text variant="small" weight="bold" style={{ fontSize: 15 }}>
                                {item.title}
                              </Text>
                              <Text variant="caption" muted numberOfLines={1}>
                                {item.subtitle}
                              </Text>
                            </Stack>
                            <Icon name="chevron-forward" size={16} color={colors.textSubtle} />
                          </Row>
                        </Pressable>
                      ))}
                    </View>
                  </Stack>

                  {/* Ledger Card */}
                  {!!rewards.data?.transactions.length && (
                    <Stack gap={10}>
                      <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
                        <Text variant="cardTitle" weight="bold">
                          Your ledger
                        </Text>
                        <View
                          style={{
                            backgroundColor: colors.surfaceMuted,
                            paddingHorizontal: 10,
                            paddingVertical: 4,
                            borderRadius: 999,
                          }}
                        >
                          <Text
                            variant="caption"
                            weight="bold"
                            color={colors.textMuted}
                            style={{ fontVariant: ['tabular-nums'] }}
                          >
                            {rewards.data.transactions.length} entries
                          </Text>
                        </View>
                      </Row>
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
                        {rewards.data.transactions.map((t, idx) => {
                          const positive = t.amount > 0;
                          const label = t.reason.replaceAll('_', ' ');
                          const pretty = label.charAt(0).toUpperCase() + label.slice(1);
                          return (
                            <Row
                              key={t.id}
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
                                  width: 34,
                                  height: 34,
                                  borderRadius: 11,
                                  backgroundColor: positive
                                    ? scheme === 'dark'
                                      ? 'rgba(56, 176, 115, 0.16)'
                                      : '#E7F6EE'
                                    : scheme === 'dark'
                                      ? 'rgba(220, 95, 95, 0.16)'
                                      : '#FDECEC',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                }}
                              >
                                <Icon
                                  name={positive ? 'arrow-down-outline' : 'arrow-up-outline'}
                                  size={16}
                                  color={positive ? colors.success : colors.danger}
                                />
                              </View>
                              <Stack gap={1} style={{ flex: 1 }}>
                                <Text variant="small" weight="semibold" numberOfLines={1}>
                                  {pretty}
                                </Text>
                                <Text variant="caption" muted style={{ textTransform: 'capitalize' }}>
                                  {t.currency}
                                </Text>
                              </Stack>
                              <Text
                                variant="small"
                                weight="bold"
                                color={positive ? colors.success : colors.danger}
                                style={{ fontVariant: ['tabular-nums'] }}
                              >
                                {positive ? '+' : ''}
                                {t.amount}
                              </Text>
                            </Row>
                          );
                        })}
                      </View>
                    </Stack>
                  )}
                </Stack>
              );
            })()}
        </>
      )}
    </Stack>
  );
  return inline ? (
    body
  ) : (
    <>
      <Row gap={10} style={{ marginHorizontal: -6 }}>
        {tabs.map((tab) => {
          const title = tab === 'Pets' ? (p?.name ?? tab) : tab;
          const level = levelFor(rewards.data?.xp ?? 0);
          const tint = { Pets: '#FFE9DA', Garden: '#E1F0DE', Journal: '#EBE6FF' };
          return (
            <Pressable
              key={tab}
              accessibilityRole="button"
              accessibilityLabel={tab === 'Journal' ? 'Level ' + level + ' · Journal' : title}
              onPress={() => {
                tap();
                visit(tab);
              }}
              style={({ pressed }) => ({
                flex: 1,
                borderRadius: 20,
                overflow: 'hidden',
                minHeight: 118,
                backgroundColor: scheme === 'dark' ? colors.surfaceMuted : tint[tab],
                opacity: pressed ? 0.72 : 1,
                padding: 12,
              })}
            >
              <Row gap={2} style={{ justifyContent: 'space-between' }}>
                <Text variant="small" weight="bold" numberOfLines={1} style={{ flexShrink: 1 }}>
                  {title}
                </Text>
                <Icon name="chevron-forward" size={14} color={colors.textMuted} />
              </Row>
              {tab === 'Pets' && (
                <Text numberOfLines={1} variant="caption" muted>
                  {p ? p.nature : 'Adopt'}
                </Text>
              )}
              {tab === 'Garden' && (
                <Text numberOfLines={1} variant="caption" muted>
                  {w.plants.length ? w.plants.length + ' planted' : 'Plant a seed'}
                </Text>
              )}
              {tab === 'Journal' && (
                <Text variant="caption" muted>
                  {w.gifts?.some((g) => g.recipient === me?.user.id && !g.opened) ? 'New card' : 'Level ' + level}
                </Text>
              )}
              <View pointerEvents="none" style={{ position: 'absolute', bottom: -5, end: 3 }}>
                {tab === 'Pets' ? (
                  <Portrait frame={8} size={72} silk={p?.silk} ribbon={p?.ribbon} species={p?.species} />
                ) : tab === 'Garden' ? (
                  <Portrait
                    flower={focused?.flower ?? 'Rose'}
                    frame={focused ? growth(focused, now) : 3}
                    size={72}
                  />
                ) : (
                  <JournalArt />
                )}
              </View>
            </Pressable>
          );
        })}
      </Row>
      {last && last.actor !== me?.user.id && (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            read(last.kind === 'gift' ? 'Letters' : 'History');
            show('Journal');
          }}
          style={{ paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surface, borderRadius: 16 }}
        >
          <Row gap={10}>
            <Icon name="heart-outline" size={20} color={colors.primaryText} />
            <Text variant="small" style={{ flex: 1 }}>
              Your partner {moments[last.kind] ?? 'visited the home'}
            </Text>
            <Icon name="chevron-forward" size={15} color={colors.textMuted} />
          </Row>
        </Pressable>
      )}
      {/* One sheet for all tabs: keying it by page remounted the native Modal on every tab switch, and iOS dropped the new one. */}
      {page && (
        <Sheet title={page} visible onClose={() => show(undefined)}>
          {body}
        </Sheet>
      )}
    </>
  );
}
export function PetPage() {
  const model = useWorld(useMe().data?.couple?.id ?? '');
  return <WorldBook model={model} inline />;
}

export function AlbumPage() {
  return <JournalPage initial="Album" />;
}
export function JournalPage({ initial = 'Today' }: { initial?: Section } = {}) {
  const me = useMe().data;
  const model = useWorld(me?.couple?.id ?? '', 'Journal');
  const unread = model.query.data?.gifts?.some((g) => !g.opened && g.recipient === me?.user.id);
  if (!model.query.data && !model.query.isError) return <Loading layout="cards" />;
  return <WorldBook model={model} initial={unread ? 'Letters' : initial} inline />;
}

function JournalArt() {
  return (
    <Svg width={58} height={56} viewBox="0 0 58 56">
      <G rotation={14} origin="29,28">
        <Rect x="10" y="5" width="38" height="49" rx="5" fill="#564473" />
        <Rect x="12" y="8" width="35" height="44" rx="4" fill="#FFF3D7" />
        <Rect x="10" y="2" width="38" height="46" rx="5" fill="#9781CA" />
        <Rect x="17" y="2" width="2" height="46" fill="#7660AC" />
        <Path fill="#FFDD91" d="M36 38h6v17l-3-3-3 3z" />
        <Path fill="#FFE8BB" d="M33 29l-6-6c-4-5 3-9 6-4 3-5 10-1 6 4z" />
      </G>
    </Svg>
  );
}
