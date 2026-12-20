import {
  asset,
  bounds,
  cells,
  hit,
  inverse,
  ordered,
  depth,
  project,
  type Layout,
  type Placement,
  type Piece,
} from '@noor-together/types';
import { radius } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Icon, useTheme } from '@noor-together/ui';
import { Fragment, useEffect, useRef, useState, memo } from 'react';
import { View, Image, Animated, AppState, Pressable, Text, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Circle, Defs, RadialGradient, Stop, Polygon, Ellipse, Line } from 'react-native-svg';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

// Metro needs literal asset references.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const atlas = require('../../assets/hearth-v1.png');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const shell = require('../../assets/salon-v1.png');
const fill = StyleSheet.absoluteFill;
const floor = '627,605 1227,905 627,1205 27,905';
const points = (x: number, y: number, w = 1, d = 1) =>
  [
    [x, y],
    [x + w, y],
    [x + w, y + d],
    [x, y + d],
  ]
    .map(([i, j]) => {
      const p = project(i!, j!);
      return p.x + ',' + p.y;
    })
    .join(' ');
export const Sprite = memo(function Sprite({
  a,
  width,
  height,
  flip = false,
}: {
  a: Piece;
  width: number;
  height: number;
  flip?: boolean;
}) {
  const [x, y, w, h] = a.crop;
  return (
    <View style={{ width, height, overflow: 'hidden', transform: [{ scaleX: flip ? -1 : 1 }] }}>
      <Image
        fadeDuration={0}
        source={atlas}
        resizeMode="stretch"
        style={{
          position: 'absolute',
          left: (-width * x) / w,
          top: (-height * y) / h,
          width: (1254 * width) / w,
          height: (1254 * height) / h,
        }}
      />
    </View>
  );
});
function Atmosphere({ rain, density }: { rain: boolean; density: number }) {
  const v = useRef(new Animated.Value(0)).current;
  const [active, setActive] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setActive(AppState.currentState === 'active');
      const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
      return () => {
        sub.remove();
        setActive(false);
      };
    }, []),
  );
  useEffect(() => {
    if (!active) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: rain ? 1200 : 5500, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: rain ? 0 : 5500, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [active, rain, v]);
  return (
    <Animated.View
      style={[
        fill,
        {
          zIndex: 1101,
          opacity: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: rain ? [0, 0.9, 0] : [0.2, 0.85, 0.2] }),
          transform: [
            { translateY: v.interpolate({ inputRange: [0, 1], outputRange: rain ? [-14, 14] : [5, -6] }) },
          ],
        },
      ]}
    >
      <Svg viewBox="0 0 1254 1254">
        {Array.from({ length: density }, (_, i) => {
          const x = rain ? 847 + ((i * 43) % 194) : 380 + ((i * 89) % 660),
            y = rain ? 350 + ((i * 71) % 195) + (x - 847) * 0.39 : 440 + ((i * 53) % 460);
          return (
            <Line
              key={i}
              x1={x}
              y1={y}
              x2={x - (rain ? 5 : 0)}
              y2={y + (rain ? 30 : 1)}
              strokeLinecap="round"
              stroke="#fffbdc"
              strokeWidth={rain ? 3 : 7}
            />
          );
        })}
      </Svg>
    </Animated.View>
  );
}
export function Artwork({
  layout,
  size,
  selected,
  grid = false,
  problem,
  effects = false,
  debug = false,
  children,
  density = 32,
}: {
  layout: Layout;
  size: number;
  selected?: string;
  grid?: boolean;
  problem?: string;
  effects?: boolean;
  density?: number;
  debug?: boolean;
  children?: React.ReactNode;
  pickResident?: (x: number, y: number, gesture: 'tap' | 'hold' | 'stroke') => boolean;
}) {
  const scale = size / 1254;
  const [hour, setHour] = useState(new Date().getUTCHours());
  useEffect(() => {
    if (layout.time !== 'auto') return;
    const id = setInterval(() => setHour(new Date().getUTCHours()), 60000);
    return () => clearInterval(id);
  }, [layout.time]);
  const time =
    layout.time === 'auto'
      ? hour < 5
        ? 'night'
        : hour < 11
          ? 'morning'
          : hour < 16
            ? 'afternoon'
            : hour < 18
              ? 'golden'
              : hour < 21
                ? 'evening'
                : 'night'
      : layout.time;
  const tint = {
    morning: '#ffdc931c',
    afternoon: 'transparent',
    golden: '#ff9b3240',
    evening: '#632c6355',
    night: '#07134499',
  }[time];
  const items = ordered(layout.items);
  return (
    <View style={{ width: size, height: size }} pointerEvents="none">
      <Image source={shell} style={{ width: size, height: size }} />
      <Svg style={fill} viewBox="0 0 1254 1254">
        <Polygon
          points="27,354 627,54 627,605 27,905"
          fill={{ cream: 'transparent', sage: '#43684966', rose: '#bb546055' }[layout.wall]}
        />
        <Polygon points={floor} fill={layout.floor === 'oak' ? 'transparent' : '#56251166'} />
      </Svg>
      {items.map((p) => {
        const a = asset(p.key),
          b = bounds(p, items),
          w = b.width * scale,
          h = b.height * scale;
        return (
          <View
            key={p.id}
            style={{
              zIndex: 500 + Math.round(depth(p) * 10),
              position: 'absolute',
              left: b.left * scale,
              top: b.top * scale,
              width: w,
              height: h,
            }}
          >
            {a.mount === 'floor' && (
              <View
                style={{
                  position: 'absolute',
                  width: w * 0.91,
                  height: w * 0.27,
                  left: w * 0.05,
                  top: h * a.anchor - w * 0.12,
                  borderRadius: 500,
                  backgroundColor: '#45180733',
                  boxShadow: '0 2px 6px #4b220947',
                }}
              />
            )}
            <Sprite a={a} width={w} height={h} flip={!!p.rotation} />
          </View>
        );
      })}
      {children}
      <Svg style={[fill, { zIndex: 1100 }]} viewBox="0 0 1254 1254">
        <Defs>
          <RadialGradient id="windowLight">
            <Stop offset="0" stopColor={time === 'night' ? '#93bbff' : '#fff1b9'} stopOpacity={0.43} />
            <Stop offset="1" stopColor={time === 'night' ? '#5676c1' : '#ffb455'} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="glow">
            <Stop offset="0" stopColor="#fffbd5" />
            <Stop offset="1" stopColor="#ffb02c" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        {layout.weather === 'clear' ? null : (
          <Polygon points="27,354 627,54 1227,354 1227,905 627,1205 27,905" fill="#19345140" />
        )}
        <Polygon points="27,354 627,54 1227,354 1227,905 627,1205 27,905" fill={tint} />
        <Ellipse cx={938} cy={507} rx={208} ry={240} fill="url(#windowLight)" />
        <Ellipse
          cx={678}
          cy={844}
          rx={355}
          ry={156}
          fill="url(#windowLight)"
          opacity={layout.weather === 'clear' ? 0.86 : 0.32}
        />
        {items.map((p) => {
          const b = bounds(p, items);
          return asset(p.key).action === 'light' && p.on ? (
            <Ellipse
              key={p.id}
              cx={b.left + b.width * (p.rotation ? 0.32 : 0.68)}
              cy={b.top + 90}
              rx={175}
              ry={169}
              fill="url(#glow)"
            />
          ) : null;
        })}
        {(grid || debug) && (
          <>
            {/* Soft outer ambient boundary */}
            <Polygon
              points={points(0, 0, 10, 10)}
              fill="#FFF8EC"
              fillOpacity={0.05}
              stroke="#FFF8EC"
              strokeOpacity={0.22}
              strokeWidth={10}
              strokeLinejoin="round"
            />
            {/* Clean single-pass isometric mesh lines */}
            {Array.from({ length: 9 }, (_, idx) => {
              const i = idx + 1;
              const p1 = project(i, 0),
                p2 = project(i, 10);
              const q1 = project(0, i),
                q2 = project(10, i);
              const major = i === 5;
              return (
                <Fragment key={'mesh' + i}>
                  <Line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#FFF9EE"
                    strokeOpacity={major ? 0.5 : 0.3}
                    strokeWidth={major ? 2.4 : 1.6}
                  />
                  <Line
                    x1={q1.x}
                    y1={q1.y}
                    x2={q2.x}
                    y2={q2.y}
                    stroke="#FFF9EE"
                    strokeOpacity={major ? 0.5 : 0.3}
                    strokeWidth={major ? 2.4 : 1.6}
                  />
                </Fragment>
              );
            })}
            {/* Delicate vertex dots at interior intersections */}
            {Array.from({ length: 9 }, (_, xi) =>
              Array.from({ length: 9 }, (_, yi) => {
                const pt = project(xi + 1, yi + 1);
                return (
                  <Circle
                    key={`d-${xi}-${yi}`}
                    cx={pt.x}
                    cy={pt.y}
                    r={xi === 4 && yi === 4 ? 4.5 : 2.8}
                    fill="#FFFDF7"
                    fillOpacity={xi === 4 && yi === 4 ? 0.65 : 0.36}
                  />
                );
              }),
            )}
            {/* Crisp outer perimeter frame */}
            <Polygon
              points={points(0, 0, 10, 10)}
              fill="none"
              stroke="#FFF9EE"
              strokeOpacity={0.78}
              strokeWidth={3.2}
              strokeLinejoin="round"
            />
          </>
        )}
        {/* Isometric glowing footprint for selected item */}
        {items
          .filter((p) => debug || p.id === selected)
          .flatMap((p) => {
            const occupied = cells(p);
            const strokeMain = problem ? '#DC3F54' : '#1E8A65';
            const fillMain = problem ? '#D9384D' : '#17825E';
            return occupied.map((c) => {
              const corners = [
                project(c.x, c.y),
                project(c.x + 1, c.y),
                project(c.x + 1, c.y + 1),
                project(c.x, c.y + 1),
              ];
              return (
                <Fragment key={p.id + c.x + ',' + c.y}>
                  {/* Outer halo */}
                  <Polygon
                    points={points(c.x - 0.08, c.y - 0.08, 1.16, 1.16)}
                    fill={fillMain}
                    fillOpacity={0.18}
                    stroke={strokeMain}
                    strokeOpacity={0.55}
                    strokeWidth={6}
                    strokeLinejoin="round"
                  />
                  {/* Crisp cell fill */}
                  <Polygon
                    points={points(c.x, c.y)}
                    fill={fillMain}
                    fillOpacity={0.42}
                    stroke="#FFFFFF"
                    strokeOpacity={0.95}
                    strokeWidth={3.2}
                    strokeLinejoin="round"
                  />
                  {/* Architectural corner anchor nodes */}
                  {corners.map((pt, ci) => (
                    <Circle
                      key={ci}
                      cx={pt.x}
                      cy={pt.y}
                      r={6.2}
                      fill="#FFFFFF"
                      stroke={strokeMain}
                      strokeWidth={3}
                    />
                  ))}
                </Fragment>
              );
            });
          })}
      </Svg>
      {debug &&
        items.map((p) => {
          const b = bounds(p, items);
          return (
            <View
              key={p.id}
              style={{
                position: 'absolute',
                left: b.left * scale,
                top: b.top * scale,
                width: b.width * scale,
                height: b.height * scale,
                zIndex: 1200,
                borderRadius: 6,
                borderWidth: 1,
                borderColor: problem ? '#9c1230' : '#154837',
              }}
            >
              <Text style={{ backgroundColor: 'white', fontSize: 10 }}>
                {p.key} {p.x},{p.y}
              </Text>
            </View>
          );
        })}
      {effects && <Atmosphere density={density} rain={layout.weather === 'rain'} />}
    </View>
  );
}

function FrameMeter() {
  const [fps, set] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let frames = 0,
        start = performance.now(),
        handle = 0;
      function frame(now: number) {
        frames++;
        if (now - start > 1000) {
          set(Math.round((frames * 1000) / (now - start)));
          frames = 0;
          start = now;
        }
        handle = requestAnimationFrame(frame);
      }
      handle = requestAnimationFrame(frame);
      return () => cancelAnimationFrame(handle);
    }, []),
  );
  return (
    <Text style={{ position: 'absolute', left: 6, top: 6, color: '#fff', backgroundColor: '#26362c', padding: 6 }}>
      JS {fps} fps
    </Text>
  );
}

type Props = Parameters<typeof Artwork>[0] & {
  photoTarget?: React.RefObject<React.ComponentRef<typeof View> | null>;
  select: (p?: Placement, inspect?: boolean) => void;
  move: (p: Placement, finish: boolean) => void;
  cancel: () => void;
  window: () => void;
};
export function Camera(props: Props) {
  const { size, layout, grid } = props;
  const { reduceMotion, colors } = useTheme();
  const camera = useRef({ z: 1, x: 0, y: 0 }),
    origin = useRef(camera.current);
  const [anim] = useState(() => ({
    z: new Animated.Value(1),
    x: new Animated.Value(0),
    y: new Animated.Value(0),
  }));
  function focus(z: number, x = 0, y = 0, smooth = true) {
    z = Math.min(3, Math.max(1, z));
    const max = ((z - 1) * size) / 2,
      clip = (n: number) => Math.max(-max, Math.min(max, n));
    const next = { z, x: clip(x), y: clip(y) };
    camera.current = next;
    for (const k of ['z', 'x', 'y'] as const)
      if (smooth && !reduceMotion)
        Animated.timing(anim[k], { toValue: next[k], duration: 210, useNativeDriver: true }).start();
      else anim[k].setValue(next[k]);
  }
  function world(x: number, y: number) {
    const c = camera.current;
    return {
      x: 627 + ((x - size / 2 - c.x) * 1254) / size / c.z,
      y: 627 + ((y - size / 2 - c.y) * 1254) / size / c.z,
    };
  }
  const pick = (x: number, y: number, inspect = false) => {
    if (!size) return;
    const p = world(x, y),
      item = hit(layout.items, p.x, p.y);
    if (!grid && props.pickResident?.(p.x, p.y, inspect ? 'hold' : 'tap')) return;
    if (!grid && !item && p.x > 740 && p.x < 1100 && p.y < 680) props.window();
    else props.select(item, inspect);
  };
  const drag = useRef<Placement | undefined>(undefined);
  const stroking = useRef(false);
  const pan = Gesture.Pan()
    .runOnJS(true)
    .maxPointers(1)
    .minDistance(5)
    .onStart((e) => {
      origin.current = camera.current;
      const pt = world(e.x - e.translationX, e.y - e.translationY);
      stroking.current = !grid && !!props.pickResident?.(pt.x, pt.y, 'stroke');
      drag.current = grid ? hit(layout.items, pt.x, pt.y) : undefined;
    })
    .onUpdate((e) => {
      const p = drag.current,
        c = origin.current;
      if (stroking.current) return;
      if (!p) return focus(c.z, c.x + e.translationX, c.y + e.translationY, false);
      const ratio = 1254 / size / c.z,
        delta = inverse(627 + ratio * e.translationX, 605 + ratio * e.translationY);
      props.move({ ...p, x: p.x + Math.round(delta.x), y: p.y + Math.round(delta.y) }, false);
    })
    .onFinalize((e, ok) => {
      if (drag.current) {
        if (ok) {
          const p = drag.current,
            ratio = 1254 / size / origin.current.z,
            d = inverse(627 + ratio * e.translationX, 605 + ratio * e.translationY);
          props.move({ ...p, x: p.x + Math.round(d.x), y: p.y + Math.round(d.y) }, true);
        } else props.cancel();
      }
      drag.current = undefined;
    });
  const pinch = Gesture.Pinch()
    .runOnJS(true)
    .onStart(() => {
      origin.current = camera.current;
    })
    .onUpdate((e) => focus(origin.current.z * e.scale, origin.current.x, origin.current.y, false));
  const double = Gesture.Tap()
    .numberOfTaps(2)
    .runOnJS(true)
    .onEnd((e, ok) => {
      if (!ok) return;
      if (camera.current.z > 1) focus(1);
      else focus(2, size - 2 * e.x, size - 2 * e.y);
    });
  const long = Gesture.LongPress()
    .runOnJS(true)
    .onStart((e) => pick(e.x, e.y, true));
  const tap = Gesture.Tap()
    .runOnJS(true)
    .onEnd((e, ok) => {
      if (ok) pick(e.x, e.y);
    });
  return (
    <GestureDetector gesture={Gesture.Race(pinch, pan, long, Gesture.Exclusive(double, tap))}>
      <View style={{ width: size, height: size, overflow: 'hidden', borderRadius: radius.xl }}>
        <View
          ref={props.photoTarget}
          collapsable={false}
          style={{
            width: size,
            height: size,
            overflow: 'hidden',
            backgroundColor: props.photoTarget ? colors.stage : 'transparent',
          }}
        >
          <Animated.View
            style={{ transform: [{ translateX: anim.x }, { translateY: anim.y }, { scale: anim.z }] }}
          >
            <Artwork {...props} />
          </Animated.View>
        </View>
        {__DEV__ && props.debug && <FrameMeter />}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('decor.fit')}
          onPress={() => focus(1)}
          hitSlop={4}
          style={({ pressed }) => ({
            position: 'absolute',
            end: 10,
            bottom: 10,
            width: 40,
            height: 40,
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 20,
            backgroundColor: colors.surface,
            opacity: pressed ? 0.75 : 0.94,
          })}
        >
          <Icon name="scan-outline" size={20} color={colors.text} />
        </Pressable>
      </View>
    </GestureDetector>
  );
}
