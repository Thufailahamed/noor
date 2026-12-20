import { fonts } from '@noor/design-system';
import { Image, StyleSheet, View } from 'react-native';
import { T } from './ui';

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles these local images through static requires. */
const DIAL = require('../assets/qibla/dial.webp');
const NEEDLE = require('../assets/qibla/needle.webp');
const HUB = require('../assets/qibla/hub.webp');
const KAABA = require('../assets/qibla/kaaba.webp');
// Natural Earth 1:110m public-domain land and boundary data.
const WORLD = require('../assets/qibla/world.webp');
/* eslint-enable @typescript-eslint/no-require-imports */

type Coordinates = { latitude: number; longitude: number };

export function KaabaMark({ size }: { size: number }) {
  return <Image source={KAABA} style={{ width: size, height: size }} resizeMode="contain" />;
}

export function QiblaMap({ route, width }: { route: Coordinates[]; width: number }) {
  const height = 132;
  const longitudes = route.map((point) => point.longitude);
  const latitudes = route.map((point) => point.latitude);
  const west = Math.min(...longitudes);
  const east = Math.max(...longitudes);
  const north = Math.max(...latitudes);
  const south = Math.min(...latitudes);
  const scale = Math.min((width - 70) / Math.max(18, east - west), (height - 56) / Math.max(13, north - south));
  const centerLongitude = (west + east) / 2;
  const centerLatitude = (north + south) / 2;
  const mapTop = height / 2 - (90 - centerLatitude) * scale;
  const points = route.map((point) => ({
    x: width / 2 + (point.longitude - centerLongitude) * scale,
    y: height / 2 + (centerLatitude - point.latitude) * scale,
  }));
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const firstWorld = Math.floor((centerLongitude + 180 - width / (2 * scale)) / 360);
  const lastWorld = Math.floor((centerLongitude + 180 + width / (2 * scale)) / 360);

  return (
    <View style={[styles.map, { height }]} pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
      {Array.from({ length: lastWorld - firstWorld + 1 }, (_, index) => {
        const world = firstWorld + index;
        return (
          <Image key={world} source={WORLD} resizeMode="stretch" style={{
            position: 'absolute',
            left: width / 2 + (-180 + 360 * world - centerLongitude) * scale,
            top: mapTop,
            width: 360 * scale,
            height: 180 * scale,
          }} />
        );
      })}
      {points.slice(1, -1).filter((_, index) => index % 2 === 0).map(({ x, y }, index) => (
        <View key={index} style={[styles.routeDot, { left: x - 1.5, top: y - 1.5 }]} />
      ))}
      <View style={[styles.origin, { left: first.x - 7, top: first.y - 7 }]} />
      <View style={[styles.destination, { left: last.x - 13, top: last.y - 13 }]}>
        <KaabaMark size={22} />
      </View>
    </View>
  );
}

const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const arabicDirections = ['ش', 'ش ق', 'ق', 'ج ق', 'ج', 'ج غ', 'غ', 'ش غ'];

export function QiblaDial({ size, heading, bearing, aligned, arabic }: {
  size: number;
  heading: number | null;
  bearing: number | null;
  aligned: boolean;
  arabic: boolean;
}) {
  const north = -(heading ?? 0);
  const target = bearing == null ? null : north + bearing;
  const pivot = size / 2;
  const hubSize = size * 0.114;
  const markSize = size * 0.15;
  const position = (angle: number, radius: number, width: number, height = width) => {
    const rad = angle * Math.PI / 180;
    return { left: pivot + Math.sin(rad) * radius - width / 2, top: pivot - Math.cos(rad) * radius - height / 2 };
  };

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.dial, { width: size, height: size, borderRadius: pivot }]}
    >
      <View style={[styles.halo, aligned && styles.alignedHalo]} />
      <Image source={DIAL} style={[styles.dialImage, { transform: [{ rotate: `${north}deg` }] }]} />
      {(arabic ? arabicDirections : directions).map((label, i) => {
        const cardinal = i % 2 === 0;
        return (
          <T
            key={label}
            allowFontScaling={false}
            color={i === 0 ? '#8C3C28' : '#795020'}
            style={[
              styles.direction,
              position(north + i * 45, size * 0.305, 42, 24),
              { fontFamily: arabic ? fonts.bold : fonts.displayItalic, fontSize: cardinal ? 19 : 11 },
            ]}
          >
            {label}
          </T>
        );
      })}
      {target != null ? (
        <>
          <Image source={NEEDLE} style={[styles.dialImage, { transform: [{ rotate: `${target}deg` }] }]} />
          <View style={[
            styles.kaabaMedallion,
            position(target, size * 0.448, markSize),
            { width: markSize, height: markSize, borderRadius: markSize / 2 },
            aligned && styles.alignedMedallion,
          ]}>
            <KaabaMark size={markSize * 0.76} />
          </View>
        </>
      ) : null}
      <Image source={HUB} style={[
        { position: 'absolute', width: hubSize, height: hubSize },
        position(0, 0, hubSize),
      ]} />
      {heading != null ? (
        <View style={[styles.index, { left: pivot - 8 }, aligned && styles.alignedIndex]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { overflow: 'hidden', backgroundColor: '#0e2227' },
  routeDot: { position: 'absolute', width: 3, height: 3, borderRadius: 2, backgroundColor: '#adedd1' },
  origin: {
    position: 'absolute', width: 14, height: 14, borderRadius: 7, borderColor: '#c6f8df',
    borderWidth: 2, backgroundColor: '#4da788', boxShadow: '0px 0px 0px 4px #71d9b43d',
  },
  destination: {
    position: 'absolute', width: 26, height: 26, borderRadius: 13,
    backgroundColor: '#192622', borderColor: '#a78d59', borderWidth: 1,
    alignItems: 'center', justifyContent: 'center',
  },
  dial: { alignSelf: 'center', boxShadow: '0px 16px 30px #00000077' },
  dialImage: { position: 'absolute', width: '100%', height: '100%' },
  direction: { width: 42, height: 24, lineHeight: 24, textAlign: 'center', position: 'absolute' },
  halo: {
    position: 'absolute', top: -6, right: -6, bottom: -6, left: -6, borderRadius: 999,
    borderWidth: 1, borderColor: '#9b805242',
  },
  alignedHalo: { borderColor: '#9ce1bf', boxShadow: '0px 0px 29px #75d6a84d' },
  index: {
    position: 'absolute', top: -15, width: 0, height: 0,
    borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 9,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: '#e7c586',
  },
  alignedIndex: { borderTopColor: '#a5ecc9' },
  kaabaMedallion: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#182522',
    borderColor: '#f2d598', borderWidth: 1.5, boxShadow: '0px 3px 8px #2d180a66',
  },
  alignedMedallion: { borderColor: '#acf0ce' },
});
