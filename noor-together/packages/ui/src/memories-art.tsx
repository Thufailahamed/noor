/**
 * Original NOOR Our Memories procedural artwork. Every star, petal, lantern, arch, frame and capsule is drawn
 * from simple vector geometry — no third-party artwork, photography, calligraphy or brand assets are bundled.
 */
import { memoriesPalette } from '@noor-together/design-tokens';
import { useId, type ReactNode } from 'react';
import { View, type DimensionValue } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, Line, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

interface ArtProps { width?: number | string; height?: number | string; label?: string; palette?: string[] | readonly string[]; opacity?: number }

const DEFAULT_PALETTE = [memoriesPalette.softParchment, memoriesPalette.dustyRose, memoriesPalette.antiqueGold, memoriesPalette.espresso, '#7C9480'];

function colorsFrom(palette?: string[] | readonly string[]) {
  const p = palette && palette.length ? palette : DEFAULT_PALETTE;
  return { bg: p[0] ?? memoriesPalette.softParchment, a: p[1] ?? memoriesPalette.dustyRose, b: p[2] ?? memoriesPalette.antiqueGold, ink: p[3] ?? memoriesPalette.espresso, green: p[4] ?? '#7C9480' };
}

function hash(value: string) {
  let h = 0;
  for (let i = 0; i < value.length; i++) h = (h * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const sparkle = (x: number, y: number, s: number) =>
  `M${x} ${y - 8 * s}l${2 * s} ${6 * s} ${6 * s} ${2 * s}-${6 * s} ${2 * s}L${x} ${y + 8 * s}l-${2 * s}-${6 * s}-${6 * s}-${2 * s} ${6 * s}-${2 * s}z`;

function flower(x: number, y: number, c: { a: string; b: string; green: string }, petals = 6, r = 18) {
  const list = Array.from({ length: petals }, (_, i) => (
    <Ellipse key={i} cx={x} cy={y - r * 0.62} rx={r * 0.42} ry={r * 0.66} fill={c.a} opacity={0.88} rotation={(i * 360) / petals} origin={`${x}, ${y}`} />
  ));
  return <G>{list}<Circle cx={x} cy={y} r={r * 0.3} fill={c.b} /><Circle cx={x - r * 0.1} cy={y - r * 0.1} r={r * 0.12} fill="#FFF8EE" opacity={0.8} /></G>;
}

function leafBranch(c: { green: string; a: string }, x = 50, y = 84, stem = 58) {
  const leaves: ReactNode[] = [];
  for (let i = 0; i < 5; i++) {
    const ly = y - (stem / 5) * i - 8;
    const side = i % 2 === 0 ? 1 : -1;
    leaves.push(<Ellipse key={`l${i}`} cx={x + side * 10} cy={ly} rx={11} ry={5} fill={c.green} opacity={0.78} rotation={side * 32} origin={`${x + side * 10}, ${ly}`} />);
  }
  return <G><Path d={`M${x} ${y} C${x - 4} ${y - stem * 0.4} ${x + 4} ${y - stem * 0.7} ${x} ${y - stem}`} stroke={c.green} strokeWidth={2.6} fill="none" strokeLinecap="round" />{leaves}</G>;
}

/** Draws one original motif. Unknown keys fall back to a distinct seeded geometric medallion. */
export function MemoryMotif({ motif, width = 64, height = 64, label, palette, opacity = 1 }: ArtProps & { motif: string }) {
  const c = colorsFrom(palette);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const m = motif.toLowerCase();
  const content = (() => {
    if (/rose|peony|tulip|jasmine|lavender|daisy|wildflower|flower|garland|bloom|bouquet/.test(m)) return <>
      {leafBranch(c)}
      {flower(50, 38, c, m.includes('daisy') ? 9 : 6, 24)}
      {m.includes('sprig') || m.includes('initial') ? flower(28, 62, c, 5, 11) : null}
    </>;
    if (/olive|eucalyptus|fern|botanical|leaf|tree|sprig/.test(m)) return <>{leafBranch(c, 42, 86, 62)}{leafBranch({ ...c, green: c.a }, 60, 86, 48)}</>;
    if (/crescent|moon/.test(m)) return <>
      <Path d="M62 16a34 34 0 1 0 18 56 29 29 0 1 1-18-56z" fill={c.b} />
      <Path d={sparkle(72, 28, 1.1)} fill={c.a} /><Path d={sparkle(30, 68, 0.8)} fill={c.b} /><Circle cx={24} cy={28} r={2.4} fill={c.b} />
    </>;
    if (/star|constellation|comet|starburst|celestial|night|eclipse|planet/.test(m)) return <>
      <Path d={sparkle(50, 46, 3)} fill={c.b} /><Path d={sparkle(22, 26, 1.3)} fill={c.a} /><Path d={sparkle(78, 70, 1.1)} fill={c.b} />
      <Circle cx={72} cy={22} r={7} fill={c.a} opacity={0.85} /><Path d="M12 78q20-12 76-2" stroke={c.a} strokeWidth={1.6} fill="none" opacity={0.5} />
    </>;
    if (/sun/.test(m)) return <>
      <Circle cx={50} cy={50} r={19} fill={c.b} />
      {Array.from({ length: 12 }, (_, i) => <Line key={i} x1={50} y1={12} x2={50} y2={24} stroke={c.b} strokeWidth={3} strokeLinecap="round" rotation={i * 30} origin="50, 50" />)}
      <Circle cx={50} cy={50} r={9} fill="#FFF4D8" opacity={0.5} />
    </>;
    if (/ring|vow|promise|wedding|arch/.test(m) && !/lace/.test(m)) return <>
      <Path d="M18 82V46a32 32 0 0 1 64 0v36" stroke={c.b} strokeWidth={4} fill="none" strokeLinecap="round" />
      <Circle cx={38} cy={64} r={13} stroke={c.b} strokeWidth={4} fill="none" /><Circle cx={62} cy={64} r={13} stroke={c.a} strokeWidth={4} fill="none" />
      <Path d="M50 28l6 8-6 6-6-6z" fill={c.a} />
    </>;
    if (/lantern|quran-stand|mosque|tile|geometric|arabesque|calligraphy-frame|prayer-mat|palace|domes/.test(m)) return <>
      <Path d="M50 10v10" stroke={c.b} strokeWidth={2.4} strokeLinecap="round" />
      <Path d="M30 24h40l8 16v26a12 12 0 0 1-12 12H34a12 12 0 0 1-12-12V40z" fill={c.bg} stroke={c.b} strokeWidth={2.4} />
      <Path d="M38 70V44a12 16 0 0 1 24 0v26z" fill={c.b} opacity={0.85} />
      <Path d="M50 32l8 8-8 8-8-8z" fill={c.a} /><Path d="M24 88h52" stroke={c.ink} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
    </>;
    if (/heart/.test(m)) return <Path d="M50 82C22 62 14 46 18 30a17 17 0 0 1 32-6 17 17 0 0 1 32 6c4 16-4 32-32 52z" fill={c.a} opacity={0.9} />;
    if (/envelope|letter|invitation/.test(m)) return <>
      <Rect x={12} y={24} width={76} height={52} rx={8} fill={c.bg} stroke={c.b} strokeWidth={2.4} />
      <Path d="M14 30l36 26 36-26" stroke={c.a} strokeWidth={2.6} fill="none" strokeLinejoin="round" />
      <Circle cx={50} cy={56} r={6} fill={c.a} />
    </>;
    if (/seal|wax/.test(m)) return <>
      <Circle cx={50} cy={50} r={26} fill={c.a} /><Circle cx={50} cy={50} r={17} stroke={c.bg} strokeWidth={2} fill="none" strokeDasharray="4 4" />
      <Path d={sparkle(50, 50, 1.2)} fill={c.bg} />
    </>;
    if (/ribbon|bow|lace|veil|confetti/.test(m)) return <>
      <Path d="M50 46c-16-18-34-12-30 2 3 10 20 8 30-2zM50 46c16-18 34-12 30 2-3 10-20 8-30-2z" fill={c.a} />
      <Path d="M46 48l-12 32M54 48l12 32" stroke={c.b} strokeWidth={4} strokeLinecap="round" /><Circle cx={50} cy={48} r={6} fill={c.b} />
    </>;
    if (/key|lock/.test(m)) return <>
      <Circle cx={34} cy={36} r={14} stroke={c.b} strokeWidth={5} fill="none" />
      <Path d="M44 46l28 28M62 64l7-7M70 72l7-7" stroke={c.b} strokeWidth={5} strokeLinecap="round" />
      <Circle cx={72} cy={28} r={4} fill={c.a} />
    </>;
    if (/airplane|compass|map|suitcase|passport|camera|postcard|mountain|sailboat|beach|travel|balloon|minibus/.test(m)) return <>
      <Circle cx={50} cy={50} r={30} stroke={c.ink} strokeWidth={2} fill={c.bg} opacity={0.9} />
      <Path d="M50 18l9 24 23 8-23 8-9 24-9-24-23-8 23-8z" fill={c.a} opacity={0.9} />
      <Circle cx={50} cy={50} r={6} fill={c.bg} stroke={c.b} strokeWidth={2.4} />
    </>;
    if (/gift|bunting|cake|champagne|coffee|cup|teapot|cookie|sweets|henna|balloon/.test(m)) return <>
      <Rect x={20} y={36} width={60} height={46} rx={6} fill={c.a} /><Rect x={16} y={28} width={68} height={14} rx={5} fill={c.b} />
      <Path d="M50 28v54M28 28c0-12 22-12 22 0 0-12 22-12 22 0" stroke={c.bg} strokeWidth={4} fill="none" strokeLinecap="round" />
    </>;
    if (/house|window|plant|frame|candle|bookshelf|mug|lamp|home|clock/.test(m)) return <>
      <Path d="M16 46L50 18l34 28" stroke={c.b} strokeWidth={4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Rect x={24} y={46} width={52} height={38} rx={4} fill={c.bg} stroke={c.ink} strokeWidth={2.4} />
      <Rect x={40} y={60} width={20} height={24} rx={3} fill={c.a} />
      <Path d={sparkle(74, 24, 1)} fill={c.b} />
    </>;
    if (/tape|paperclip|stamp|pencil|scissors|button|tag|notebook|stationery/.test(m)) return <>
      <Rect x={18} y={22} width={64} height={44} rx={4} fill={c.bg} stroke={c.b} strokeWidth={2.2} transform="rotate(-8 50 44)" />
      <Path d="M22 54l18-18M40 54l18-18" stroke={c.a} strokeWidth={3} strokeLinecap="round" />
      <Circle cx={66} cy={68} r={8} fill={c.a} opacity={0.85} /><Circle cx={68} cy={66} r={2} fill={c.bg} />
    </>;
    if (/bird|dove|swan/.test(m)) return <Path d="M20 60q18-30 38-18 8-18 22-10-8 4-10 14 12 2 16 14-18-4-30 6-16 10-36-6z" fill={c.bg} stroke={c.b} strokeWidth={2.4} />;
    // Distinct seeded geometric medallion fallback.
    const n = 5 + (hash(m) % 5);
    return <>
      <Circle cx={50} cy={50} r={32} stroke={c.b} strokeWidth={2} fill={c.bg} opacity={0.9} />
      {Array.from({ length: n }, (_, i) => <Ellipse key={i} cx={50} cy={30} rx={9} ry={20} fill={i % 2 ? c.a : c.b} opacity={0.65} rotation={(i * 360) / n} origin="50, 50" />)}
      <Circle cx={50} cy={50} r={9} fill={c.bg} /><Circle cx={50} cy={50} r={3.4} fill={c.a} />
    </>;
  })();
  const svg = (
    <Svg width={width as number | string} height={height as number | string} viewBox="0 0 100 100">
      <Defs><LinearGradient id={`mg${uid}`} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={c.a} stopOpacity={0.14} /><Stop offset="1" stopColor={c.b} stopOpacity={0.12} /></LinearGradient></Defs>
      <Rect x={0} y={0} width={100} height={100} rx={18} fill={`url(#mg${uid})`} />
      {content}
    </Svg>
  );
  return <View accessible={Boolean(label)} accessibilityRole={label ? 'image' : undefined} accessibilityLabel={label} importantForAccessibility={label ? 'yes' : 'no-hide-descendants'} style={{ width: width as DimensionValue, height: height as DimensionValue, opacity }}>{svg}</View>;
}

/** Original paper/pattern overlay used on covers, pages and cards. */
export function MemoryPattern({ patternKey, palette, width = 300, height = 400, opacity = 0.5 }: Omit<ArtProps, 'width' | 'height'> & { patternKey: string; width?: number; height?: number }) {
  const c = colorsFrom(palette);
  const key = (patternKey || 'linen').toLowerCase();
  const lines: ReactNode[] = [];
  if (/linen|paper|cotton|grain/.test(key) || key === 'minimal') {
    for (let i = 0; i < 18; i++) lines.push(<Line key={`h${i}`} x1={0} y1={i * height / 17} x2={width} y2={i * height / 17} stroke={c.a} strokeWidth={0.7} opacity={0.35} />);
    for (let i = 0; i < 12; i++) lines.push(<Line key={`v${i}`} x1={i * width / 11} y1={0} x2={i * width / 11} y2={height} stroke={c.b} strokeWidth={0.6} opacity={0.25} />);
  } else if (/geometric|islamic|tile|arabesque/.test(key)) {
    for (let r = 0; r < 7; r++) for (let col = 0; col < 5; col++) {
      const x = col * (width / 4); const y = r * (height / 6);
      lines.push(<Path key={`${r}-${col}`} d={`M${x} ${y}l${width / 8} ${-height / 16} ${width / 8} ${height / 16}-${width / 8} ${height / 16}z`} fill="none" stroke={c.b} strokeWidth={0.9} opacity={0.4} />);
      lines.push(<Circle key={`c${r}-${col}`} cx={x} cy={y} r={3} fill={c.a} opacity={0.35} />);
    }
  } else if (/botanical|floral|garden/.test(key)) {
    for (let i = 0; i < 8; i++) {
      const x = (i % 2 === 0 ? 0.12 : 0.88) * width; const y = (0.12 + i * 0.11) * height;
      lines.push(<Path key={i} d={`M${x} ${y}q${i % 2 === 0 ? 60 : -60} ${36} ${i % 2 === 0 ? 26 : -26} ${90}`} stroke={c.green} strokeWidth={1.4} fill="none" opacity={0.45} />);
      lines.push(<Circle key={`d${i}`} cx={x + (i % 2 === 0 ? 16 : -16)} cy={y + 36} r={5} fill={c.a} opacity={0.38} />);
    }
  } else if (/map|travel/.test(key)) {
    lines.push(<Path key="route" d={`M${width * 0.1} ${height * 0.85}C${width * 0.35} ${height * 0.5} ${width * 0.2} ${height * 0.3} ${width * 0.75} ${height * 0.14}`} stroke={c.a} strokeWidth={2} strokeDasharray="6 6" fill="none" opacity={0.55} />);
    for (let i = 0; i < 5; i++) lines.push(<Circle key={`p${i}`} cx={width * (0.15 + i * 0.16)} cy={height * (0.8 - i * 0.14)} r={4} fill={c.b} opacity={0.45} />);
    for (let i = 0; i < 4; i++) lines.push(<Path key={`w${i}`} d={`M0 ${height * (0.2 + i * 0.2)}q${width * 0.5} ${-30} ${width} 0`} stroke={c.ink} strokeWidth={0.7} fill="none" opacity={0.18} />);
  } else if (/lace|wedding|arch/.test(key)) {
    for (let i = 0; i < 9; i++) lines.push(<Path key={i} d={`M${i * width / 8} ${height * 0.06}a${width / 16} ${width / 16} 0 0 1 ${width / 8} 0`} fill="none" stroke={c.b} strokeWidth={1.4} opacity={0.5} />);
    for (let i = 0; i < 9; i++) lines.push(<Circle key={`l${i}`} cx={i * width / 8 + width / 16} cy={height * 0.1} r={2.4} fill={c.a} opacity={0.4} />);
  } else if (/dots|polka/.test(key)) {
    for (let r = 0; r < 12; r++) for (let col = 0; col < 9; col++) lines.push(<Circle key={`${r}-${col}`} cx={col * width / 8 + (r % 2 ? width / 16 : 0)} cy={r * height / 11} r={2.2} fill={c.a} opacity={0.35} />);
  } else if (/grid|check|stripe|honeycomb|ocean/.test(key)) {
    for (let i = 0; i < 16; i++) lines.push(<Line key={i} x1={i * width / 15} y1={0} x2={i * width / 15} y2={height} stroke={c.b} strokeWidth={i % 2 ? 0.8 : 1.6} opacity={0.28} />);
    for (let i = 0; i < 20; i++) lines.push(<Line key={`h${i}`} x1={0} y1={i * height / 19} x2={width} y2={i * height / 19} stroke={c.a} strokeWidth={0.7} opacity={0.22} />);
  } else if (/leather/.test(key)) {
    for (let i = 0; i < 240; i++) {
      const x = (hash(`x${i}`) % 100) / 100 * width; const y = (hash(`y${i}`) % 100) / 100 * height;
      lines.push(<Circle key={i} cx={x} cy={y} r={1 + (i % 3) * 0.5} fill={c.b} opacity={0.18} />);
    }
  } else {
    for (let i = 0; i < 6; i++) lines.push(<Circle key={i} cx={(i % 3 + 1) * width / 4} cy={(Math.floor(i / 3) + 1) * height / 3} r={width * 0.14} stroke={c.b} strokeWidth={1} fill="none" opacity={0.35} />);
  }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, opacity }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid slice">{lines}</Svg>
    </View>
  );
}

/** Original interactive capsule illustration in seven base styles plus elegant variations. */
export function CapsuleArt({ capsuleStyleKey, width = 260, height = 200, palette, label }: Omit<ArtProps, 'width' | 'height'> & { capsuleStyleKey: string; width?: number; height?: number }) {
  const c = colorsFrom(palette);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const key = capsuleStyleKey.toLowerCase();
  const isEnvelope = /envelope|letter/.test(key);
  const isCelestial = /celestial|midnight|navy|starlight/.test(key);
  const isChest = /chest|trunk|box|wood|linen|garden|greenhouse/.test(key) && !isEnvelope;
  const ink = isCelestial ? '#F5E7CE' : c.ink;
  return (
    <View accessible={Boolean(label)} accessibilityRole="img" accessibilityLabel={label} style={{ width, height }}>
      <Svg width={width} height={height} viewBox="0 0 300 230">
        <Defs>
          <LinearGradient id={`cg${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={isCelestial ? '#1A2740' : c.bg} /><Stop offset="1" stopColor={isCelestial ? '#2E3F60' : c.a} stopOpacity={0.75} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={300} height={230} rx={26} fill={`url(#cg${uid})`} />
        {isCelestial ? <>{Array.from({ length: 18 }, (_, i) => <Circle key={i} cx={(hash(`s${i}`) % 280) + 10} cy={(hash(`t${i}`) % 160) + 10} r={1 + (i % 3)} fill="#F4E3C0" opacity={0.8} />)}<Path d="M230 54a30 30 0 1 0 18 52 24 24 0 1 1-18-52z" fill="#E8CFA0" /></> : null}
        {isEnvelope ? <>
          <Rect x={62} y={66} width={176} height={116} rx={10} fill="#FFF9EF" stroke={c.b} strokeWidth={3} />
          <Path d="M64 74l86 62 86-62" stroke={c.b} strokeWidth={3.4} fill="none" strokeLinejoin="round" />
          <Circle cx={150} cy={124} r={18} fill={c.a} /><Circle cx={150} cy={124} r={10} fill={c.b} opacity={0.85} />
          <Path d="M136 190l14-16 14 16" stroke={c.b} strokeWidth={3} fill="none" strokeLinecap="round" />
        </> : isChest ? <>
          <Path d="M54 108c0-32 28-48 96-48s96 16 96 48v54a12 12 0 0 1-12 12H66a12 12 0 0 1-12-12z" fill={isCelestial ? '#243652' : '#8B694C'} stroke={c.b} strokeWidth={3} />
          <Path d="M54 108h192v26H54z" fill={c.b} opacity={0.7} />
          <Rect x={132} y={108} width={36} height={42} rx={6} fill={c.b} /><Circle cx={150} cy={128} r={7} fill="#F6E8CE" />
          <Path d="M54 108c0-32 28-48 96-48s96 16 96 48" fill="none" stroke={c.b} strokeWidth={3} />
          <Path d="M70 168l30-26M230 168l-30-26" stroke="#F4E3C5" strokeWidth={2} opacity={0.35} />
          {!isCelestial ? <><Ellipse cx={76} cy={92} rx={14} ry={7} fill="#7C9480" opacity={0.8} rotation={-30} origin="76, 92" /><Ellipse cx={94} cy={80} rx={14} ry={7} fill="#7C9480" opacity={0.7} rotation={24} origin="94, 80" /></> : null}
        </> : <>
          <Rect x={78} y={82} width={144} height={102} rx={12} fill={isCelestial ? '#2F4264' : '#FBF5EB'} stroke={c.b} strokeWidth={3} />
          <Path d="M78 98h144" stroke={c.b} strokeWidth={3} />
          <Rect x={138} y={72} width={24} height={32} rx={6} fill={c.b} />
          <Path d="M108 152c14-16 30-16 44-4 14-12 30-10 40 4" stroke={c.a} strokeWidth={3} fill="none" strokeLinecap="round" />
          <Path d={sparkle(150, 128, 1.2)} fill={c.b} />
        </>}
        <Path d={sparkle(46, 52, 1.2)} fill={isCelestial ? '#F4E3C0' : c.b} opacity={0.8} />
        <Path d={sparkle(258, 182, 1.0)} fill={isCelestial ? '#F4E3C0' : c.a} opacity={0.8} />
        <Rect x={0} y={0} width={300} height={230} rx={26} fill="none" stroke={ink} strokeOpacity={0.12} strokeWidth={2} />
      </Svg>
    </View>
  );
}

/** Small editorial ornament used above memories headings. */
export function MemoriesSprig({ width = 56, height = 28 }: { width?: number; height?: number }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 80 40">
      <Path d="M8 30q18-18 32-10 12-16 32-12" stroke={memoriesPalette.antiqueGold} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      {[0, 1, 2, 3].map((i) => <Ellipse key={i} cx={18 + i * 14} cy={22 - i * 3} rx={5} ry={2.6} fill={i % 2 ? memoriesPalette.dustyRose : '#8E9E86'} opacity={0.85} rotation={i % 2 ? -30 : 30} origin={`${18 + i * 14}, ${22 - i * 3}`} />)}
      <Circle cx={70} cy={8} r={3.2} fill={memoriesPalette.antiqueGold} />
    </Svg>
  );
}
