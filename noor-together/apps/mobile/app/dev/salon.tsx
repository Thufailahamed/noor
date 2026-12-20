import {
  companions,
  flowers,
  furniture,
  personalities,
  starter,
  template,
  times,
  weather,
  type World,
  type Species,
  type Flower,
  type Layout,
} from '@noor-together/types';
import { Chip, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import { Artwork, Sprite } from '../../src/scene/SalonView';
import { Residents, Portrait, type Hits } from '../../src/scene/Residents';
import { requireOptionalNativeModule } from 'expo';
import { captureRef, releaseCapture } from 'react-native-view-shot';
import { TurboModuleRegistry } from 'react-native';
import { useLocalSearchParams } from 'expo-router';

const items = Object.entries(starter).map(([key, [x, y]]) => ({
  key,
  id: key,
  x,
  y,
  rotation: key === 'chair' ? 90 : 0,
  on: true,
}));
export default function SalonLab() {
  const { colors, reduceMotion } = useTheme();
  const { night, measure } = useLocalSearchParams();
  const room = useRef<React.ComponentRef<typeof View>>(null);
  const [stats, report] = useState('');
  useEffect(() => {
    if (!__DEV__ || !measure) return;
    let id = 0,
      alive = true;
    const timings: number[] = [];
    const start = performance.now();
    let previous = start;
    function frame() {
      const now = performance.now();
      timings.push(now - previous);
      previous = now;
      if (now - start < 5000) {
        id = requestAnimationFrame(frame);
        return;
      }
      const count = timings.length;
      const p95 = timings.sort((a, b) => a - b)[Math.floor(0.95 * count)]!;
      const label = 'JS ' + ((1000 * count) / (now - start)).toFixed(1) + ' fps · p95 ' + p95.toFixed(1) + ' ms';
      report(label);
      if (room.current && TurboModuleRegistry.get('RNViewShot')) {
        captureRef(room.current, { result: 'tmpfile', format: 'png' })
          .then((uri) => {
            releaseCapture(uri);
            if (alive) report(label + ' · PNG captured');
          })
          .catch(() => {
            if (alive) report(label + ' · Capture failed');
          });
      }
    }
    id = requestAnimationFrame(frame);
    return () => {
      alive = false;
      cancelAnimationFrame(id);
    };
  }, [measure]);
  const [time, light] = useState<Layout['time']>(night ? 'night' : 'golden');
  const [sky, change] = useState<Layout['weather']>(night ? 'rain' : 'clear');
  useEffect(() => {
    light(night ? 'night' : 'golden');
    change(night ? 'rain' : 'clear');
  }, [night]);
  const [species, choose] = useState<Species>('snow');
  const [debug, inspect] = useState(false);
  const [nature, select] = useState<keyof typeof personalities>('Curious');
  const size = useWindowDimensions().width - 32;
  const hits = useRef<Hits>({ plants: [] }).current;
  const world: World = {
    revision: 0,
    now: Date.now(),
    day: 0,
    owned: true,
    today: {},
    badges: {},
    log: [],
    plants: [
      {
        flower: 'Rose',
        name: 'June',
        id: '1',
        note: '',
        date: '',
        planted: 0,
        water: 0,
        inside: true,
        jade: false,
        flowers: 0,
      },
    ],
    pet: {
      actor: 'demo',
      id: species,
      name: 'Snow',
      born: 0,
      species,
      nature,
      ribbon: true,
      spot: 'sofa',
      actions: {},
    },
  };
  world.resting = [
    {
      ...world.pet!,
      id: 'guest',
      species: species === 'maple' ? 'mist' : 'maple',
      ribbon: false,
      nature: 'Affectionate',
    },
  ];
  if (!__DEV__) return null;
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 16, paddingTop: 72, paddingBottom: 60 }}
    >
      <Stack gap={12}>
        <Text variant="display">Salon studies</Text>
        <Text muted>
          Lighting · {time} / Weather · {sky}
        </Text>
        <View
          ref={room}
          collapsable={false}
          style={{ backgroundColor: night ? '#393353' : '#f9e5d2', borderRadius: 30 }}
        >
          <Artwork
            layout={{ ...template, time, weather: sky, items }}
            size={size}
            effects={!reduceMotion}
            debug={debug}
          >
            <Residents world={world} scale={size / 1254} items={items} hits={hits} effects={!reduceMotion} />
          </Artwork>
        </View>
        {!!measure && (
          <Text>
            {stats || 'Sampling…'} · Audio {requireOptionalNativeModule('ExpoAudio') ? 'ready' : 'unavailable'}
          </Text>
        )}
        <Row wrap gap={5}>
          {times.map((t) => (
            <Chip key={t} label={t} selected={t === time} onPress={() => light(t)} />
          ))}
        </Row>
        <Row wrap gap={5}>
          {weather.map((t) => (
            <Chip key={t} label={t} selected={t === sky} onPress={() => change(t)} />
          ))}
          <Chip label="Grid" selected={debug} onPress={() => inspect(!debug)} />
        </Row>
        <Text variant="heading">Companions</Text>
        <Row wrap gap={6}>
          {(Object.keys(companions) as Species[]).map((k) => (
            <Chip key={k} label={k} selected={k === species} onPress={() => choose(k)} />
          ))}
        </Row>
        <Row wrap gap={6}>
          {(Object.keys(personalities) as (keyof typeof personalities)[]).map((k) => (
            <Chip key={k} label={k} selected={k === nature} onPress={() => select(k)} />
          ))}
        </Row>
        <Row wrap gap={4}>
          {Array.from({ length: species === 'snow' ? 28 : 12 }, (_, i) => (
            <Portrait key={i} frame={i} species={species} ribbon size={(size - 16) / 4} />
          ))}
        </Row>
        <Text variant="heading">In bloom</Text>
        {(Object.keys(flowers) as Flower[]).map((f) => (
          <Row key={f} gap={4}>
            {[0, 1, 2, 3].map((i) => (
              <Portrait key={i} frame={i} flower={f} size={(size - 16) / 4} />
            ))}
          </Row>
        ))}
        <Text variant="heading">Furnishings</Text>
        <Row wrap gap={8}>
          {furniture.map((a) => (
            <Sprite key={a.id} a={a} width={92} height={(92 * a.crop[3]) / a.crop[2]} />
          ))}
        </Row>
      </Stack>
    </ScrollView>
  );
}
