import { memo, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Text } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import type { GlobeTheme } from '../types';
import type { GlobeCamera } from './contract';
import { labels, type Place } from './places';

const SLOTS = 6;
const empty = () => new Array<number>(SLOTS * 3).fill(0);

export interface LabelHandle {
  /** Moves the labels to match the camera. Cheap to call on every frame: nothing happens when the camera is still. */
  show(camera: GlobeCamera): void;
}
interface Item {
  text: string;
  local: boolean;
}

/**
 * City names over the Earth. Which names show changes rarely and goes through React; where they sit changes on every
 * frame and goes straight to the UI thread through one shared value, so a drag never waits on a React render.
 */
export const GlobeLabels = memo(function GlobeLabels({
  ref,
  places,
  size,
  theme,
}: {
  ref: Ref<LabelHandle>;
  places: Place[];
  size: number;
  theme: GlobeTheme;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const frame = useSharedValue<number[]>(empty());
  const last = useRef<{ latitude: number; longitude: number; zoom: number; places: Place[]; size: number } | null>(null);
  const shown = useRef('');
  useImperativeHandle(
    ref,
    () => ({
      show(c) {
        const prev = last.current;
        if (
          prev &&
          prev.places === places &&
          prev.size === size &&
          prev.latitude === c.latitude &&
          prev.longitude === c.longitude &&
          prev.zoom === c.zoom
        )
          return;
        last.current = { latitude: c.latitude, longitude: c.longitude, zoom: c.zoom, places, size };
        const list = labels(places, c, size);
        const next = empty();
        list.forEach((l, i) => {
          next[i * 3] = l.x;
          next[i * 3 + 1] = l.y;
          next[i * 3 + 2] = l.opacity;
        });
        frame.value = next;
        const key = list.map((l) => (l.place.local ? '*' : '') + l.text).join('\n');
        if (key !== shown.current) {
          shown.current = key;
          setItems(list.map((l) => ({ text: l.text, local: !!l.place.local })));
        }
      },
    }),
    [places, size, frame],
  );
  return (
    <>
      {items.map((item, i) => (
        <Slot key={i} index={i} frame={frame} item={item} accent={theme.accent} />
      ))}
    </>
  );
});

const Slot = memo(function Slot({
  index,
  frame,
  item,
  accent,
}: {
  index: number;
  frame: SharedValue<number[]>;
  item: Item;
  accent: string;
}) {
  const style = useAnimatedStyle(() => {
    const f = frame.value;
    return {
      opacity: f[index * 3 + 2] ?? 0,
      transform: [{ translateX: (f[index * 3] ?? 0) - 52 }, { translateY: (f[index * 3 + 1] ?? 0) - 3 }],
    };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: 104, alignItems: 'center' }, style]}>
      <Animated.View style={{ backgroundColor: item.local ? accent : '#fff', width: 6, height: 6, borderRadius: 4 }} />
      <Text
        numberOfLines={1}
        style={{
          fontSize: 11,
          color: 'white',
          textShadowColor: 'black',
          textShadowRadius: 4,
          backgroundColor: '#05091577',
          paddingHorizontal: 5,
          borderRadius: 8,
        }}
      >
        {item.text}
      </Text>
    </Animated.View>
  );
});
