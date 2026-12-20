/* eslint-disable @typescript-eslint/no-require-imports */
import { Animated, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import type { TasbihMaterial } from './tasbih';
import type { StringKey } from './i18n';

export const tasbihColors = {
  background: '#061F24',
  panel: '#0E3035',
  control: '#183E41',
  border: '#234448',
  gold: '#EBD2A1',
  muted: '#B3C9C9',
  cream: '#F7F1E4',
};

export const beadMaterials: Record<TasbihMaterial, { label: StringKey; image: ImageSourcePropType }> = {
  jade: { label: 'tasbihJade', image: require('../assets/tasbih/jade.png') },
  amber: { label: 'tasbihAmber', image: require('../assets/tasbih/amber.png') },
  pearl: { label: 'tasbihPearl', image: require('../assets/tasbih/pearl.png') },
  onyx: { label: 'tasbihOnyx', image: require('../assets/tasbih/onyx.png') },
  wood: { label: 'tasbihWood', image: require('../assets/tasbih/wood.png') },
};

export function Bead({ material, size }: { material: TasbihMaterial; size: number }) {
  return (
    <Image
      source={beadMaterials[material].image}
      accessible={false}
      fadeDuration={0}
      style={{ width: size, height: size, borderRadius: size / 2, boxShadow: '0px 5px 12px #0009' }}
    />
  );
}

const DIAL_MARKS = Array.from({ length: 45 }, (_, index) => (index - 22) * (270 / 44));

export function TasbihDial({ size, progress }: { size: number; progress: number }) {
  const radius = size / 2 - 11;
  return (
    <View pointerEvents="none" style={[styles.dial, { width: size, height: size }]}>
      <View style={[styles.dialInner, { borderRadius: size / 2 }]} />
      {DIAL_MARKS.map((angle, index) => {
        const rad = (angle * Math.PI) / 180;
        const active = index / DIAL_MARKS.length < progress;
        const height = index % 5 === 0 ? 8 : 4;
        return (
          <View
            key={index}
            style={[
              styles.tick,
              {
                height,
                left: size / 2 + Math.sin(rad) * radius - 1,
                top: size / 2 - Math.cos(rad) * radius - height / 2,
                transform: [{ rotate: `${angle}deg` }],
                backgroundColor: active ? tasbihColors.gold : '#BFAB7D',
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const BEAD_POSITIONS = [-4, -3, -2, -1, 0, 1, 2, 3, 4];

export function BeadStrand({
  material,
  width,
  motion,
}: {
  material: TasbihMaterial;
  width: number;
  motion: Animated.Value;
}) {
  const size = Math.min(48, width * 0.112);
  const step = size * 0.94;
  return (
    <View pointerEvents="none" style={[styles.strand, { width }]}>
      <View style={[styles.cord, { width: width + 50 }]} />
      <View style={styles.beadRow}>
        {BEAD_POSITIONS.map((position) => {
          const offset = position === 0 ? 0 : Math.sign(position) * (Math.abs(position) * step + 9);
          return (
            <View
              key={position}
              style={{ position: 'absolute', left: width / 2 + offset - size / 2, top: 32 + offset * -0.14 }}
            >
              {position === 0 ? (
                <Animated.View style={{ transform: [{ translateX: motion }, { scale: 1.12 }] }}>
                  <Bead material={material} size={size} />
                </Animated.View>
              ) : (
                <View style={{ opacity: 1 - (Math.abs(position) - 1) * 0.15 }}>
                  <Bead material={material} size={size} />
                </View>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dial: { position: 'absolute', alignSelf: 'center', direction: 'ltr' },
  dialInner: {
    backgroundImage: 'radial-gradient(ellipse at 50% 36%,#18554D,#06272B 85%)',
    position: 'absolute',
    top: 24,
    right: 24,
    bottom: 24,
    left: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#30483A',
  },
  tick: { position: 'absolute', width: 2, borderRadius: 1 },
  strand: {
    height: 103,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    direction: 'ltr',
  },
  cord: {
    position: 'absolute',
    top: 53,
    height: 2,
    backgroundImage: 'linear-gradient(90deg, #53615300, #A58D65 37%, #EBD2A1 52%, #53615300)',
    transform: [{ rotate: '-8deg' }],
  },
  beadRow: { ...StyleSheet.absoluteFill },
});
