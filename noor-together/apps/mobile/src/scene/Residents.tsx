import crops from './crops.json';
import {
  careClip,
  companions,
  Occupancy,
  silks,
  type Silk,
  type Species,
  growth,
  flowers,
  type Flower,
  openTiles,
  arrangePlants,
  point,
  project,
  outing,
  gait,
  path,
  type Placement,
  type World,
} from '@noor-together/types';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { Animated, AppState, Easing, Image, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const atlas = require('../../assets/bloom-v1.png');
const sheets = {
  snow: atlas,
  maple: require('../../assets/maple-v1.png'),
  mist: require('../../assets/mist-v1.png'),
  honey: require('../../assets/honey-v1.png'),
};
export function Portrait({
  frame,
  size,
  silk = 'Rose',
  ribbon,
  jade,
  flip,
  flower,
  species = 'snow',
}: {
  species?: Species;
  flower?: Flower;
  frame: number;
  size: number;
  silk?: Silk;
  ribbon?: boolean;
  jade?: boolean;
  flip?: boolean;
}) {
  const special = species === 'snow' && !flower && frame >= 12 && frame < 28;
  const [x, y, width, height] = (
    special
      ? crops.expressions[frame - 12]
      : flower
        ? crops.garden[flowers[flower].row * 4 + frame]
        : crops[species][frame]
  )! as [number, number, number, number];
  const unit = size / 320;
  return (
    <View style={{ width: size, height: size, transform: [{ scaleX: flip ? -1 : 1 }] }}>
      <View
        style={{
          position: 'absolute',
          bottom: size * 0.035,
          left: (size - width * unit) / 2,
          width: width * unit,
          height: height * unit,
          overflow: 'hidden',
        }}
      >
        {(flower
          ? [require('../../assets/garden-v1.png')]
          : species === 'snow'
            ? [atlas, require('../../assets/snow-care-v1.png')]
            : [sheets[species]]
        ).map((source, index) => (
          <Image
            key={source}
            source={source}
            accessible={false}
            fadeDuration={0}
            resizeMode="stretch"
            style={{
              position: 'absolute',
              opacity: index === Number(special) ? 1 : 0,
              width: 1254 * unit,
              height: 1254 * unit,
              left: -x * unit,
              top: -y * unit,
            }}
          />
        ))}
      </View>
      {jade && (
        <Svg style={{ position: 'absolute' }} width={size} height={size} viewBox="0 0 100 100">
          <Path d="M21 63 Q50 89 79 63 L74 86 Q50 106 26 86Z" fill="#669786" opacity={0.9} />
        </Svg>
      )}
      {ribbon && (frame < 10 || (special && frame <= 19)) && (
        <Svg
          style={{
            position: 'absolute',
            top: size * (frame < 4 ? 0.61 : frame < 8 ? 0.34 : 0.46),
            left: size * (frame < 4 ? 0.56 : frame < 8 ? 0.43 : 0.49),
          }}
          width={size * 0.24}
          height={size * 0.16}
          viewBox="0 0 34 22"
        >
          <Path
            d="M17 10 Q-3 -7 2 16 Q4 22 17 13 Q34 26 32 6 Q32 -3 17 10"
            fill={silks[silk].color}
            stroke={silks[silk].edge}
            strokeWidth={2}
          />
        </Svg>
      )}
    </View>
  );
}
export type Hits = {
  friend?: Hits;
  react?: (kind: 'pet' | 'greet' | number) => void;
  pet?: { x: number; y: number };
  plants: { x: number; y: number }[];
};
function center(n: number) {
  const { x, y } = point(n);
  return project(x + 0.5, y + 0.5);
}
export function Residents({
  received,
  low = false,
  world,
  items,
  scale,
  hits,
  effects,
}: {
  received?: number;
  low?: boolean;
  world: World;
  items: Placement[];
  scale: number;
  hits: Hits;
  effects: boolean;
}) {
  const [active, set] = useState(false);
  useFocusEffect(
    useCallback(() => {
      set(AppState.currentState === 'active');
      const sub = AppState.addEventListener('change', (s) => set(s === 'active'));
      return () => {
        sub.remove();
        set(false);
      };
    }, []),
  );
  const [clock, tick] = useState(Date.now);
  useEffect(() => {
    if (!active || !received || !world.plants.length) return;
    tick(Date.now());
    const timer = setInterval(() => tick(Date.now()), 60000);
    return () => clearInterval(timer);
  }, [active, received, world.plants.length]);
  const now = world.now + (received ? Math.max(0, clock - received) : 0);
  const breeze = useRef(new Animated.Value(0)).current;
  const blooming = world.plants.some((p) => p.inside && growth(p, now) === 3);
  useEffect(() => {
    if (!active || !effects || low || !blooming) return;
    const loop = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(breeze, {
            toValue,
            duration: 2900,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [breeze, active, effects, low, blooming]);
  const open = openTiles(items);
  const { free, roses, pots } = arrangePlants(world, open);
  const displayed = world.gifts?.find((g) => g.id === world.displayedGift && g.opened);
  const bouquet = displayed && free.length > 1 ? center(free.shift()!) : undefined;
  hits.plants = pots.map(center);
  const bloomPos = hits.plants[roses.findIndex((p) => growth(p, now) === 3)];

  const friend = world.resting?.[0];
  const guest =
    friend && free.length > 8 ? free.find((n) => n % 10 >= 3 && n % 10 <= 6 && n < 80 && n > 40) : undefined;
  const occupancy = useRef(new Occupancy()).current;
  const otherHits = useRef<Hits>({ plants: [] }).current;
  hits.friend = guest === undefined ? undefined : otherHits;
  const pet = world.pet;
  return (
    <>
      {displayed && bouquet && (
        <View
          style={{
            position: 'absolute',
            left: (bouquet.x - 68) * scale,
            top: (bouquet.y - 130) * scale,
            zIndex: 501 + Math.round((bouquet.y - 605) / 3),
          }}
        >
          <Portrait size={136 * scale} flower={displayed.flower} frame={3} />
        </View>
      )}
      {roses.map((p, i) => {
        const pos = hits.plants[i]!;
        return (
          <View
            key={p.id}
            style={{
              position: 'absolute',
              left: (pos.x - 66) * scale,
              top: (pos.y - 127) * scale,
              zIndex: Math.round((pos.y - 605) / 3) + 501,
            }}
          >
            <Portrait size={132 * scale} flower={p.flower} frame={growth(p, now)} jade={p.jade} />
          </View>
        );
      })}
      {active && effects && !low && blooming && bloomPos && (
        <Animated.View
          style={{
            position: 'absolute',
            zIndex: 750,
            left: (bloomPos.x - 90) * scale,
            top: (bloomPos.y - 156) * scale,
            transform: [
              { translateX: breeze.interpolate({ inputRange: [0, 1], outputRange: [0, 130 * scale] }) },
              {
                translateY: breeze.interpolate({
                  inputRange: [0, 0.3, 0.6, 1],
                  outputRange: [0, -44 * scale, -20 * scale, 4 * scale],
                }),
              },
              { rotate: breeze.interpolate({ inputRange: [0, 1], outputRange: ['-25deg', '27deg'] }) },
            ],
          }}
        >
          <Svg width={46 * scale} height={38 * scale} viewBox="0 0 46 38">
            <Path
              d="M23 22C-5 -22 -4 20 11 22C0 35 17 42 23 23C30 43 45 33 35 21C51 15 49 -21 23 22"
              fill="#ffbb55"
              stroke="#93492d"
              strokeWidth="2"
            />
            <Path d="M19 11L23 18L27 11M23 18V29" stroke="#5c392e" strokeWidth="2" />
          </Svg>
        </Animated.View>
      )}
      {friend && guest !== undefined && (
        <Walker
          key={friend.id}
          low={low}
          occupancy={occupancy}
          spawn={guest}
          pet={friend}
          items={items}
          open={free}
          hits={otherHits}
          scale={scale}
          moving={active && effects}
        />
      )}
      {pet && free.length > 0 && (
        <Walker
          key={pet.id}
          low={low}
          occupancy={occupancy}
          pet={pet}
          items={items}
          open={free}
          hits={hits}
          scale={scale}
          moving={active && effects}
        />
      )}
    </>
  );
}
function Walker({
  low,
  occupancy,
  spawn,
  pet,
  items,
  open,
  hits,
  scale,
  moving,
}: {
  low: boolean;
  occupancy: Occupancy;
  spawn?: number;
  pet: NonNullable<World['pet']>;
  items: Placement[];
  open: number[];
  hits: Hits;
  scale: number;
  moving: boolean;
}) {
  const loc = useRef(spawn ?? open[0]!);
  const pos = useRef(new Animated.ValueXY()).current;
  const [pose, set] = useState({ frame: 8, flip: false, z: 700 });
  const dispatch = useRef<((kind: string) => void) | undefined>(undefined);
  const grid = open.join(','),
    layout = JSON.stringify(items),
    reaction = JSON.stringify(pet.actions);
  const [ball, roll] = useState<number>();
  useEffect(() => {
    const available = () => occupancy.free(pet.id, open);
    if (!available().includes(loc.current)) loc.current = available()[0]!;
    if (loc.current === undefined || !occupancy.claim(pet.id, loc.current)) return;
    let alive = true,
      timer: ReturnType<typeof setTimeout>,
      previous: number | undefined,
      phase = 0;
    let route: number[] = [],
      arrival = 8,
      pause = 2000,
      walking = false;
    let pending: number | string | undefined;
    const scaled = (n: number) => {
      const p = center(n);
      return { x: p.x * scale, y: p.y * scale };
    };
    const depth = () => 502 + Math.round((center(loc.current).y - 605) / 3);
    const sit = (frame: number) => set({ frame, flip: false, z: depth() });
    pos.setValue(scaled(loc.current));
    hits.pet = center(loc.current);
    roll(undefined);
    function later(fn: () => void, ms: number) {
      clearTimeout(timer);
      if (moving)
        timer = setTimeout(() => {
          if (alive) fn();
        }, ms);
    }
    let asleep = false;
    function clip(kind: string, done: () => void) {
      const sequence = careClip(pet.species, kind);
      function play(i: number) {
        const entry = sequence[i];
        if (!entry) {
          done();
          return;
        }
        sit(entry[0]);
        later(() => play(i + 1), entry[1]);
      }
      play(0);
    }
    function plan(request?: number | 'sleep') {
      if (asleep) {
        asleep = false;
        clip('wake', () => plan(request));
        return;
      }
      const next = outing(items, available(), loc.current, pet, previous, occupancy.companion(pet.id), request);
      route = next.steps;
      arrival = next.pose;
      pause = next.wait;
      previous = loc.current;
      sit(8);
      later(step, 320);
    }
    function respond(kind: number | string) {
      if (walking) {
        pending = kind;
        return;
      }
      if (asleep && moving) {
        asleep = false;
        clip('wake', () => respond(kind));
        return;
      }
      route = [];
      roll(undefined);
      if (!moving) {
        sit(kind === 'sleep' ? 10 : kind === 'feed' || kind === 'treat' ? 11 : 9);
        return;
      }
      if (kind === 'sleep' || typeof kind === 'number') {
        if (typeof kind === 'number') roll(kind);
        plan(kind);
      } else {
        clip(kind, () => plan());
      }
    }
    hits.react = (kind) => {
      if (typeof kind === 'number' && (!moving || !path(available(), loc.current, kind).length)) return;
      respond(kind);
    };
    function step() {
      const next = route.shift();
      if (next === undefined) {
        roll(undefined);
        asleep = arrival === 10;
        sit(arrival);
        if (arrival === 8)
          later(() => {
            if (pet.species === 'snow' && Math.random() < 0.34) {
              clip('brush', () => plan());
              return;
            }
            sit(9);
            later(() => {
              sit(8);
              later(() => plan(), pause / 2);
            }, 240);
          }, pause / 2);
        else later(() => plan(), pause);
        return;
      }
      if (!occupancy.claim(pet.id, loc.current, next)) {
        const goal = route.at(-1) ?? next;
        route = path(available(), loc.current, goal);
        if (route.length) later(step, 160);
        else {
          roll(undefined);
          sit(8);
          later(() => plan(), 500 + Math.random() * 850);
        }
        return;
      }
      walking = true;
      const from = loc.current,
        a = center(from),
        b = center(next);
      const duration = companions[pet.species].pace;
      const start = performance.now();
      function draw() {
        const progress = Math.min(1, (performance.now() - start) / duration);
        hits.pet = { x: a.x + (b.x - a.x) * progress, y: a.y + (b.y - a.y) * progress };
        set({ ...gait(from, next!, phase + Math.min(3, Math.floor(progress * 4))), z: depth() });
        if (progress < 1) later(draw, duration / (low ? 2 : 4));
      }
      draw();
      Animated.timing(pos, {
        toValue: scaled(next),
        duration,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (!alive || !finished) return;
        clearTimeout(timer);
        walking = false;
        occupancy.claim(pet.id, next);
        loc.current = next;
        hits.pet = b;
        phase += 4;
        if (pending !== undefined) {
          const kind = pending;
          pending = undefined;
          respond(kind);
        } else step();
      });
    }
    dispatch.current = respond;
    sit(8);
    later(() => plan(), 1500);
    return () => {
      occupancy.release(pet.id);
      alive = false;
      clearTimeout(timer);
      pos.stopAnimation();
      delete hits.pet;
      delete hits.react;
    };
  }, [low, moving, scale, layout, grid, pet.spot, pet.nature, pos, hits, occupancy, pet.id, spawn]);
  useEffect(() => {
    const latest = Object.entries(pet.actions).sort((a, b) => b[1] - a[1])[0];
    if (latest && Math.abs(Date.now() - latest[1]) < 5000) dispatch.current?.(latest[0]);
  }, [reaction]);
  const toy = ball === undefined ? null : center(ball);
  return (
    <>
      {toy && <Ball key={ball} x={toy.x} y={toy.y} scale={scale} />}
      <Animated.View
        style={{
          position: 'absolute',
          left: -73 * scale,
          top: -140 * scale,
          zIndex: pose.z,
          transform: pos.getTranslateTransform(),
        }}
      >
        <View
          style={{
            position: 'absolute',
            bottom: 3 * scale,
            left: 22 * scale,
            width: 100 * scale,
            height: 30 * scale,
            borderRadius: 99,
            backgroundColor: '#48261438',
          }}
        />
        <Portrait
          species={pet.species}
          frame={pose.frame}
          size={146 * scale}
          silk={pet.silk}
          ribbon={pet.ribbon}
          flip={pose.flip}
        />
      </Animated.View>
    </>
  );
}

function Ball({ x, y, scale }: { x: number; y: number; scale: number }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const drop = Animated.timing(progress, {
      toValue: 1,
      duration: 580,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    drop.start();
    return () => drop.stop();
  }, [progress]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: (x - 21) * scale,
        top: (y - 42) * scale,
        width: 42 * scale,
        height: 42 * scale,
        borderRadius: 99,
        backgroundColor: '#dd614b',
        borderWidth: 2,
        borderColor: '#ffd183',
        zIndex: 701,
        transform: [
          { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [-68 * scale, 0] }) },
          {
            translateY: progress.interpolate({
              inputRange: [0, 0.45, 0.68, 0.88, 1],
              outputRange: [-115 * scale, 0, -27 * scale, 0, 0],
            }),
          },
          { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '245deg'] }) },
        ],
      }}
    >
      <View style={{ width: '28%', height: '28%', margin: '14%', backgroundColor: '#ffdcc5', borderRadius: 99 }} />
    </Animated.View>
  );
}
