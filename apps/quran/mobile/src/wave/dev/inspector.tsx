import { useState } from 'react';
import { TextInput, Pressable, Text, View } from 'react-native';
import type { GlobeData } from '../globe/contract';
import { REGIONS } from '../regions';
import { atlas } from '../globe/places';
import { basis, normal, geo, scale, add } from '../globe/geo';
import { subsolar } from '../globe/sun';
import { GLOBE_THEMES } from '../themes';
import type { RenderingPreferences } from '../types';
import type { Camera } from '../globe/camera';
import type { Tier } from '../globe/quality';
import { DEFAULT_PRAYER_SETTINGS, GRID } from '@noor/lifestyle';
import { prayerDiagnostics } from '../prayer/diagnostics';
import { clearFieldCache, fieldCacheStats } from '../prayer/engine';
import { useStore } from '../../store';
import { PresenceDiagnostics } from './presence-diagnostics';
export type Inspection = { utc?: number; mesh?: Tier; prefs?: Partial<RenderingPreferences>; data?: GlobeData };
export function Inspector({ apply, camera, stats }: { apply: (v?: Inspection) => void; camera: Camera; stats: string }) {
  const [date, time] = useState(new Date().toISOString()),
    [coords, set] = useState('21.42,39.83');
  const utc = Date.parse(date) || Date.now(),
    sun = subsolar(utc),
    [r, u] = basis(sun);
  const [lat, lon] = coords.split(',').map(Number);
  const point = { latitude: Math.max(-90, Math.min(90, lat || 0)), longitude: lon || 0 };
  const button = (text: string, action: () => void) => (
    <Pressable key={text} onPress={action} style={{ padding: 9, backgroundColor: '#152338', borderRadius: 8 }}>
      <Text style={{ color: 'white' }}>{text}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: 'orange' }}>NOOR_WAVE_DEVELOPMENT_FIXTURES · Samples only</Text>
      <Text style={{ color: 'white' }}>{stats}</Text>
      <PrayerDiagnostics point={point} utc={utc} />
      <PresenceDiagnostics apply={apply} />
      <TextInput value={date} onChangeText={time} style={{ color: 'white', padding: 8 }} />
      <TextInput value={coords} onChangeText={set} style={{ color: 'white', padding: 8 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {button('Live UTC / clear', () => apply())}
        {button(
          'Sun ' +
            normal(sun)
              .map((n) => n.toFixed(2))
              .join(','),
          () => {
            camera.focus(sun);
            apply({ utc });
          },
        )}
        {button('Terminator', () => {
          camera.focus(geo(r));
          apply({
            utc,
            data: {
              overlays: [
                {
                  kind: 'sunrise',
                  shape: 'curve',
                  path: Array.from({ length: 73 }, (_, i) =>
                    geo(add(scale(r, Math.cos((i * Math.PI) / 36)), scale(u, Math.sin((i * Math.PI) / 36)))),
                  ),
                },
              ],
            },
          });
        })}
        {button('Pin', () => {
          camera.focus(point, 2);
          apply({ utc, data: { overlays: [{ kind: 'asr', shape: 'band', path: [point, point] }] } });
        })}
        {[0, 4, 100, 1000, 5000].map((n) =>
          button(n + ' markers', () =>
            apply({
              data: {
                expiresAt: Date.now() + 300000,
                beacons: Array.from({ length: n }, (_, i) => ({
                  region: REGIONS[i % REGIONS.length]!,
                  approximate: 10 + (i % 100),
                  city: atlas[i % atlas.length]!.name,
                  category: i % 2 ? 'quran' : 'fajr',
                })),
              },
            }),
          ),
        )}
        {button('Sample bands', () =>
          apply({
            data: {
              overlays: [
                { kind: 'fajr', shape: 'band', path: atlas.slice(0, 4), travelSeconds: 6 },
                { kind: 'isha', shape: 'polygon', path: atlas.slice(4, 7) },
              ],
            },
          }),
        )}
        {button('Dua arcs', () =>
          apply({
            data: {
              duaArcs: REGIONS.slice(0, 5).map((from, i) => ({
                id: String(i),
                from,
                to: 'middle-east',
                duration: 15000,
                start: Date.now(),
              })),
            },
          }),
        )}
        {GLOBE_THEMES.map((t) => button(t.id, () => apply({ prefs: { theme: t.id } })))}
        {(['auto', 'low', 'balanced', 'high', 'still'] as const).map((quality) =>
          button(quality, () => apply({ prefs: { quality } })),
        )}
        {([0, 1, 2] as const).map((mesh) => button('mesh ' + mesh, () => apply({ mesh })))}
      </View>
    </View>
  );
}

function PrayerDiagnostics({ point, utc }: { point: { latitude: number; longitude: number }; utc: number }) {
  const prayer = useStore((s) => s.prayer);
  const [, refresh] = useState(0);
  const cache = fieldCacheStats();
  // The newest fine field of the reference profile, if one has been computed this session.
  const field = cache.fields.find((f) => f.spec.cols === GRID.fine.cols) ?? cache.fields[0] ?? null;
  const lines = prayerDiagnostics(point, utc, { ...DEFAULT_PRAYER_SETTINGS, ...prayer, manual: undefined }, field);
  return (
    <View style={{ gap: 2 }}>
      <Text style={{ color: '#9A7CFF' }}>Prayer diagnostics</Text>
      {lines.map((l) => (
        <Text key={l} style={{ color: 'white', fontSize: 11 }}>
          {l}
        </Text>
      ))}
      <Text style={{ color: '#A4AFBE', fontSize: 11 }}>
        {`field cache ${cache.entries}/${4} · hits ${cache.hits} · misses ${cache.misses} · last field ${cache.computeMs.toFixed(0)} ms · last picture ${cache.composeMs} ms`}
      </Text>
      <Pressable
        onPress={() => {
          clearFieldCache();
          refresh((n) => n + 1);
        }}
        style={{ padding: 9, backgroundColor: '#152338', borderRadius: 8, alignSelf: 'flex-start' }}
      >
        <Text style={{ color: 'white' }}>Clear prayer field cache</Text>
      </Pressable>
    </View>
  );
}
