import { Button, Chip, Row, Stack, Surface, Text, useTheme, matchTiles } from '@noor-together/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, View } from 'react-native';
import type { GameProps } from './use-session';

const pinPositions = [[0,0],[-.21,.18],[.21,.18],[-.42,.36],[0,.36],[.42,.36],[-.63,.54],[-.21,.54],[.21,.54],[.63,.54]];
export function CozyBowling({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { frames: number; frame: number; scoring?: 'arcade'|'standard'; scorecard?: number[][][] | null; pins: boolean[]; attempt: number; scores: number[]; roll: number; last: number; yourTurn: boolean; you: number };
  const [aim, setAim] = useState(0);
  const [power, setPower] = useState(75);
  const [spin, setSpin] = useState(0);
  const { reduceMotion } = useTheme();
  const ball = useRef(new Animated.Value(0)).current;
  const swipe = useRef<{ x:number; y:number } | null>(null);
  const canRoll = v.yourTurn && !sending;
  const roll = (nextAim=aim,nextPower=power,nextSpin=spin) => {
    if(canRoll) void send({type:'roll',aim:nextAim,power:nextPower,spin:nextSpin,roll:v.roll});
  };
  const mark = (rolls:number[],i:number) => {
    const pins=rolls[i] ?? 0, previous=rolls[i-1] ?? 0;
    if(pins===10)return 'X';
    if((i===1||i===2&&rolls[0]===10)&&previous!==10&&previous+pins===10)return '/';
    return pins===0?'–':String(pins);
  };
  useEffect(() => {
    if (!v.roll || reduceMotion) return;
    ball.setValue(0); const animation = Animated.timing(ball, { toValue: 1, duration: 650, useNativeDriver: true });
    animation.start(({finished})=>{if(finished)ball.setValue(0);}); return () => animation.stop();
  }, [v.roll, ball, reduceMotion]);
  return <Stack gap={16}>
    <Text variant="headline" center>Frame {Math.min(v.frame+1,v.frames)} of {v.frames} · Roll {v.attempt+1}</Text>
    <Row gap={8}><Surface tone="primarySoft" style={{ flex:1 }}><Text center muted>You</Text><Text center variant="title">{v.scores[v.you]}</Text></Surface><Surface tone="accentSoft" style={{ flex:1 }}><Text center muted>{partnerName}</Text><Text center variant="title">{v.scores[1-v.you]}</Text></Surface></Row>
    {v.scoring==='standard'&&v.scorecard?<ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityLabel="Ten-pin scorecard">
      <Row gap={4}>{Array.from({length:v.frames},(_,i)=><Surface key={i} tone={i===v.frame?'primarySoft':'accentSoft'} style={{width:48,padding:5}}><Text center variant="caption" muted>{i+1}</Text>{[v.you,1-v.you].map(p=><Text key={p} center variant="caption">{v.scorecard?.[p]?.[i]?.map((_,j)=>mark(v.scorecard![p]![i]!,j)).join(' ')||'·'}</Text>)}</Surface>)}</Row>
    </ScrollView>:null}
    <View onStartShouldSetResponder={()=>canRoll} onResponderGrant={e=>{swipe.current={x:e.nativeEvent.pageX,y:e.nativeEvent.pageY};}} onResponderTerminate={()=>{swipe.current=null;}} onResponderRelease={e=>{
      const start=swipe.current;swipe.current=null;if(!start||!canRoll)return;
      const dx=e.nativeEvent.pageX-start.x,dy=start.y-e.nativeEvent.pageY;
      if(dy<28)return;
      const nextAim=Math.max(-1,Math.min(1,dx/110));
      const nextPower=Math.min(100,Math.max(10,Math.round(dy/1.7)));
      setAim(nextAim);setPower(nextPower);roll(nextAim,nextPower,spin);
    }} style={{ height: 240, width: '100%', borderRadius: 25, backgroundColor: '#8A655A', padding: 12, overflow: 'hidden' }}>
      <View style={{ flex: 1, width: '88%', alignSelf: 'center', borderRadius: 14, backgroundColor: '#D7AC79', overflow: 'hidden', borderWidth: 2, borderColor: '#A37D55' }}>
        {Array.from({length:7},(_,i)=><View key={i} style={{ position:'absolute',top:0,bottom:0,left:`${(i+1)*12.5}%`,width:1,backgroundColor:'#B7875C' }}/>)}
        {v.pins.map((standing,i)=>standing?<View key={i} style={{ position:'absolute',left:`${50+pinPositions[i]![0]!*45}%`,top:`${8+(0.54-pinPositions[i]![1]!)*40}%`,width:15,height:25,marginLeft:-7.5,borderRadius:8,backgroundColor:'#F8F1DD',borderTopWidth:6,borderTopColor:'#B95D61' }}/>:null)}
        <Animated.View style={{ position:'absolute',bottom:12,left:`${50+aim*40}%`,marginLeft:-14,width:28,height:28,borderRadius:16,backgroundColor:'#315B71',borderWidth:2,borderColor:'#8FBFC9',transform:[{translateY:ball.interpolate({inputRange:[0,1],outputRange:[0,-150]})},{scale:ball.interpolate({inputRange:[0,1],outputRange:[1,0.45]})}] }} />
      </View>
    </View>
    <Text center muted>{v.roll ? `Last roll: ${v.last} pins` : 'Swipe upward on the lane or use the controls below'}</Text>
    <Text variant="headline">Aim</Text><Row wrap gap={8}>{[-1,-.5,0,.5,1].map(a=><Chip key={a} label={a===0?'Center':a<0?`Left ${Math.abs(a)*100}%`:`Right ${a*100}%`} selected={aim===a} onPress={()=>setAim(a)}/>)}</Row>
    <Text variant="headline">Strength</Text><Row wrap gap={8}>{[25,50,75,100].map(p=><Chip key={p} label={`${p}%`} selected={power===p} onPress={()=>setPower(p)}/>)}</Row>
    <Text variant="headline">Spin</Text><Row wrap gap={8}>{[-1,0,1].map(p=><Chip key={p} label={p===0?'Straight':p<0?'Left curve':'Right curve'} selected={spin===p} onPress={()=>setSpin(p)}/>)}</Row>
    <Button label={v.yourTurn?'Roll the ball':`Waiting for ${partnerName}`} disabled={sending||!v.yourTurn} onPress={()=>roll()}/>
    <Text center variant="caption" muted>{v.scoring==='standard'?'Ten-pin scoring · strikes, spares and final-frame bonus rolls.':'Arcade scoring · one point per pin, up to two balls per frame.'}</Text>
  </Stack>;
}
export function WordBuilder({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { tiles: string[]; target: number; found: {word:string;score:number;mine:boolean}[]; hint: string|null;yourTurn:boolean };
  const [selected, setSelected] = useState<number[]>([]);
  useEffect(()=>setSelected([]),[v.found.length]);
  const value=selected.map(i=>v.tiles[i]).join('');
  return <Stack gap={16}>
    <Surface tone="primarySoft"><Text center variant="headline">Build a word</Text><Text center muted>{v.found.length} of {v.target} words discovered together</Text></Surface>
    <View style={{ backgroundColor:'#DCC6A0',borderRadius:20,padding:12,gap:10 }}>
      <View style={{ minHeight:58,backgroundColor:'#F9EED9',borderRadius:12,alignItems:'center',justifyContent:'center' }}>
        <Text color="#695038" style={{fontSize:28,letterSpacing:6}}>{value || '···'}</Text>
      </View>
      <Row gap={5}>{v.tiles.map((letter,i)=><Pressable key={i} accessibilityRole="button" accessibilityLabel={`Letter ${letter}`} accessibilityState={{selected:selected.includes(i)}} disabled={!v.yourTurn||sending||selected.includes(i)} onPress={()=>setSelected([...selected,i])} style={{flex:1,aspectRatio:.85,borderRadius:10,alignItems:'center',justifyContent:'center',backgroundColor:selected.includes(i)?'#AD9272':'#F4E2BA',borderWidth:2,borderColor:'#B89A70'}}><Text color="#62482F" variant="headline">{letter}</Text></Pressable>)}</Row>
    </View>
    {v.yourTurn?<Stack gap={8}><Row gap={8}><View style={{flex:1}}><Button label="Undo letter" variant="outline" disabled={!selected.length||sending} onPress={()=>setSelected(selected.slice(0,-1))}/></View><View style={{flex:1}}><Button label="Clear" variant="outline" disabled={!selected.length||sending} onPress={()=>setSelected([])}/></View></Row>
      <Button label="Submit word" disabled={sending||value.length<3} onPress={()=>void send({type:'word',value,turn:v.found.length})}/>{v.hint?<Text center>Hint: {v.hint}</Text>:<Button label="Get a hint" variant="tertiary" disabled={sending} onPress={()=>void send({type:'hint',turn:v.found.length})}/>}</Stack>:<Text muted center>Waiting for {partnerName}.</Text>}
    <Text variant="headline">Your word collection</Text><Row gap={8} wrap>{v.found.map(f=><View key={f.word} style={{borderRadius:12,padding:10,backgroundColor:f.mine?'#D4E4C3':'#E8DCE9'}}><Text color="#3E5140">{f.word.toUpperCase()} · {f.score}</Text></View>)}</Row>
    <Text variant="caption" muted>An English word must use the available letters once each. Longer words earn more points.</Text>
  </Stack>;
}
const tileColors=['#D89BAC','#F2D078','#99BC89','#D8AE76','#91BCC9','#C1B4DF'];
const tileNames=['rose','lemon','leaf','lantern','gem','star'];
export function MatchTogether({s,send,sending,partnerName}:GameProps){
  const v=s.view as {board:number[];level:{title:string;target:number;moves:number};moves:number;cleared:number;last:number;chain:number;yourTurn:boolean};
  const [selected,setSelected]=useState<number|null>(null);
  useEffect(()=>setSelected(null),[v.moves]);
  return <Stack gap={16}>
    <Surface tone="primarySoft"><Text variant="headline" center>{v.level.title}</Text><Text center muted>{v.cleared} / {v.level.target} tiles · {v.level.moves-v.moves} moves left</Text></Surface>
    <View style={{height:9,borderRadius:9,overflow:'hidden',backgroundColor:'#DAE8D9'}}><View style={{height:9,width:`${Math.min(100,v.cleared/v.level.target*100)}%`,backgroundColor:'#689569'}}/></View>
    <View style={{padding:8,gap:5,backgroundColor:'#4C7062',borderRadius:22}}>
      {Array.from({length:6},(_,row)=><Row key={row} gap={5}>{Array.from({length:6},(_,col)=>{
        const i=row*6+col,tile=v.board[i]!;
        return <Pressable key={i} accessibilityRole="button" accessibilityLabel={`${tileNames[tile]}, row ${row+1}, column ${col+1}`} accessibilityState={{selected:selected===i}} disabled={sending||!v.yourTurn} onPress={()=>{
          if(selected===null||selected===i){setSelected(selected===i?null:i);return;}
          if(Math.abs(selected%6-col)+Math.abs(Math.floor(selected/6)-row)!==1){setSelected(i);return;}
          void send({type:'swap',from:selected,to:i,move:v.moves});setSelected(null);
        }} style={{flex:1,aspectRatio:1,borderRadius:10,backgroundColor:tileColors[tile],borderWidth:selected===i?3:1,borderColor:selected===i?'#FFF8CF':'#FFFFFF88',alignItems:'center',justifyContent:'center'}}><Image source={matchTiles[tileNames[tile]!]} accessible={false} style={{width:'90%',height:'90%'}} resizeMode="contain" /></Pressable>;
      })}</Row>)}
    </View>
    {v.last>0?<Text center variant="headline">+{v.last} tiles {v.chain>1?`· ${v.chain} cascades!`:''}</Text>:null}
    <Text center muted>{v.yourTurn?'Select adjacent tiles to create a line of three or more.':`Waiting for ${partnerName}.`}</Text>
  </Stack>;
}
