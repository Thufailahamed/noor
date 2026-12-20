import {
  careClip,
  type Silk,
  care,
  companions,
  flowers,
  growth,
  levelFor,
  economy,
  type Plant,
  type Species,
  type Pet,
  type Flower,
  type World,
} from '@noor-together/types';
import Svg, {
  Circle as SvgCircle,
  Defs,
  LinearGradient as SvgLinearGradient,
  Path as SvgPath,
  RadialGradient as SvgRadialGradient,
  Rect as SvgRect,
  Stop,
} from 'react-native-svg';
import { Icon, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { useState, useRef, useEffect, type ComponentProps } from 'react';
import { Animated as Motion, ImageBackground, Pressable, View, StyleSheet } from 'react-native';
import Animated, { FadeInDown, FadeOut, ZoomIn } from 'react-native-reanimated';
import { Portrait } from './Residents';

type Glyph = ComponentProps<typeof Icon>['name'];
export function Switcher<T extends string>({
  options,
  value,
  onChange,
  variant = 'pill',
}: {
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  variant?: 'pill' | 'underline';
}) {
  const { colors, scheme, tap } = useTheme();
  if (variant === 'underline') {
    return (
      <View
        style={{
          flexDirection: 'row',
          borderBottomWidth: StyleSheet.hairlineWidth * 2,
          borderBottomColor: colors.border,
          marginTop: -4,
        }}
      >
        {options.map((option) => {
          const active = value === option;
          return (
            <Pressable
              key={option}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tap();
                onChange(option);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 42,
                alignItems: 'center',
                justifyContent: 'center',
                paddingBottom: 2,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text
                center
                variant="small"
                weight={active ? 'bold' : 'semibold'}
                color={active ? colors.primaryText : colors.textMuted}
              >
                {option}
              </Text>
              <View
                style={{
                  position: 'absolute',
                  bottom: -StyleSheet.hairlineWidth,
                  left: '16%',
                  right: '16%',
                  height: 2.5,
                  borderRadius: 2,
                  backgroundColor: active ? colors.primaryText : 'transparent',
                }}
              />
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <Row
      gap={3}
      style={{
        backgroundColor: colors.surfaceMuted,
        padding: 4,
        borderRadius: 18,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(28,39,60,0.06)',
      }}
    >
      {options.map((option) => {
        const active = value === option;
        return (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              tap();
              onChange(option);
            }}
            style={({ pressed }) => ({
              minHeight: 40,
              flex: 1,
              justifyContent: 'center',
              borderRadius: 14,
              backgroundColor: active ? colors.surface : 'transparent',
              opacity: pressed && !active ? 0.65 : 1,
              ...(active
                ? {
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.10)' : 'rgba(28,39,60,0.07)',
                    shadowColor: '#1B2235',
                    shadowOffset: { width: 0, height: 2 },
                    shadowOpacity: scheme === 'dark' ? 0.35 : 0.08,
                    shadowRadius: 6,
                    elevation: 2,
                  }
                : null),
            })}
          >
            <Text
              center
              variant="small"
              weight={active ? 'bold' : 'semibold'}
              color={active ? colors.primaryText : colors.textMuted}
            >
              {option}
            </Text>
          </Pressable>
        );
      })}
    </Row>
  );
}
type Action = (typeof care)[number];
const icons: Record<Action, Glyph> = {
  greet: 'happy-outline',
  pet: 'heart-outline',
  feed: 'restaurant-outline',
  drink: 'water-outline',
  play: 'tennisball-outline',
  brush: 'brush-outline',
  treat: 'fish-outline',
  sleep: 'moon-outline',
};
const careTints: Record<Action, { bg: string; darkBg: string; fg: string; darkFg: string }> = {
  greet: { bg: '#EEF0FF', darkBg: 'rgba(130, 148, 255, 0.16)', fg: '#4A5CC7', darkFg: '#B3C0FF' },
  pet: { bg: '#FCEEF2', darkBg: 'rgba(220, 118, 145, 0.16)', fg: '#B84B68', darkFg: '#F4A9BD' },
  feed: { bg: '#FFF1E4', darkBg: 'rgba(235, 160, 100, 0.16)', fg: '#B35D28', darkFg: '#F8BE92' },
  drink: { bg: '#E6F5F3', darkBg: 'rgba(84, 190, 175, 0.16)', fg: '#277D71', darkFg: '#88E0D4' },
  play: { bg: '#F2ECFF', darkBg: 'rgba(165, 130, 235, 0.16)', fg: '#6844B0', darkFg: '#CBB2FF' },
  brush: { bg: '#FFF0EA', darkBg: 'rgba(240, 150, 115, 0.16)', fg: '#B85D3E', darkFg: '#F7BCA2' },
  treat: { bg: '#FFF6E1', darkBg: 'rgba(232, 174, 65, 0.16)', fg: '#9E6814', darkFg: '#FFD985' },
  sleep: { bg: '#EBF0FA', darkBg: 'rgba(125, 150, 210, 0.16)', fg: '#3F568B', darkFg: '#AFC3F2' },
};
export function CareTray({ busy, act }: { busy: boolean; act: (kind: Action) => void }) {
  const { colors, scheme } = useTheme();
  return (
    <View
      style={{
        backgroundColor: colors.surface,
        borderRadius: 24,
        paddingVertical: 14,
        paddingHorizontal: 8,
        borderWidth: StyleSheet.hairlineWidth * 2,
        borderColor: colors.border,
        shadowColor: '#1B2235',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
        shadowRadius: 12,
        elevation: 2,
      }}
    >
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
        {care.map((kind) => {
          const tint = careTints[kind];
          return (
            <Pressable
              key={kind}
              accessibilityRole="button"
              disabled={busy}
              onPress={() => act(kind)}
              style={({ pressed }) => ({
                width: '25%',
                alignItems: 'center',
                gap: 6,
                opacity: pressed || busy ? 0.55 : 1,
              })}
            >
              <View
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 17,
                  backgroundColor: scheme === 'dark' ? tint.darkBg : tint.bg,
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(28,39,60,0.05)',
                  justifyContent: 'center',
                  alignItems: 'center',
                }}
              >
                <Icon name={icons[kind]} color={scheme === 'dark' ? tint.darkFg : tint.fg} size={22} />
              </View>
              <Text weight="semibold" variant="caption" color={colors.text} style={{ fontSize: 12 }}>
                {kind === 'drink' ? 'Water' : kind[0]!.toUpperCase() + kind.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Nook({
  action,
  species,
  frame,
  silk,
  ribbon,
  pet,
  onCare,
}: {
  action?: { kind: string; id: string };
  silk?: Silk;
  species: Species;
  frame: number;
  ribbon?: boolean;
  pet?: Pet;
  onCare: (kind: Action) => void;
}) {
  const { reduceMotion, scheme, tap } = useTheme();
  const [pose, showPose] = useState<number>();
  useEffect(() => {
    showPose(undefined);
    if (!action || reduceMotion) return;
    const frames = careClip(species, action.kind);
    let handle: ReturnType<typeof setTimeout>;
    function next(i: number) {
      const entry = frames[i];
      showPose(entry?.[0]);
      if (entry) handle = setTimeout(() => next(i + 1), entry[1]);
    }
    next(0);
    return () => clearTimeout(handle);
  }, [action?.id, reduceMotion, species]);
  const [tool, pick] = useState<'Stroke' | 'Brush' | 'Feather' | 'Find'>('Stroke');
  const [point, move] = useState<{ x: number; y: number }>();
  const [happy, react] = useState(false);
  const [hidden, hide] = useState(() => Math.floor(Math.random() * 3));
  const [miss, guess] = useState(-1);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  function finish() {
    move(undefined);
    react(true);
    tap();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => react(false), 1150);
    if (tool !== 'Stroke') onCare(tool === 'Brush' ? 'brush' : 'play');
  }
  return (
    <Stack gap={10}>
      <View
        style={{
          borderRadius: 26,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(28,39,60,0.08)',
          shadowColor: '#2A1D3D',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: scheme === 'dark' ? 0.35 : 0.12,
          shadowRadius: 16,
          elevation: 4,
        }}
      >
        <ImageBackground
          source={require('../../assets/nook.png')}
          style={{
            height: 224,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View
            style={{
              position: 'absolute',
              top: 156,
              width: 120,
              height: 16,
              borderRadius: 80,
              backgroundColor: '#5a27083d',
              boxShadow: '0px 1px 10px #54251055',
            }}
          />
          <View pointerEvents="none" style={{ marginBottom: 26 }}>
            <Portrait
              size={150}
              silk={silk}
              species={species}
              frame={point ? 9 : (pose ?? (happy ? 9 : frame))}
              flip={tool === 'Feather' && !!point && point.x < 140}
              ribbon={ribbon}
            />
          </View>
          {pet && tool !== 'Find' && (
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={tool + ' with ' + pet.name}
              onAccessibilityTap={finish}
              style={StyleSheet.absoluteFill}
              onStartShouldSetResponder={() => true}
              onResponderGrant={(e) => move({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY })}
              onResponderMove={(e) => move({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY })}
              onResponderRelease={finish}
              onResponderTerminate={() => move(undefined)}
            >
              {point && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: point.x - 22,
                    top: point.y - 32,
                    backgroundColor: '#fff5de',
                    borderRadius: 22,
                    padding: 9,
                  }}
                >
                  <Icon
                    name={tool === 'Brush' ? 'brush' : tool === 'Feather' ? 'leaf' : 'heart'}
                    size={24}
                    color="#ab4262"
                  />
                </View>
              )}
            </View>
          )}
          {happy && (
            <Animated.View
              pointerEvents="none"
              entering={reduceMotion ? undefined : ZoomIn}
              exiting={reduceMotion ? undefined : FadeOut}
              style={{ position: 'absolute', top: 18, right: '24%' }}
            >
              <Icon name="heart" size={32} color="#ca4560" />
            </Animated.View>
          )}
          {tool === 'Find' && (
            <Row gap={14} style={{ position: 'absolute', bottom: 10 }}>
              {[0, 1, 2].map((i) => (
                <Pressable
                  key={i}
                  accessibilityRole="button"
                  accessibilityLabel={'Look under cushion ' + (i + 1)}
                  disabled={happy}
                  onPress={() => {
                    if (i === hidden) {
                      finish();
                      hide(Math.floor(Math.random() * 3));
                      guess(-1);
                    } else guess(i);
                  }}
                  style={{
                    padding: 12,
                    backgroundColor: 'rgba(255, 246, 229, 0.94)',
                    borderRadius: 18,
                    borderWidth: 1,
                    borderColor: 'rgba(135, 62, 45, 0.16)',
                  }}
                >
                  <Icon name={happy ? 'tennisball' : miss === i ? 'close' : 'help'} color="#873e2d" size={23} />
                </Pressable>
              ))}
            </Row>
          )}
        </ImageBackground>
      </View>
      {pet && (
        <Stack gap={6}>
          <Switcher
            options={
              species === 'honey'
                ? (['Stroke', 'Brush', 'Find'] as const)
                : (['Stroke', 'Brush', 'Feather', 'Find'] as const)
            }
            value={tool}
            onChange={pick}
          />
          <Text muted center variant="caption">
            {tool === 'Find'
              ? happy
                ? 'You found the ball!'
                : 'Find the ball under one of the three covers.'
              : tool === 'Feather'
                ? 'Drag across the window to play.'
                : tool === 'Brush'
                  ? 'Sweep the brush gently over the fur.'
                  : 'Swipe over ' + pet.name + ' for a cuddle.'}
          </Text>
        </Stack>
      )}
    </Stack>
  );
}

function Shower() {
  const drop = useRef(new Motion.Value(0)).current;
  useEffect(() => {
    const animation = Motion.timing(drop, { toValue: 1, duration: 950, useNativeDriver: true });
    animation.start();
    return () => animation.stop();
  }, [drop]);
  return (
    <Motion.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -20,
        flexDirection: 'row',
        gap: 5,
        opacity: drop.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-14, 58] }) }],
      }}
    >
      {[0, 10, 2, 14].map((i) => (
        <View key={i} style={{ marginTop: i }}>
          <Icon name="water" size={11} color="#83d4ff" />
        </View>
      ))}
    </Motion.View>
  );
}
export function Terrace({
  watering,
  plants,
  now,
  selected,
  onSelect,
}: {
  watering?: string;
  plants: Plant[];
  now: number;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const { reduceMotion, scheme } = useTheme();
  const [width, resize] = useState(310);
  const two = plants.length > 4;
  const size = Math.min(two ? 77 : 103, (width - 12) / Math.min(4, Math.max(1, plants.length)));
  return (
    <View
      style={{
        borderRadius: 26,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(28,39,60,0.08)',
        shadowColor: '#1E2E22',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: scheme === 'dark' ? 0.35 : 0.12,
        shadowRadius: 16,
        elevation: 4,
      }}
    >
      <ImageBackground
        onLayout={(e) => resize(e.nativeEvent.layout.width)}
        source={require('../../assets/terrace.png')}
        style={{
          height: two ? 256 : 216,
          justifyContent: 'flex-end',
          paddingBottom: 18,
        }}
      >
        {/* Subtle terrace counter pill */}
        <Row
          gap={5}
          style={{
            position: 'absolute',
            top: 12,
            right: 14,
            backgroundColor: 'rgba(26, 38, 28, 0.56)',
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: 'rgba(255, 255, 255, 0.22)',
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 999,
          }}
        >
          <Icon name="leaf" size={11} color="#C8F0CE" />
          <Text variant="caption" weight="bold" color="#FFFFFF" style={{ fontVariant: ['tabular-nums'] }}>
            {plants.length} / 8 planted
          </Text>
        </Row>

        {[plants.slice(0, 4), plants.slice(4)].map((row, index) =>
          row.length ? (
            <Row key={index} gap={0} style={{ justifyContent: 'center', marginTop: index ? -12 : 0 }}>
              {row.map((p) => (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: selected === p.id }}
                  accessibilityLabel={p.name}
                  onPress={() => onSelect(p.id)}
                  style={{ alignItems: 'center' }}
                >
                  <View
                    style={{
                      position: 'absolute',
                      bottom: 1,
                      width: size * 0.65,
                      height: 11,
                      backgroundColor: '#643a214a',
                      borderRadius: 80,
                      boxShadow: '0 3px 6px #54251044',
                    }}
                  />
                  <Animated.View entering={reduceMotion ? undefined : FadeInDown} key={growth(p, now)}>
                    <Portrait size={size} flower={p.flower} frame={growth(p, now)} jade={p.jade} />
                  </Animated.View>
                  {!reduceMotion && (watering === p.id || (!!p.last && now - p.last < 1200)) && <Shower />}
                  {selected === p.id && (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: -7,
                        width: 26,
                        height: 4,
                        borderRadius: 4,
                        backgroundColor: '#FFFFFF',
                        shadowColor: '#000',
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.35,
                        shadowRadius: 3,
                      }}
                    />
                  )}
                </Pressable>
              ))}
            </Row>
          ) : null,
        )}
      </ImageBackground>
    </View>
  );
}

export function LevelBanner({ xp, coins }: { xp: number; coins: number }) {
  const { scheme } = useTheme();
  const level = levelFor(xp);
  const progress = xp % economy.level;
  const remaining = economy.level - progress;
  const pct = Math.max(4, Math.min(100, (100 * progress) / economy.level));
  return (
    <View
      style={{
        borderRadius: 26,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: 'rgba(255, 231, 181, 0.22)',
        shadowColor: '#2A1D3D',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: scheme === 'dark' ? 0.45 : 0.22,
        shadowRadius: 18,
        elevation: 6,
      }}
    >
      {/* Layered plum-indigo gradient & warm ambient glow */}
      <Svg
        width="100%"
        height="100%"
        viewBox="0 0 360 176"
        preserveAspectRatio="none"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      >
        <Defs>
          <SvgLinearGradient id="levelBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#523D6E" />
            <Stop offset="0.52" stopColor="#3B2B52" />
            <Stop offset="1" stopColor="#281C3B" />
          </SvgLinearGradient>
          <SvgRadialGradient id="levelGlow" cx="0.86" cy="0.18" r="0.62">
            <Stop offset="0" stopColor="#FFD98E" stopOpacity="0.24" />
            <Stop offset="0.45" stopColor="#C8A2FF" stopOpacity="0.10" />
            <Stop offset="1" stopColor="#3B2B52" stopOpacity="0" />
          </SvgRadialGradient>
          <SvgRadialGradient id="levelLeftGlow" cx="0.12" cy="0.85" r="0.55">
            <Stop offset="0" stopColor="#9C7CD8" stopOpacity="0.22" />
            <Stop offset="1" stopColor="#281C3B" stopOpacity="0" />
          </SvgRadialGradient>
        </Defs>
        <SvgRect x="0" y="0" width="360" height="176" fill="url(#levelBg)" />
        <SvgRect x="0" y="0" width="360" height="176" fill="url(#levelGlow)" />
        <SvgRect x="0" y="0" width="360" height="176" fill="url(#levelLeftGlow)" />
        <SvgCircle cx="326" cy="24" r="98" stroke="#FFFFFF" strokeOpacity="0.06" strokeWidth="26" fill="none" />
        <SvgCircle cx="326" cy="24" r="56" stroke="#FFE6B0" strokeOpacity="0.08" strokeWidth="1.2" fill="none" />
        {/* Delicate 4-point sparkles */}
        <SvgPath
          d="M276 34 L278 40 L284 42 L278 44 L276 50 L274 44 L268 42 L274 40 Z"
          fill="#FFE4A8"
          fillOpacity="0.5"
        />
        <SvgPath
          d="M238 22 L239.2 25.5 L242.8 26.8 L239.2 28 L238 31.5 L236.8 28 L233.2 26.8 L236.8 25.5 Z"
          fill="#FFFFFF"
          fillOpacity="0.35"
        />
        <SvgCircle cx="312" cy="72" r="1.6" fill="#FFE4A8" fillOpacity="0.4" />
      </Svg>

      <Stack gap={14} style={{ paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18 }}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Stack gap={1}>
            <Text
              variant="caption"
              color="#D9C8F0"
              weight="bold"
              style={{ letterSpacing: 1.4, fontSize: 10, opacity: 0.9 }}
            >
              SHARED HOME
            </Text>
            <Text
              variant="display"
              color="#FFF6E2"
              style={{ fontSize: 34, lineHeight: 40, letterSpacing: -0.4 }}
            >
              Level {level}
            </Text>
          </Stack>

          <Row
            gap={6}
            style={{
              backgroundColor: 'rgba(255, 240, 200, 0.12)',
              borderWidth: 1,
              borderColor: 'rgba(255, 219, 138, 0.28)',
              paddingHorizontal: 11,
              paddingVertical: 6,
              borderRadius: 999,
            }}
          >
            <Icon name="star" size={14} color="#FFD880" />
            <Text
              color="#FFEBC0"
              variant="small"
              weight="bold"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {coins} coins
            </Text>
          </Row>
        </Row>

        <Stack gap={8}>
          <View
            style={{
              height: 8,
              borderRadius: 999,
              backgroundColor: 'rgba(255, 255, 255, 0.14)',
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                height: 8,
                width: `${pct}%`,
                borderRadius: 999,
                overflow: 'hidden',
                backgroundColor: '#FFD483',
              }}
            >
              <Svg width="100%" height="100%" preserveAspectRatio="none">
                <Defs>
                  <SvgLinearGradient id="xpFill" x1="0" y1="0" x2="1" y2="0">
                    <Stop offset="0" stopColor="#F5B856" />
                    <Stop offset="1" stopColor="#FFE7AE" />
                  </SvgLinearGradient>
                </Defs>
                <SvgRect x="0" y="0" width="100%" height="100%" fill="url(#xpFill)" />
              </Svg>
            </View>
          </View>

          <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Text
              color="#EFE6FA"
              variant="caption"
              weight="semibold"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {remaining} XP to level {level + 1}
            </Text>
            <Text
              color="#CFC0E5"
              variant="caption"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {progress} / {economy.level} XP
            </Text>
          </Row>
        </Stack>

        {level < 4 && (
          <Row
            gap={6}
            style={{
              paddingTop: 10,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: 'rgba(255, 255, 255, 0.12)',
              alignItems: 'center',
            }}
          >
            <Icon name="sparkles" size={13} color="#FFD880" />
            <Text color="#EADDF9" variant="caption" weight="medium">
              Another companion awaits at level {level + 1}
            </Text>
          </Row>
        )}
      </Stack>
    </View>
  );
}

export function Album({ world }: { world: World }) {
  const { colors, scheme, tap } = useTheme();
  const owned = [world.pet, ...(world.resting ?? [])];
  const [selected, select] = useState<Species | Flower>(world.pet?.species ?? 'snow');
  const species = selected in companions ? (selected as Species) : undefined;
  const flower = !species ? (selected as Flower) : undefined;
  const pet = owned.find((p) => p?.species === selected);
  const count = world.plants.filter((p) => p.flower === selected).length;
  const collected = species ? Boolean(pet) : count > 0;
  const companionCount = owned.filter(Boolean).length;
  const flowerCount = new Set(world.plants.map((p) => p.flower)).size;

  const collections = [
    {
      title: 'Companions',
      icon: 'paw-outline' as Glyph,
      count: companionCount,
      total: Object.keys(companions).length,
      items: Object.keys(companions) as Species[],
      isFlower: false,
      accent: scheme === 'dark' ? '#FFD2A6' : '#A65B2B',
      tint: scheme === 'dark' ? 'rgba(235, 165, 110, 0.16)' : '#FFF1E5',
    },
    {
      title: 'Flowers',
      icon: 'leaf-outline' as Glyph,
      count: flowerCount,
      total: Object.keys(flowers).length,
      items: Object.keys(flowers) as Flower[],
      isFlower: true,
      accent: scheme === 'dark' ? '#A8DEB4' : '#327A48',
      tint: scheme === 'dark' ? 'rgba(98, 185, 125, 0.16)' : '#E8F5EB',
    },
  ];

  return (
    <Stack gap={16}>
      {/* Hero Showcase */}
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
        <ImageBackground
          source={species ? require('../../assets/nook.png') : require('../../assets/terrace.png')}
          style={{
            height: 224,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Soft pedestal shadow */}
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              bottom: flower ? 44 : 62,
              width: 112,
              height: 16,
              borderRadius: 80,
              backgroundColor: 'rgba(62, 32, 12, 0.24)',
            }}
          />

          {/* Bottom readability scrim */}
          <Svg
            width="100%"
            height="100%"
            viewBox="0 0 360 224"
            preserveAspectRatio="none"
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          >
            <Defs>
              <SvgLinearGradient id="albumScrim" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#1B1328" stopOpacity="0.04" />
                <Stop offset="0.58" stopColor="#1B1328" stopOpacity="0" />
                <Stop offset="1" stopColor="#1B1328" stopOpacity="0.68" />
              </SvgLinearGradient>
            </Defs>
            <SvgRect x="0" y="0" width="360" height="224" fill="url(#albumScrim)" />
          </Svg>

          {/* Status badge */}
          <Row
            gap={5}
            style={{
              position: 'absolute',
              top: 14,
              right: 14,
              backgroundColor: collected ? 'rgba(30, 88, 56, 0.82)' : 'rgba(28, 20, 40, 0.56)',
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: collected ? 'rgba(170, 240, 198, 0.45)' : 'rgba(255, 255, 255, 0.22)',
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderRadius: 999,
            }}
          >
            <Icon
              name={collected ? 'checkmark-circle' : 'sparkles-outline'}
              size={12}
              color={collected ? '#BDF4CE' : '#FFE8B6'}
            />
            <Text variant="caption" weight="bold" color="#FFFFFF">
              {species
                ? pet
                  ? 'With you'
                  : 'Unadopted'
                : count
                  ? `${count} planted`
                  : 'Not yet planted'}
            </Text>
          </Row>

          <View pointerEvents="none" style={{ marginTop: flower ? 24 : -24 }}>
            <Portrait
              species={species}
              flower={flower}
              size={140}
              frame={species ? 8 : 3}
              silk={pet?.silk}
              ribbon={pet?.ribbon}
            />
          </View>

          {/* Editorial overlay caption */}
          <Stack
            gap={1}
            style={{
              position: 'absolute',
              bottom: 14,
              left: 18,
              right: 18,
            }}
          >
            <Text
              variant="display"
              color="#FFF9EF"
              style={{ fontSize: 28, lineHeight: 32, letterSpacing: -0.3 }}
            >
              {species ? companions[species].species : selected}
            </Text>
            <Text variant="caption" color="#EFE7FA" weight="medium">
              {species
                ? pet
                  ? `${pet.name} · ${pet.nature} companion`
                  : `Loves ${companions[species].food} · Available through adoption`
                : count
                  ? `Blooms in ${flowers[selected as Flower].days} days · ${count} in your garden`
                  : `Blooms in ${flowers[selected as Flower].days} days · Plant a seed in Garden`}
            </Text>
          </Stack>
        </ImageBackground>
      </View>

      {/* Collection Shelves */}
      {collections.map((group) => {
        const pct = group.total > 0 ? Math.min(100, (100 * group.count) / group.total) : 0;
        return (
          <Stack key={group.title} gap={10}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 2 }}>
              <Row gap={7} style={{ alignItems: 'center' }}>
                <View
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: 8,
                    backgroundColor: group.tint,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon name={group.icon} size={13} color={group.accent} />
                </View>
                <Text variant="cardTitle" weight="bold">
                  {group.title}
                </Text>
              </Row>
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
                  {group.count} / {group.total}
                </Text>
              </View>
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
                  width: `${pct}%`,
                  borderRadius: 999,
                  backgroundColor: group.accent,
                }}
              />
            </View>

            <View
              style={{
                backgroundColor: colors.surface,
                borderRadius: 22,
                padding: 10,
                borderWidth: StyleSheet.hairlineWidth * 2,
                borderColor: colors.border,
                shadowColor: '#1B2235',
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: scheme === 'dark' ? 0.25 : 0.05,
                shadowRadius: 12,
                elevation: 2,
              }}
            >
              <Row gap={8}>
                {group.items.map((id) => {
                  const active = id === selected;
                  const unlocked = group.isFlower
                    ? world.plants.some((p) => p.flower === id)
                    : owned.some((p) => p?.species === id);
                  const shortLabel = group.isFlower ? id : companions[id as Species].species.split(' ').pop() ?? id;
                  return (
                    <Pressable
                      key={id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      accessibilityLabel={id in companions ? companions[id as Species].species : id}
                      onPress={() => {
                        tap();
                        select(id);
                      }}
                      style={({ pressed }) => ({
                        flex: 1,
                        alignItems: 'center',
                        gap: 5,
                        paddingVertical: 8,
                        paddingHorizontal: 4,
                        borderRadius: 16,
                        borderWidth: 1.5,
                        borderColor: active ? colors.primaryText : unlocked ? colors.border : 'transparent',
                        backgroundColor: active
                          ? colors.primarySoft
                          : scheme === 'dark'
                            ? 'rgba(255,255,255,0.03)'
                            : colors.surfaceMuted,
                        opacity: pressed ? 0.72 : unlocked || active ? 1 : 0.56,
                      })}
                    >
                      <View>
                        <Portrait
                          size={54}
                          species={group.isFlower ? undefined : (id as Species)}
                          flower={group.isFlower ? (id as Flower) : undefined}
                          frame={group.isFlower ? 3 : 8}
                        />
                        {unlocked && (
                          <View
                            style={{
                              position: 'absolute',
                              right: -2,
                              top: -2,
                              width: 15,
                              height: 15,
                              borderRadius: 999,
                              backgroundColor: colors.success,
                              borderWidth: 1.5,
                              borderColor: colors.surface,
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <Icon name="checkmark" size={8} color="#FFFFFF" />
                          </View>
                        )}
                      </View>
                      <Text
                        variant="caption"
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.primaryText : unlocked ? colors.text : colors.textMuted}
                        numberOfLines={1}
                        style={{ fontSize: 11 }}
                      >
                        {shortLabel}
                      </Text>
                    </Pressable>
                  );
                })}
              </Row>
            </View>
          </Stack>
        );
      })}
    </Stack>
  );
}
