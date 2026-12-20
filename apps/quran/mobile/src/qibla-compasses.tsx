import { fonts } from '@noor/design-system';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { KaabaMark, QiblaDial } from './qibla-art';
import { T } from './ui';

/** The compass faces someone can pick for the Qibla screen. "classic" is the brass dial drawn from images. */
export const COMPASS_IDS = ['emerald', 'classic', 'minimal', 'midnight', 'nautical', 'royal', 'arabesque', 'desert', 'aurora'] as const;
export type CompassId = (typeof COMPASS_IDS)[number];
export const DEFAULT_COMPASS: CompassId = 'emerald';

export const isCompassId = (id: string): id is CompassId => (COMPASS_IDS as readonly string[]).includes(id);

type Needle = 'diamond' | 'slim' | 'arrow' | 'line';
type Ornament = 'none' | 'octagram' | 'rose' | 'rings' | 'stars';

interface Face {
  name: { en: string; ar: string };
  /** Outer ring behind the degree numbers. */
  bezel: string;
  bezelImage?: string;
  rim: string;
  rimWidth: number;
  numbers: boolean;
  numberColor: string;
  face: string;
  faceImage?: string;
  tick: string;
  cardinal: string;
  north: string;
  ornament: Ornament;
  ornamentColor: string;
  ornamentAccent?: string;
  needle: Needle;
  /** Lit and shaded halves of the pointer, then of its tail. */
  needleA: string;
  needleB: string;
  tailA: string;
  tailB: string;
  hub: string;
  hubRing: string;
  glow?: string;
}

const FACES: Record<Exclude<CompassId, 'classic'>, Face> = {
  emerald: {
    name: { en: 'Emerald', ar: 'زمرد' },
    bezel: '#F3F7F5', rim: '#CFE0D9', rimWidth: 2, numbers: true, numberColor: '#4E6763',
    face: '#0F8A57', faceImage: 'radial-gradient(circle at 50% 42%, #23B474 0%, #12945D 55%, #0B6E45 100%)',
    tick: 'rgba(255,255,255,0.85)', cardinal: '#FFFFFF', north: '#FF5A4E',
    ornament: 'octagram', ornamentColor: 'rgba(255,255,255,0.20)',
    needle: 'diamond', needleA: '#EEF8F2', needleB: '#B7DCC6', tailA: '#0A5A39', tailB: '#074A2F',
    hub: '#FFFFFF', hubRing: '#0B6E45',
  },
  minimal: {
    name: { en: 'Minimal', ar: 'بسيطة' },
    bezel: 'transparent', rim: 'rgba(255,255,255,0.55)', rimWidth: 1.5, numbers: false, numberColor: '#FFFFFF',
    face: 'rgba(255,255,255,0.03)',
    tick: 'rgba(255,255,255,0.55)', cardinal: '#FFFFFF', north: '#00C27A',
    ornament: 'none', ornamentColor: 'transparent',
    needle: 'slim', needleA: '#FFFFFF', needleB: '#FFFFFF', tailA: 'rgba(255,255,255,0.35)', tailB: 'rgba(255,255,255,0.35)',
    hub: '#FFFFFF', hubRing: '#061F24',
  },
  midnight: {
    name: { en: 'Midnight', ar: 'منتصف الليل' },
    bezel: '#0D1830', rim: '#D8B76A', rimWidth: 1.5, numbers: true, numberColor: '#D8B76A',
    face: '#14244A', faceImage: 'radial-gradient(circle at 50% 40%, #233A6E 0%, #15264D 55%, #0A1430 100%)',
    tick: '#D8B76A', cardinal: '#F3E2AE', north: '#FF6B5A',
    ornament: 'stars', ornamentColor: 'rgba(243,226,174,0.75)',
    needle: 'arrow', needleA: '#F0CC74', needleB: '#C6973D', tailA: '#3A4D78', tailB: '#2C3C63',
    hub: '#F0CC74', hubRing: '#0D1830',
  },
  nautical: {
    name: { en: 'Nautical', ar: 'بحرية' },
    bezel: '#FFFFFF', rim: '#1E2A2A', rimWidth: 2.5, numbers: true, numberColor: '#1E2A2A',
    face: '#FBFAF5',
    tick: '#1E2A2A', cardinal: '#1E2A2A', north: '#D3302A',
    ornament: 'rose', ornamentColor: '#1E2A2A', ornamentAccent: '#D3302A',
    needle: 'slim', needleA: '#D3302A', needleB: '#D3302A', tailA: '#1E2A2A', tailB: '#1E2A2A',
    hub: '#FFFFFF', hubRing: '#1E2A2A',
  },
  royal: {
    name: { en: 'Royal gold', ar: 'ذهبية' },
    bezel: '#D9AE55', bezelImage: 'linear-gradient(135deg, #F6DD99 0%, #D6A84E 50%, #A97A2C 100%)',
    rim: '#7A5517', rimWidth: 1.5, numbers: true, numberColor: '#3A2808',
    face: '#0F1716', faceImage: 'radial-gradient(circle at 50% 40%, #1F2C29 0%, #121B19 60%, #080D0C 100%)',
    tick: '#E3BD6A', cardinal: '#F3D68C', north: '#FF7A59',
    ornament: 'rings', ornamentColor: 'rgba(227,189,106,0.30)',
    needle: 'line', needleA: '#F3D68C', needleB: '#C8963F', tailA: 'rgba(243,214,140,0.35)', tailB: 'rgba(243,214,140,0.35)',
    hub: '#F3D68C', hubRing: '#3A2808',
  },
  arabesque: {
    name: { en: 'Arabesque', ar: 'زخرفة' },
    bezel: '#0A4542', rim: '#D9B76A', rimWidth: 1.5, numbers: true, numberColor: '#CDEBE3',
    face: '#0E5B56', faceImage: 'radial-gradient(circle at 50% 42%, #167A73 0%, #0E5D58 55%, #073936 100%)',
    tick: '#9FD8CC', cardinal: '#F2E6C8', north: '#F2B84B',
    ornament: 'octagram', ornamentColor: 'rgba(217,183,106,0.75)', ornamentAccent: 'rgba(217,183,106,0.35)',
    needle: 'diamond', needleA: '#F4DA97', needleB: '#C99A45', tailA: '#0A302D', tailB: '#062422',
    hub: '#F4DA97', hubRing: '#0A4542',
  },
  desert: {
    name: { en: 'Desert', ar: 'صحراء' },
    bezel: '#E6D0A8', rim: '#8A6230', rimWidth: 1.5, numbers: true, numberColor: '#6B4A22',
    face: '#F1DEB9', faceImage: 'radial-gradient(circle at 50% 40%, #FAEFD8 0%, #EED9B0 60%, #DCBF8B 100%)',
    tick: '#7A5426', cardinal: '#5C3B17', north: '#B23A2A',
    ornament: 'rings', ornamentColor: 'rgba(122,84,38,0.25)',
    needle: 'diamond', needleA: '#C2412F', needleB: '#8E2A1E', tailA: '#6B4A22', tailB: '#4E3415',
    hub: '#5C3B17', hubRing: '#F1DEB9',
  },
  aurora: {
    name: { en: 'Aurora', ar: 'شفق' },
    bezel: '#05211D', rim: '#2BF5A6', rimWidth: 1.5, numbers: true, numberColor: '#7FF7C8',
    face: '#031614', faceImage: 'radial-gradient(circle at 50% 45%, #0B3A33 0%, #052420 60%, #02110F 100%)',
    tick: '#2BF5A6', cardinal: '#B9FFE3', north: '#FF4D8D',
    ornament: 'rings', ornamentColor: 'rgba(43,245,166,0.22)',
    needle: 'slim', needleA: '#2BF5A6', needleB: '#2BF5A6', tailA: 'rgba(43,245,166,0.3)', tailB: 'rgba(43,245,166,0.3)',
    hub: '#2BF5A6', hubRing: '#031614', glow: '0px 0px 26px rgba(43,245,166,0.35)',
  },
};

export function compassName(id: CompassId, arabic: boolean) {
  if (id === 'classic') return arabic ? 'نحاسية' : 'Classic brass';
  return FACES[id].name[arabic ? 'ar' : 'en'];
}

/** A pointer drawn from four right triangles, so each side can be shaded. Points up before rotation. */
function Diamond({ c, length, tail, half, a, b, ta, tb }: {
  c: number; length: number; tail: number; half: number; a: string; b: string; ta: string; tb: string;
}) {
  return (
    <>
      <View style={[s.tri, { left: c - half, top: c - length, borderBottomWidth: length, borderBottomColor: a, borderLeftWidth: half }]} />
      <View style={[s.tri, { left: c, top: c - length, borderBottomWidth: length, borderBottomColor: b, borderRightWidth: half }]} />
      <View style={[s.tri, { left: c - half, top: c, borderTopWidth: tail, borderTopColor: ta, borderLeftWidth: half }]} />
      <View style={[s.tri, { left: c, top: c, borderTopWidth: tail, borderTopColor: tb, borderRightWidth: half }]} />
    </>
  );
}

function Pointer({ face, size, c, faceR }: { face: Face; size: number; c: number; faceR: number }) {
  const length = faceR * 0.86;
  switch (face.needle) {
    case 'diamond':
      return <Diamond c={c} length={length} tail={length} half={size * 0.05} a={face.needleA} b={face.needleB} ta={face.tailA} tb={face.tailB} />;
    case 'arrow': {
      const head = size * 0.12;
      const w = size * 0.022;
      return (
        <>
          <View style={[s.bar, { left: c - w / 2, top: c - length + head * 0.9, width: w, height: length - head * 0.9, backgroundColor: face.needleB }]} />
          <View style={[s.tri, {
            left: c - head * 0.45, top: c - length, borderBottomWidth: head, borderBottomColor: face.needleA,
            borderLeftWidth: head * 0.45, borderRightWidth: head * 0.45,
          }]} />
          <View style={[s.bar, { left: c - w / 2, top: c, width: w, height: length * 0.55, backgroundColor: face.tailA, borderRadius: w }]} />
        </>
      );
    }
    case 'line': {
      const w = size * 0.012;
      return (
        <>
          <View style={[s.bar, { left: c - w / 2, top: c - length, width: w, height: length, backgroundColor: face.needleA, borderRadius: w }]} />
          <View style={[s.dot, { left: c - size * 0.022, top: c - length - size * 0.022, width: size * 0.044, height: size * 0.044, backgroundColor: face.needleA }]} />
          <View style={[s.bar, { left: c - w / 2, top: c, width: w, height: length * 0.4, backgroundColor: face.tailA, borderRadius: w }]} />
        </>
      );
    }
    default: {
      const w = Math.max(2, size * 0.014);
      const head = size * 0.07;
      return (
        <>
          <View style={[s.bar, { left: c - w / 2, top: c - length + head * 0.8, width: w, height: length - head * 0.8, backgroundColor: face.needleA, borderRadius: w }]} />
          <View style={[s.tri, {
            left: c - head * 0.32, top: c - length, borderBottomWidth: head, borderBottomColor: face.needleA,
            borderLeftWidth: head * 0.32, borderRightWidth: head * 0.32,
          }]} />
          <View style={[s.bar, { left: c - w / 2, top: c, width: w, height: length * 0.45, backgroundColor: face.tailA, borderRadius: w }]} />
        </>
      );
    }
  }
}

function Ornaments({ face, size, c, faceR }: { face: Face; size: number; c: number; faceR: number }) {
  switch (face.ornament) {
    case 'octagram': {
      const side = faceR * 1.02;
      const square = { left: c - side / 2, top: c - side / 2, width: side, height: side, borderColor: face.ornamentColor, borderWidth: Math.max(1, size * 0.004) };
      const ring = faceR * 0.42;
      return (
        <>
          <View style={[s.abs, square]} />
          <View style={[s.abs, square, { transform: [{ rotate: '45deg' }] }]} />
          <View style={[s.abs, {
            left: c - ring, top: c - ring, width: ring * 2, height: ring * 2, borderRadius: ring,
            borderWidth: Math.max(1, size * 0.004), borderColor: face.ornamentAccent ?? face.ornamentColor,
          }]} />
        </>
      );
    }
    case 'rose': {
      const long = faceR * 0.62;
      const short = faceR * 0.42;
      return (
        <>
          {[0, 90, 180, 270, 45, 135, 225, 315].map((deg, i) => (
            <View key={deg} style={[s.abs, { left: 0, top: 0, width: size, height: size, transform: [{ rotate: `${deg}deg` }] }]}>
              <Diamond
                c={c}
                length={i < 4 ? long : short}
                tail={0}
                half={size * (i < 4 ? 0.045 : 0.03)}
                a={i === 0 ? face.ornamentAccent ?? face.ornamentColor : face.ornamentColor}
                b={i === 0 ? '#9E201B' : '#5A6464'}
                ta="transparent"
                tb="transparent"
              />
            </View>
          ))}
        </>
      );
    }
    case 'rings':
      return (
        <>
          {[0.78, 0.55, 0.3].map((f) => (
            <View key={f} style={[s.abs, {
              left: c - faceR * f, top: c - faceR * f, width: faceR * f * 2, height: faceR * f * 2, borderRadius: faceR * f,
              borderWidth: 1, borderColor: face.ornamentColor,
            }]} />
          ))}
        </>
      );
    case 'stars':
      return (
        <>
          {Array.from({ length: 24 }, (_, i) => {
            const rad = ((i * 15 + 7) * Math.PI) / 180;
            const r = faceR * (i % 2 ? 0.48 : 0.62);
            const d = Math.max(1.5, size * (i % 3 === 0 ? 0.012 : 0.007));
            return (
              <View key={i} style={[s.dot, {
                left: c + Math.sin(rad) * r - d / 2, top: c - Math.cos(rad) * r - d / 2, width: d, height: d, backgroundColor: face.ornamentColor,
              }]} />
            );
          })}
        </>
      );
    default:
      return null;
  }
}

const CARDINALS = { en: ['N', 'E', 'S', 'W'], ar: ['ش', 'ق', 'ج', 'غ'] };

/**
 * One compass face. The dial turns so north stays north; the pointer and the Kaaba mark sit on the Qibla bearing.
 * With no heading the dial is shown north-up and the pointer still gives the bearing.
 */
export const CompassDial = memo(function CompassDial({ id, size, heading, bearing, aligned, arabic, preview }: {
  id: CompassId;
  size: number;
  heading: number | null;
  bearing: number | null;
  aligned: boolean;
  arabic: boolean;
  /** Small picker thumbnails skip the numbers so they stay legible. */
  preview?: boolean;
}) {
  if (id === 'classic') return <QiblaDial size={size} heading={heading} bearing={bearing} aligned={aligned} arabic={arabic} />;
  const face = FACES[id];
  const c = size / 2;
  const numbers = face.numbers && !preview;
  const bezelW = face.numbers ? size * 0.11 : size * 0.015;
  const faceR = c - bezelW;
  const north = -(heading ?? 0);
  const target = bearing == null ? null : north + bearing;
  const mark = Math.max(16, size * 0.12);
  const markR = face.numbers ? c - bezelW / 2 : c - mark * 0.7;

  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{ width: size, height: size }}
    >
      <View style={[s.abs, {
        width: size, height: size, borderRadius: c, backgroundColor: face.bezel, backgroundImage: face.bezelImage,
        borderWidth: face.rimWidth, borderColor: aligned ? '#3DF0A0' : face.rim,
        boxShadow: aligned ? '0px 0px 34px rgba(0,230,140,0.45)' : (face.glow ?? (preview ? undefined : '0px 18px 36px rgba(0,0,0,0.35)')),
      }]} />

      {/* Everything on the card turns with north. */}
      <View style={[s.abs, { width: size, height: size, transform: [{ rotate: `${north}deg` }] }]}>
        <View style={[s.abs, {
          left: bezelW, top: bezelW, width: faceR * 2, height: faceR * 2, borderRadius: faceR,
          backgroundColor: face.face, backgroundImage: face.faceImage,
        }]} />
        <Ornaments face={face} size={size} c={c} faceR={faceR} />
        {Array.from({ length: 72 }, (_, i) => {
          const deg = i * 5;
          const major = deg % 30 === 0;
          if (preview && !major) return null;
          const len = size * (major ? 0.05 : 0.025);
          const w = major ? Math.max(1.5, size * 0.008) : 1;
          return (
            <View key={deg} style={[s.abs, { width: size, height: size, transform: [{ rotate: `${deg}deg` }] }]}>
              <View style={{ position: 'absolute', left: c - w / 2, top: bezelW + size * 0.012, width: w, height: len, backgroundColor: deg === 0 ? face.north : face.tick, borderRadius: w }} />
            </View>
          );
        })}
        {numbers
          ? Array.from({ length: 12 }, (_, i) => {
              const deg = i * 30;
              const rad = (deg * Math.PI) / 180;
              const r = c - bezelW / 2;
              const w = size * 0.12;
              const h = size * 0.06;
              return (
                <T
                  key={deg}
                  allowFontScaling={false}
                  style={{
                    position: 'absolute', width: w, height: h, lineHeight: h, textAlign: 'center',
                    left: c + Math.sin(rad) * r - w / 2, top: c - Math.cos(rad) * r - h / 2,
                    fontSize: size * 0.038, fontFamily: fonts.bold, color: face.numberColor,
                    transform: [{ rotate: `${deg}deg` }],
                  }}
                >
                  {deg}
                </T>
              );
            })
          : null}
        {CARDINALS[arabic ? 'ar' : 'en'].map((label, i) => {
          const deg = i * 90;
          const rad = (deg * Math.PI) / 180;
          const r = faceR - size * (preview ? 0.1 : 0.13);
          const box = size * 0.14;
          return (
            <T
              key={label}
              allowFontScaling={false}
              style={{
                position: 'absolute', width: box, height: box, lineHeight: box, textAlign: 'center',
                left: c + Math.sin(rad) * r - box / 2, top: c - Math.cos(rad) * r - box / 2,
                fontSize: size * (preview ? 0.11 : 0.08), fontFamily: fonts.extrabold,
                color: i === 0 ? face.north : face.cardinal,
                transform: [{ rotate: `${deg}deg` }],
              }}
            >
              {label}
            </T>
          );
        })}
      </View>

      {target != null ? (
        <View style={[s.abs, { width: size, height: size, transform: [{ rotate: `${target}deg` }] }]}>
          <Pointer face={face} size={size} c={c} faceR={faceR} />
        </View>
      ) : null}

      <View style={[s.dot, {
        left: c - size * 0.045, top: c - size * 0.045, width: size * 0.09, height: size * 0.09,
        backgroundColor: face.hub, borderWidth: Math.max(2, size * 0.012), borderColor: face.hubRing,
      }]} />

      {target != null ? (() => {
        const rad = (target * Math.PI) / 180;
        return (
          <View style={[s.medallion, {
            left: c + Math.sin(rad) * markR - mark / 2, top: c - Math.cos(rad) * markR - mark / 2,
            width: mark, height: mark, borderRadius: mark / 2, borderColor: aligned ? '#3DF0A0' : '#F2D598',
          }]}>
            <KaabaMark size={mark * 0.72} />
          </View>
        );
      })() : null}
    </View>
  );
});

const s = StyleSheet.create({
  abs: { position: 'absolute', left: 0, top: 0 },
  tri: {
    position: 'absolute', width: 0, height: 0, backgroundColor: 'transparent',
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
  bar: { position: 'absolute' },
  dot: { position: 'absolute', borderRadius: 999 },
  medallion: {
    position: 'absolute', alignItems: 'center', justifyContent: 'center', backgroundColor: '#13201D',
    borderWidth: 1.5, boxShadow: '0px 3px 8px rgba(0,0,0,0.4)',
  },
});
