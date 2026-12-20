/** Original procedural editorial covers for all 20 Academy learning paths, stories, workshops
 *  and pathways. Each path has a distinct motif and light/dark palette from
 *  `ACADEMY_PATH_THEMES`. No stock photography, no sacred calligraphy, no depiction of Allah
 *  or Prophets. Deterministic SVG that works offline in both themes. */
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useAcademyTheme } from './theme';

export type AcademyMotif =
  | 'arch' | 'conversation' | 'bridge' | 'coins' | 'home' | 'story' | 'workshop' | 'path'
  | 'garden' | 'study' | 'compass' | 'bloom' | 'sprout' | 'horizon' | 'sunrise' | 'mountain'
  | 'lantern' | 'hearth' | 'shield';

const PATH_MOTIFS: Record<string, AcademyMotif> = {
  foundations: 'arch', preparing: 'compass', newlywed: 'home', communication: 'conversation',
  'emotional-intelligence': 'bloom', conflict: 'bridge', appreciation: 'bloom',
  'financial-harmony': 'coins', 'peaceful-home': 'home', 'family-inlaws': 'hearth',
  'parenthood-prep': 'sprout', 'islamic-parenting': 'sprout', 'long-distance': 'horizon',
  'difficult-times': 'sunrise', 'faith-together': 'lantern', 'career-marriage': 'mountain',
  lifelong: 'sunrise', safety: 'shield', rights: 'lantern', 'intimacy-wellbeing': 'bloom',
};

export function motifForCover(coverKey?: string, pathKey?: string): AcademyMotif {
  if (pathKey && PATH_MOTIFS[pathKey]) return PATH_MOTIFS[pathKey]!;
  const key = `${pathKey ?? ''} ${coverKey ?? ''}`.toLowerCase();
  if (key.includes('workshop')) return 'workshop';
  if (key.includes('story') || key.includes('simulation')) return 'story';
  if (key.includes('financial') || key.includes('finance')) return 'coins';
  if (key.includes('communication') || key.includes('conversation')) return 'conversation';
  if (key.includes('conflict') || key.includes('disagree')) return 'bridge';
  if (key.includes('peaceful') || key.includes('home')) return 'home';
  if (key.includes('foundations') || key.includes('islamic')) return 'arch';
  if (key.includes('garden') || key.includes('ramadan')) return 'garden';
  if (key.includes('path') || key.includes('curriculum')) return 'path';
  return 'study';
}

export function AcademyCover({
  coverKey, pathKey, label, height = 132, compact = false, frame = true,
}: {
  coverKey?: string; pathKey?: string; label: string; height?: number; compact?: boolean; frame?: boolean;
}) {
  const a = useAcademyTheme();
  const dark = a.dark;
  const motif = motifForCover(coverKey, pathKey);
  const pt = a.pathTheme(pathKey);
  const bg1 = dark ? pt.soft : pt.soft;
  const bg2 = dark ? pt.softAlt : pt.softAlt;
  const soft = dark ? '#1F2A28' : '#FAF7EF';
  const paper = dark ? '#263430' : '#FAF7EF';
  const gold = pt.secondary;
  const emerald = pt.accent;
  const sage = dark ? '#9CC4AD' : '#6E9C80';
  const rose = dark ? '#D8A09B' : '#B77D79';
  const navy = dark ? '#9DB2D0' : '#26334D';
  const ink = pt.ink;
  const gid = `cover-${motif}-${dark ? 'd' : 'l'}-${label.length % 7}-${pathKey ?? 'x'}`.replaceAll(/[^a-zA-Z0-9-]/g, '');
  const width = compact ? 112 : 320;
  const viewW = compact ? 112 : 320;
  const viewH = compact ? 96 : 132;

  return (
    <Svg width={compact ? 96 : '100%'} height={compact ? 64 : height} viewBox={`0 0 ${viewW} ${viewH}`} accessibilityRole="image" accessibilityLabel={`${label} cover artwork`}>
      <Defs>
        <LinearGradient id={gid} x1="0" y1="0" x2="0.75" y2="1">
          <Stop offset="0" stopColor={bg1} />
          <Stop offset="1" stopColor={bg2} />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={viewW} height={viewH} rx={compact ? 14 : 22} fill={`url(#${gid})`} />
      {frame ? <Rect x={7} y={7} width={viewW - 14} height={viewH - 14} rx={compact ? 10 : 17} fill="none" stroke={emerald} strokeOpacity={0.16} strokeWidth={1.2} /> : null}
      <Circle cx={viewW - 32} cy={28} r={34} fill={gold} opacity={dark ? 0.16 : 0.2} />
      <Circle cx={26} cy={viewH - 8} r={38} fill={emerald} opacity={dark ? 0.13 : 0.1} />
      <Rect x={0} y={viewH - 18} width={viewW} height={18} fill={dark ? '#111A17' : pt.ink} opacity={dark ? 0.16 : 0.07} />

      {motif === 'arch' ? (
        <G>
          <Path d="M64 104 V54 Q64 22 104 22 Q144 22 144 54 V104 Z" fill={paper} stroke={emerald} strokeWidth={3} />
          <Path d="M84 104 V60 Q84 42 104 42 Q124 42 124 60 V104 Z" fill={emerald} opacity={dark ? 0.35 : 0.14} />
          <Circle cx={236} cy={40} r={20} fill={gold} opacity={0.85} />
          <Path d="M206 104 Q236 76 266 104" fill={sage} opacity={0.6} />
          <Rect x={180} y={80} width={12} height={24} rx={6} fill={gold} />
          <Circle cx={186} cy={72} r={10} fill={gold} opacity={0.7} />
        </G>
      ) : null}
      {motif === 'conversation' ? (
        <G>
          <Path d="M58 30 H168 Q184 30 184 46 V76 Q184 92 168 92 H112 L82 110 V92 H58 Q42 92 42 76 V46 Q42 30 58 30 Z" fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Path d="M214 46 H272 Q286 46 286 60 V84 Q286 98 272 98 H254 V112 L230 98 H214 Q200 98 200 84 V60 Q200 46 214 46 Z" fill={emerald} opacity={dark ? 0.55 : 0.9} />
          <Rect x={62} y={48} width={88} height={6} rx={3} fill={emerald} opacity={0.55} />
          <Rect x={62} y={64} width={62} height={6} rx={3} fill={sage} />
          <Rect x={218} y={62} width={48} height={5} rx={2.5} fill={paper} opacity={0.8} />
          <Circle cx={244} cy={82} r={7} fill={gold} />
        </G>
      ) : null}
      {motif === 'bridge' ? (
        <G>
          <Path d="M32 98 Q100 32 160 80 Q220 120 288 58" fill="none" stroke={gold} strokeWidth={4} strokeLinecap="round" />
          <Circle cx={96} cy={56} r={17} fill={rose} opacity={0.85} />
          <Circle cx={224} cy={62} r={17} fill={navy} opacity={0.8} />
          <Rect x={60} y={88} width={40} height={8} rx={4} fill={emerald} />
          <Rect x={220} y={88} width={40} height={8} rx={4} fill={emerald} />
        </G>
      ) : null}
      {motif === 'coins' ? (
        <G>
          <Circle cx={96} cy={68} r={28} fill={gold} opacity={0.9} />
          <Circle cx={120} cy={68} r={28} fill={paper} stroke={gold} strokeWidth={2.5} />
          <Circle cx={144} cy={68} r={28} fill={emerald} opacity={dark ? 0.6 : 0.9} />
          <Path d="M136 68 H152 M144 60 V76" stroke={paper} strokeWidth={3} strokeLinecap="round" />
          <Rect x={206} y={46} width={68} height={44} rx={10} fill={paper} stroke={sage} strokeWidth={2} />
          <Path d="M218 76 L230 66 L240 70 L254 56" fill="none" stroke={emerald} strokeWidth={3} strokeLinecap="round" />
          <Circle cx={254} cy={56} r={4} fill={gold} />
        </G>
      ) : null}
      {motif === 'home' ? (
        <G>
          <Path d="M92 104 V60 L138 28 L184 60 V104 Z" fill={paper} stroke={emerald} strokeWidth={3} />
          <Rect x={126} y={72} width={24} height={32} rx={3} fill={emerald} opacity={dark ? 0.5 : 0.8} />
          <Rect x={108} y={68} width={12} height={12} rx={2} fill={gold} />
          <Path d="M228 104 V72 Q228 54 244 54 Q260 54 260 72 V104" fill="none" stroke={sage} strokeWidth={5} strokeLinecap="round" />
          <Path d="M222 86 Q210 72 224 62 Q240 72 228 88" fill={sage} opacity={0.8} />
          <Path d="M262 84 Q280 66 282 86 Q268 96 258 90" fill={gold} opacity={0.75} />
        </G>
      ) : null}
      {motif === 'story' ? (
        <G>
          <Rect x={34} y={24} width={140} height={84} rx={14} fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Circle cx={78} cy={56} r={14} fill={rose} opacity={0.9} />
          <Path d="M60 84 Q78 68 96 84" fill={emerald} opacity={0.75} />
          <Circle cx={138} cy={58} r={14} fill={gold} opacity={0.9} />
          <Path d="M120 86 Q138 70 156 86" fill={navy} opacity={0.75} />
          <Path d="M206 36 H286 Q294 36 294 44 V86 Q294 94 286 94 H252 L232 110 V94 H206 Q198 94 198 86 V44 Q198 36 206 36 Z" fill={emerald} opacity={dark ? 0.55 : 0.92} />
          <Rect x={212} y={54} width={68} height={6} rx={3} fill={paper} opacity={0.85} />
          <Rect x={212} y={68} width={44} height={6} rx={3} fill={gold} />
        </G>
      ) : null}
      {motif === 'workshop' ? (
        <G>
          <Rect x={52} y={34} width={216} height={66} rx={12} fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Circle cx={92} cy={64} r={14} fill={rose} opacity={0.9} />
          <Circle cx={228} cy={64} r={14} fill={gold} opacity={0.9} />
          <Path d="M78 86 Q92 74 106 86 M214 86 Q228 74 242 86" fill={emerald} opacity={0.7} />
          <Path d="M136 60 H184 M136 72 H170" stroke={emerald} strokeWidth={4} strokeLinecap="round" />
          <Path d="M160 86 Q166 96 160 106" stroke={gold} strokeWidth={3} fill="none" strokeLinecap="round" />
        </G>
      ) : null}
      {motif === 'garden' ? (
        <G>
          <Path d="M70 104 Q70 60 104 60 Q138 60 138 104" fill={sage} opacity={0.65} />
          <Path d="M180 104 Q180 48 222 48 Q264 48 264 104" fill={emerald} opacity={dark ? 0.5 : 0.75} />
          <Circle cx={112} cy={54} r={10} fill={gold} />
          <Circle cx={222} cy={40} r={11} fill={gold} />
          <Rect x={150} y={62} width={8} height={42} rx={4} fill={dark ? '#B5A890' : '#8A6F4D'} />
          <Path d="M154 46 Q136 28 124 48 Q144 58 154 46 M154 46 Q172 26 184 46 Q164 58 154 46" fill={gold} opacity={0.8} />
        </G>
      ) : null}
      {motif === 'path' ? (
        <G>
          <Path d="M26 104 Q90 72 158 88 Q226 104 294 56" fill="none" stroke={emerald} strokeWidth={4} strokeDasharray="2 9" strokeLinecap="round" />
          <Circle cx={78} cy={88} r={7} fill={gold} />
          <Circle cx={158} cy={86} r={7} fill={rose} />
          <Circle cx={238} cy={78} r={7} fill={sage} />
          <Path d="M274 56 L294 46 L290 70" fill="none" stroke={gold} strokeWidth={3} strokeLinecap="round" />
          <Ellipse cx={160} cy={116} rx={112} ry={7} fill={gold} opacity={0.25} />
        </G>
      ) : null}
      {motif === 'compass' ? (
        <G>
          <Circle cx={160} cy={66} r={40} fill={paper} stroke={emerald} strokeWidth={3} />
          <Circle cx={160} cy={66} r={30} fill="none" stroke={gold} strokeWidth={1.5} opacity={0.7} />
          <Path d="M160 36 L170 66 L160 96 L150 66 Z" fill={emerald} opacity={0.9} />
          <Path d="M130 66 L160 56 L190 66 L160 76 Z" fill={gold} opacity={0.85} />
          <Circle cx={160} cy={66} r={5} fill={paper} />
          <Path d="M40 104 Q72 84 100 98 M220 98 Q248 82 282 102" fill="none" stroke={sage} strokeWidth={3} strokeLinecap="round" opacity={0.7} />
          <Circle cx={58} cy={38} r={4} fill={gold} />
        </G>
      ) : null}
      {motif === 'bloom' ? (
        <G>
          <Rect x={116} y={64} width={10} height={44} rx={5} fill={sage} />
          <Path d="M121 92 Q88 86 76 62 Q108 60 121 88 M121 92 Q154 86 166 62 Q134 60 121 88" fill={sage} opacity={0.8} />
          {[0, 1, 2, 3, 4].map((i) => {
            const ang = (i / 5) * Math.PI * 2 - Math.PI / 2;
            return <Ellipse key={i} cx={156 + Math.cos(ang) * 19} cy={52 + Math.sin(ang) * 19} rx={14} ry={20} fill={i % 2 ? rose : gold} opacity={0.82} rotation={i * 72} origin={`${156 + Math.cos(ang) * 19}, ${52 + Math.sin(ang) * 19}`} />;
          })}
          <Circle cx={156} cy={52} r={12} fill={paper} />
          <Circle cx={156} cy={52} r={5} fill={gold} />
          {[0, 1, 2, 3].map((i) => <Circle key={i} cx={42 + i * 22} cy={38 + (i % 2) * 10} r={2.4} fill={gold} opacity={0.65} />)}
        </G>
      ) : null}
      {motif === 'sprout' ? (
        <G>
          <Path d="M96 104 Q96 72 132 62 Q120 90 102 102 Z" fill={sage} opacity={0.85} />
          <Path d="M136 104 Q136 58 176 38 Q172 78 144 102 Z" fill={emerald} opacity={0.82} />
          <Path d="M116 104 Q116 84 96 74 Q116 70 130 96" fill={gold} opacity={0.65} />
          <Rect x={108} y={96} width={54} height={12} rx={6} fill={dark ? '#3A3028' : '#B89768'} opacity={0.75} />
          <Circle cx={222} cy={58} r={26} fill={gold} opacity={0.35} />
          <Path d="M204 104 Q222 82 240 104" fill={sage} opacity={0.55} />
        </G>
      ) : null}
      {motif === 'horizon' ? (
        <G>
          <Circle cx={226} cy={54} r={24} fill={gold} opacity={0.85} />
          <Path d="M0 104 Q76 84 150 98 Q228 112 320 92 L320 132 L0 132 Z" fill={emerald} opacity={0.25} />
          <Path d="M0 112 Q90 96 172 108 Q242 118 320 104 L320 132 L0 132 Z" fill={sage} opacity={0.45} />
          <Path d="M36 76 Q80 46 124 66 M70 60 Q80 44 94 42" fill="none" stroke={paper} strokeWidth={4} strokeLinecap="round" opacity={0.85} />
          <Path d="M176 52 Q208 40 236 50" fill="none" stroke={paper} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
          <Path d="M244 104 L266 104 L262 116 L248 116 Z" fill={navy} opacity={0.85} />
          <Rect x={260} y={70} width={5} height={34} rx={2.5} fill={navy} opacity={0.8} />
          <Path d="M263 70 L292 80 L263 92 Z" fill={gold} />
        </G>
      ) : null}
      {motif === 'sunrise' ? (
        <G>
          <Path d="M82 100 A54 54 0 0 1 190 100" fill={gold} opacity={0.8} />
          <Path d="M98 100 A38 38 0 0 1 174 100" fill={emerald} opacity={dark ? 0.35 : 0.16} />
          {[0, 1, 2, 3, 4, 5].map((i) => {
            const ang = Math.PI + (i / 5) * Math.PI;
            return <Path key={i} d={`M${136 + Math.cos(ang) * 42} ${82 + Math.sin(ang) * 42} L${136 + Math.cos(ang) * 62} ${82 + Math.sin(ang) * 62}`} stroke={gold} strokeWidth={3.5} strokeLinecap="round" opacity={0.75} />;
          })}
          <Path d="M0 104 Q86 88 156 100 Q236 112 320 96 L320 132 L0 132 Z" fill={sage} opacity={0.42} />
          <Path d="M214 106 Q224 80 238 70 Q248 88 256 106" fill={emerald} opacity={0.45} />
        </G>
      ) : null}
      {motif === 'mountain' ? (
        <G>
          <Path d="M40 104 L118 32 L168 78 L206 44 L278 104 Z" fill={emerald} opacity={dark ? 0.45 : 0.22} />
          <Path d="M118 32 L142 56 L126 62 L112 52 Z" fill={paper} opacity={0.8} />
          <Path d="M206 44 L232 68 L216 73 L198 64 Z" fill={paper} opacity={0.65} />
          <Path d="M92 104 Q140 82 190 100 Q236 112 288 94" fill="none" stroke={gold} strokeWidth={3} strokeLinecap="round" opacity={0.85} />
          <Circle cx={250} cy={38} r={16} fill={gold} opacity={0.75} />
          <Rect x={62} y={72} width={4} height={32} rx={2} fill={gold} />
          <Path d="M66 72 L88 78 L66 86 Z" fill={rose} />
        </G>
      ) : null}
      {motif === 'lantern' ? (
        <G>
          <Path d="M160 22 V40" stroke={gold} strokeWidth={3} strokeLinecap="round" />
          <Path d="M132 50 Q160 32 188 50" fill="none" stroke={emerald} strokeWidth={3} />
          <Path d="M124 54 H196 L186 100 H134 Z" fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Path d="M144 66 H176 L170 88 H150 Z" fill={gold} opacity={0.75} />
          <Path d="M156 76 Q160 70 164 76 Q160 84 156 76" fill={paper} />
          <Circle cx={160} cy={108} r={4} fill={gold} />
          <Path d="M160 114 V124" stroke={gold} strokeWidth={2.5} strokeLinecap="round" />
          {[0, 1, 2, 3, 4].map((i) => <Circle key={i} cx={54 + i * 14} cy={40 + (i % 2) * 18} r={2} fill={gold} opacity={0.6} />)}
          {[0, 1, 2, 3].map((i) => <Circle key={`r${i}`} cx={242 + i * 12} cy={50 + (i % 2) * 14} r={2} fill={gold} opacity={0.55} />)}
        </G>
      ) : null}
      {motif === 'hearth' ? (
        <G>
          <Path d="M92 104 V56 L160 24 L228 56 V104 Z" fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Rect x={128} y={62} width={64} height={42} rx={14} fill={emerald} opacity={dark ? 0.4 : 0.14} />
          <Path d="M160 70 Q176 82 168 96 Q160 102 152 96 Q144 84 160 70" fill={rose} opacity={0.85} />
          <Path d="M160 82 Q166 88 163 95 Q160 98 157 95 Q154 89 160 82" fill={gold} />
          <Circle cx={74} cy={86} r={12} fill={sage} opacity={0.65} />
          <Rect x={66} y={96} width={16} height={10} rx={3} fill={gold} opacity={0.7} />
          <Circle cx={246} cy={86} r={12} fill={rose} opacity={0.55} />
          <Rect x={238} y={96} width={16} height={10} rx={3} fill={gold} opacity={0.65} />
        </G>
      ) : null}
      {motif === 'shield' ? (
        <G>
          <Path d="M160 24 L214 42 V76 Q214 106 160 122 Q106 106 106 76 V42 Z" fill={paper} stroke={emerald} strokeWidth={3} />
          <Path d="M160 42 L196 54 V76 Q196 94 160 106 Q124 94 124 76 V54 Z" fill={sage} opacity={0.35} />
          <Path d="M144 74 L156 86 L178 62" fill="none" stroke={emerald} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />
          <Path d="M56 102 Q86 82 118 96 M202 96 Q234 82 264 102" fill="none" stroke={gold} strokeWidth={3} strokeLinecap="round" opacity={0.6} />
          <Circle cx={252} cy={44} r={5} fill={gold} opacity={0.7} />
        </G>
      ) : null}
      {motif === 'study' ? (
        <G>
          <Rect x={62} y={44} width={68} height={58} rx={5} fill={emerald} opacity={dark ? 0.55 : 0.92} />
          <Rect x={136} y={40} width={68} height={62} rx={5} fill={paper} stroke={emerald} strokeWidth={2.5} />
          <Rect x={150} y={54} width={40} height={5} rx={2.5} fill={gold} />
          <Rect x={150} y={66} width={28} height={5} rx={2.5} fill={emerald} opacity={0.5} />
          <Path d="M244 104 V50 L258 60 V104" fill={sage} opacity={0.8} />
          <Circle cx={256} cy={42} r={11} fill={gold} opacity={0.8} />
          <Path d="M222 96 Q244 84 264 96" fill="none" stroke={emerald} strokeWidth={2} opacity={0.5} />
        </G>
      ) : null}
      {compact ? null : (
        <>
          <Rect x={16} y={16} width={42} height={3} rx={1.5} fill={gold} opacity={0.9} />
          <Circle cx={296} cy={18} r={3} fill={gold} opacity={0.75} />
        </>
      )}
      {!compact && ink ? <Rect x={0} y={0} width={viewW} height={viewH} rx={22} fill="none" stroke={ink} strokeOpacity={0.06} strokeWidth={1} /> : null}
    </Svg>
  );
}
