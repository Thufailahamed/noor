import { useId } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Text } from '@noor-together/ui';
import { t } from '@noor-together/localization';

const ink = '#593437';
const gold = '#FFB535';

function Heart({ x, y, scale = 1, fill = '#F55378' }: { x: number; y: number; scale?: number; fill?: string }) {
  return <G transform={`translate(${x} ${y}) scale(${scale})`}>
    <Path d="M0 10C-4 7-14 1-11-6Q-7-14 0-7Q7-14 11-6C14 1 4 7 0 10" fill={fill}/>
    <Path d="M-8-3Q-8-6-5-6" stroke="white" strokeWidth={2} opacity={0.7} strokeLinecap="round"/>
  </G>;
}

function Bear({ cream, fur }: { cream?: boolean; fur: string }) {
  const edge = cream ? '#CE9168' : '#A86243';
  return <G transform={cream ? 'translate(100 2) scale(-1 1)' : undefined} stroke={edge} strokeWidth={1.6} fill={fur}>
    <Ellipse cx={32} cy={69} rx={20} ry={19}/>
    <Circle cx={16} cy={33} r={9}/>
    <Circle cx={16} cy={33} r={5} fill="#F59B84" stroke="none"/>
    <Circle cx={45} cy={30} r={8}/>
    <Path d="M10 52C10 21 54 17 55 51C57 75 8 74 10 52Z"/>
    <G stroke="none">
      <Ellipse cx={40} cy={55} rx={10} ry={8} fill="#FFF1D9"/>
      <Ellipse cx={23} cy={55} rx={5} ry={3} fill="#FF887D" opacity={0.8}/>
      <Ellipse cx={40} cy={52} rx={3} ry={2.3} fill={ink}/>
    </G>
    <Path d="M24 47q3 4 6 0M45 46q2 3 4 0M40 53v2q-2 3-4 1M40 55q2 3 4 1" stroke={ink} strokeWidth={2} strokeLinecap="round" fill="none"/>
    <Ellipse cx={23} cy={83} rx={9} ry={7}/>
  </G>;
}

function Bears({ kind, caramel, vanilla }: { kind: string; caramel: string; vanilla: string }) {
  return <>
    {kind === 'hug-morning' && <Sun/>}
    <Bear fur={caramel}/>
    <Bear cream fur={vanilla}/>
    <Heart x={50} y={74} scale={1.45}/>
    <Path d="M25 67Q30 77 40 71C48 66 52 77 44 81Q30 88 22 77" fill={caramel} stroke="#AE6546" strokeWidth={1.6}/>
    <Path d="M75 67Q70 77 60 71C52 66 48 77 56 81Q70 88 78 77" fill={vanilla} stroke="#CE9168" strokeWidth={1.6}/>
    {kind === 'hug-night' ? <G>
      <Path d="M11 38Q17 0 53 20Q34 17 54 39Q34 28 11 38" fill="#816AC8" stroke="#54489A" strokeWidth={2}/>
      <Path d="M12 38Q34 30 53 39" stroke="#D7D1FF" strokeWidth={7} strokeLinecap="round"/>
      <Circle cx={54} cy={20} r={6} fill="#FFF"/>
      <Path d="M81 5A12 12 0 1 0 94 20Q78 22 81 5" fill={gold}/>
    </G> : kind === 'hug-celebrate' ? <G>
      <Path d="M15 31L21 6L39 26Z" fill="#985DEA"/><Path d="M19 18L28 16M17 26L33 22" stroke="#FFC659" strokeWidth={4}/>
      <Circle cx={21} cy={6} r={4} fill="#FF647F"/>
      <Path d="M49 14l3-7M65 16l7-7M90 14l3 5" stroke="#E95287" strokeWidth={4} strokeLinecap="round"/>
    </G> : kind === 'hug-missing' ? <>
      <Heart x={31} y={13} scale={0.6}/><Heart x={54} y={14}/><Heart x={76} y={11} scale={0.5}/>
      <Path d="M20 50q-8 10 0 10t0-10" fill="#69BDE9"/>
    </> : kind === 'hug-comfort' ? <Heart x={50} y={13} scale={0.86}/> : null}
  </>;
}

function Sun() {
  return <G>
    {Array.from({ length: 12 }, (_, i) => <Path key={i} rotation={30*i} origin="50,42" d="M50 4v6" stroke="#F79932" strokeWidth={4} strokeLinecap="round"/>)}
    <Circle cx={50} cy={42} r={25} fill="#FFCA45" stroke="#F79B30" strokeWidth={2}/>
  </G>;
}

function Motif({ kind }: { kind: string }) {
  switch (kind) {
    case 'thinking-of-you': return <>
      <Path d="M26 67C3 65 5 33 23 33C22 10 56 5 64 23C83 17 95 35 88 48Q91 71 64 67Z" fill="white" stroke="#A989D8" strokeWidth={3}/>
      <Circle cx={32} cy={76} r={6} fill="#B499E3"/><Circle cx={20} cy={85} r={3} fill="#B499E3"/>
      <Heart x={50} y={42} scale={1.55}/>
    </>;
    case 'missing-you': return <>
      <Path d="M13 39L50 13L87 39V79H13Z" fill="#DF7991"/>
      <Rect x={23} y={25} width={54} height={46} rx={5} fill="#FFFCED"/>
      <Path d="M13 39L50 62L87 39V79H13Z" fill="#FFB4C1"/>
      <Path d="M13 79L50 54L87 79Z" fill="#FF92AA"/>
      <Heart x={50} y={55}/>
    </>;
    case 'good-morning': return <><Sun/><Path d="M10 59H90M23 70H77M38 81H62" stroke="#EA8545" strokeWidth={5} strokeLinecap="round"/></>;
    case 'good-night': return <>
      <Path d="M56 13A36 36 0 1 0 87 58Q38 65 56 13" fill="#8477D9"/>
      <Path d="M73 16L78 27L90 29L81 37L83 49L73 43L62 49L64 37L56 29L68 27Z" fill={gold}/>
    </>;
    case 'proud-of-you': return <>
      <Path d="M31 55L19 90L39 83L50 92L61 83L81 90L69 55" fill="#E96074"/>
      <Circle cx={50} cy={40} r={32} fill="#FFD969" stroke={gold} strokeWidth={5}/>
      <Path d="M50 18L57 32L73 34L61 46L64 61L50 53L36 61L39 46L27 34L43 32Z" fill="#DE8226"/>
    </>;
    case 'tea': return <>
      <Path d="M65 45Q97 35 87 57Q83 67 68 67" fill="none" stroke="#C07C54" strokeWidth={6}/>
      <Path d="M15 39H75Q76 83 45 83Q14 83 15 39" fill="#DF9964"/>
      <Ellipse cx={45} cy={39} rx={29} ry={7} fill="#8D503B" stroke="#FFE1BE" strokeWidth={3}/>
      <Path d="M37 26q6-5 0-13M52 24q6-6 0-16" stroke="#B97A64" strokeWidth={4} fill="none" strokeLinecap="round"/>
      <Heart x={45} y={61} fill="#FFF7E9"/>
    </>;
    case 'flower': case 'made-my-day': case 'thank-you': {
      const bloom = kind === 'flower';
      return <>
        <Path d="M50 88V47M50 83Q17 84 20 62Q39 62 50 83M50 79Q60 54 82 57Q80 80 50 79" stroke="#409D79" strokeWidth={4} fill="#73C499"/>
        {Array.from({length: 7}, (_,i) => <Ellipse key={i} cx={50} cy={20} rx={12} ry={16} rotation={i*360/7} origin="50,38" fill={bloom ? '#FF829E' : kind === 'thank-you' ? '#8AD3BE' : '#FFBE49'}/>)}
        <Circle cx={50} cy={38} r={16} fill={bloom ? '#FFD261' : '#FFF3DE'}/>
        {!bloom && <Heart x={50} y={38} scale={0.85}/>}
      </>;
    }
    case 'peaceful-day': return <>
      <Circle cx={57} cy={39} r={27} fill="#FFC661"/>
      <Path d="M8 72Q29 31 52 58Q67 39 92 72Z" fill="#74C6AC"/>
      <Path d="M8 72Q25 54 56 68Q73 75 92 72Q50 97 8 72" fill="#399A91"/>
    </>;
    case 'smile': return <>
      <Circle cx={50} cy={50} r={37} fill="#FFCE51" stroke="#F6A638" strokeWidth={2}/>
      <Path d="M27 44q6-10 12 0M61 44q6-10 12 0M35 57q15 21 30 0" stroke={ink} strokeWidth={4} strokeLinecap="round" fill="none"/>
      <Heart x={77} y={57} scale={0.65}/><Heart x={23} y={57} scale={0.65}/>
    </>;
    default: return <Heart x={50} y={52} scale={3.15}/>;
  }
}

export function GestureArt({ kind, size }: { kind: string; size: number }) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return <Svg width={size} height={size} viewBox="0 0 100 100" accessible={false}>
    <Defs>
      {[[ 'brown', '#FFD29B', '#DC8957' ], ['cream', '#FFFEF6', '#FFDFB8']].map(([key, top, bottom]) =>
        <LinearGradient key={key} id={key + id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={top}/><Stop offset="1" stopColor={bottom}/>
        </LinearGradient>)}
    </Defs>
    <Ellipse cx={50} cy={90} rx={36} ry={5} fill="#623259" opacity={0.11}/>
    <Path d="M9 8Q10 16 17 17Q10 18 9 26Q8 18 1 17Q8 16 9 8M93 62L95 68L100 70L95 72L93 78L91 72L86 70L91 68Z" fill={gold}/>
    {kind.startsWith('hug-') ? <Bears kind={kind} caramel={`url(#brown${id})`} vanilla={`url(#cream${id})`}/> : <Motif kind={kind}/>}
  </Svg>;
}

export function LoveBanner() {
  const size = Math.min(146, (useWindowDimensions().width - 40) * 0.44);
  return <View style={{ overflow: 'hidden', backgroundColor: '#43345E', borderRadius: 26, minHeight: 148, justifyContent: 'center' }}>
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} viewBox="0 0 360 148" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id="dusk" x1="0" y1="0" x2="1" y2="0.45">
          <Stop offset="0" stopColor="#302A55"/><Stop offset="0.54" stopColor="#60457E"/><Stop offset="1" stopColor="#E299AC"/>
        </LinearGradient>
      </Defs>
      <Rect width={360} height={148} fill="url(#dusk)"/>
      <Path d="M0 139Q92 106 173 130T360 85V148H0Z" fill="#FFCCCC" opacity={0.25}/>
      <Path d="M0 124Q98 162 185 130T360 128V148H0Z" fill="#362557" opacity={0.6}/>
      <Path d="M185 12A16 16 0 1 0 203 32Q182 34 185 12" fill="#FFE8AD"/>
      {[ [26,20],[100,26],[152,23],[203,85],[230,14],[334,24],[345,78],[125,122],[52,131],[310,16] ].map(([x,y], i) =>
        <Path key={i} transform={`translate(${x} ${y}) scale(${i%3 ? 0.5 : 1})`} d="M0-6L1-1L5 0L1 1L0 6L-1 1L-5 0L-1-1Z" fill="#FFEFCB"/>)}
    </Svg>
    <View style={{position:'absolute', right: '2%', width:'44%', alignItems:'center', bottom: 2}}>
      <GestureArt kind="hug-comfort" size={size}/>
    </View>
    <View style={{width:'52%', paddingLeft:20, paddingVertical:24, gap:4}}>
      <Text variant="title" color="#FFFAF4" style={{fontSize:32,lineHeight:38}}>{t('connection.sendLoveTitle')}</Text>
      <Text variant="small" color="#F7E8FA">{t('connection.sendLoveSubtitle')}</Text>
    </View>
  </View>;
}
