import { useEffect, useState } from 'react';
import { type World, type Flower, dayMs } from '@noor-together/types';
import { useTheme } from '@noor-together/ui';
import { ScrollView } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { WorldBook, useWorld, tabs } from '../../src/scene/WorldBook';
const now = Date.now();
const sample: World = {
  now,
  revision: 0,
  day: Math.floor(now / dayMs),
  owned: true,
  today: { play: ['a'] },
  badges: { 'Welcome Home': now, 'First Pet': now },
  log: [{ kind: 'plant', actor: 'sample', at: now }],
  gifts: [
    {
      id: 'card',
      recipient: 'sample',
      sender: 'friend',
      at: now,
      opened: now,
      flower: 'Rose',
      message: 'For all our slow mornings together.',
    },
  ],
  pet: {
    id: 'sample',
    actor: 'sample',
    name: 'Miso',
    species: 'snow',
    nature: 'Curious',
    ribbon: true,
    spot: 'chair',
    actions: {},
    born: now - 10 * dayMs,
  },
  plants: (['Rose', 'Sunflower', 'Tulip', 'Lavender'] as Flower[]).map((flower, i) => ({
    flower,
    name: ['Our first spring', 'Summer walk', 'New beginnings', 'Evening tea'][i]!,
    id: String(i),
    note: 'The morning we planted these together.',
    date: '2026-04-12',
    inside: true,
    water: 0,
    flowers: 0,
    planted: now - 12 * dayMs,
    jade: false,
  })),
};
function Preview({ screen }: { screen: string }) {
  const { colors } = useTheme();
  const [clip, advance] = useState(0);
  useEffect(() => {
    if (screen !== 'Clips') return;
    const timer = setInterval(() => advance((n) => n + 1), 2400);
    return () => clearInterval(timer);
  }, [screen]);
  const tab = screen === 'Clips' ? 'Pets' : (tabs.find((t) => t === screen) ?? 'Journal');
  const model = useWorld('', tab);
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 72, paddingBottom: 48 }}
    >
      <WorldBook
        model={model}
        inline
        sample={sample}
        sampleAction={
          screen === 'Clips'
            ? { id: String(clip), kind: ['greet', 'brush', 'drink', 'wake'][clip % 4]! }
            : undefined
        }
        initial={
          screen === 'Letters'
            ? 'Letters'
            : screen === 'Album'
              ? 'Album'
              : screen === 'History'
                ? 'History'
                : 'Today'
        }
      />
    </ScrollView>
  );
}
export default function Review() {
  const { screen } = useLocalSearchParams();
  return __DEV__ ? <Preview key={String(screen)} screen={String(screen)} /> : null;
}
