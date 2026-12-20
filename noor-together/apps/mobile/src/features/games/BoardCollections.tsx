import { Button, Chip, covers, GameCover, Row, Stack, Surface, Text } from '@noor-together/ui';
import { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import Svg, { ClipPath, Defs, Image as SvgImage, Path } from 'react-native-svg';
import type { GameProps } from './use-session';

export function Bingo({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { prompts: string[]; marked: number[]; pending: number | null; yourTurn: boolean };
  return <Stack gap={16}>
    <Surface tone="primarySoft"><Text center variant="headline">Little moments, big memories</Text><Text center muted>Find a line of three things you have done together.</Text></Surface>
    <View style={{ backgroundColor: '#396F66', borderRadius: 22, padding: 8, gap: 6 }}>
      {Array.from({ length: 3 }, (_, row) => <Row key={row} gap={6}>{Array.from({ length: 3 }, (_, col) => {
        const index = row * 3 + col, marked = !!v.marked[index], pending = v.pending === index;
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={v.prompts[index]} accessibilityState={{ selected: marked || pending }} disabled={sending || !v.yourTurn || marked || v.pending !== null} onPress={() => void send({ type: 'nominate', index })} style={{ flex: 1, minHeight: 100, padding: 6, borderRadius: 14, borderWidth: 2, borderColor: pending ? '#F4D38C' : '#FFFFFF35', backgroundColor: marked ? '#CDE4B4' : '#F7ECD4', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
          <Text color="#32554A" variant="headline" center>{marked ? '✓' : pending ? '✦' : '◇'}</Text><Text color="#32554A" variant="small" center>{v.prompts[index]}</Text>
        </Pressable>;
      })}</Row>)}
    </View>
    {v.pending !== null && v.yourTurn ? <Surface tone="accentSoft"><Stack gap={8}>
      <Text variant="headline">{v.prompts[v.pending]}</Text><Text muted>Do you both remember this moment?</Text>
      <Button label="Yes, mark it" disabled={sending} onPress={() => void send({ type: 'confirm', index: v.pending, agree: true })} />
      <Button label="Choose something else" variant="outline" disabled={sending} onPress={() => void send({ type: 'confirm', index: v.pending, agree: false })} />
    </Stack></Surface> : <Text center muted>{v.yourTurn ? 'Tap a memory to nominate it.' : `Waiting for ${partnerName}.`}</Text>}
  </Stack>;
}

type JigsawState = { columns: number; rows: number; tray: number[]; rotations: number[]; placed: boolean[] };
type PuzzleView = { size: number; tiles: number[]; moves: number; image: number; yourTurn: boolean; jigsaw?: JigsawState };
export function CouplesPuzzle(props: GameProps) {
  return (props.s.view as PuzzleView).jigsaw ? <JigsawPuzzle {...props} /> : <SwapPuzzle {...props} />;
}
function SwapPuzzle({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as PuzzleView;
  const [selected, setSelected] = useState<number | null>(null);
  const { width } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const boardWidth = measuredWidth || Math.min(360, width - 44);
  const side = boardWidth / v.size;
  const source = covers[['puzzle-scene', 'dream-home', 'cooking-together'][v.image]!]!;
  return <Stack gap={16}>
    <Row gap={14}><Image source={source} style={{ width: 100, height: 100, borderRadius: 18 }} accessible accessibilityLabel="Completed puzzle reference" />
      <View style={{ flex: 1, justifyContent: 'center', gap: 4 }}><Text variant="headline">Piece by piece</Text><Text muted>{v.moves} swaps · {v.tiles.filter((tile, i) => tile === i).length} of {v.tiles.length} positioned</Text></View></Row>
    <View onLayout={e => setMeasuredWidth(e.nativeEvent.layout.width)} style={{ width: '100%', maxWidth: 360, alignSelf: 'center', height: boardWidth, flexDirection: 'row', flexWrap: 'wrap', borderRadius: 12, overflow: 'hidden', backgroundColor: '#D9B78D' }}>
      {v.tiles.map((tile, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Tile ${tile + 1}, position ${i + 1}`} accessibilityState={{ selected: selected === i }} disabled={sending || !v.yourTurn} onPress={() => {
        if (selected === null || selected === i) { setSelected(selected === i ? null : i); return; }
        void send({ type: 'swap', first: selected, second: i }); setSelected(null);
      }} style={{ width: side, height: side, overflow: 'hidden' }}>
        <Image source={source} accessible={false} style={{ position: 'absolute', width: boardWidth, height: boardWidth, left: -(tile % v.size) * side, top: -Math.floor(tile / v.size) * side }} />
        <View style={{ position: 'absolute', inset: 0, borderWidth: selected === i ? 4 : 1, borderColor: selected === i ? '#FFD678' : '#FFFFFF80', backgroundColor: selected === i ? '#FFD67825' : 'transparent' }} />
      </Pressable>)}
    </View>
    <Text center accessibilityLiveRegion="polite">{v.yourTurn ? selected === null ? 'Select a piece to move.' : 'Now choose its new position.' : `Waiting for ${partnerName} to swap pieces.`}</Text>
  </Stack>;
}
// Complementary tabs and recesses form a continuous image when adjacent pieces snap home.
function piecePath(index: number, columns: number, rows: number, width: number, height: number) {
  const x = index % columns, y = Math.floor(index / columns);
  const tab = Math.min(width, height) * 0.19;
  const top = y === 0 ? `H ${width}` : `H ${width*.32} C ${width*.42} 0 ${width*.32} ${tab} ${width*.5} ${tab} C ${width*.68} ${tab} ${width*.58} 0 ${width*.68} 0 H ${width}`;
  const right = x === columns-1 ? `V ${height}` : `V ${height*.32} C ${width} ${height*.42} ${width+tab} ${height*.32} ${width+tab} ${height*.5} C ${width+tab} ${height*.68} ${width} ${height*.58} ${width} ${height*.68} V ${height}`;
  const bottom = y === rows-1 ? 'H 0' : `H ${width*.68} C ${width*.58} ${height} ${width*.68} ${height+tab} ${width*.5} ${height+tab} C ${width*.32} ${height+tab} ${width*.42} ${height} ${width*.32} ${height} H 0`;
  const left = x === 0 ? 'V 0' : `V ${height*.68} C 0 ${height*.58} ${tab} ${height*.68} ${tab} ${height*.5} C ${tab} ${height*.32} 0 ${height*.42} 0 ${height*.32} V 0`;
  return `M 0 0 ${top} ${right} ${bottom} ${left} Z`;
}
function PuzzlePiece({ index, columns, rows, size, source, rotation = 0, uid }: { index: number; columns: number; rows: number; size: number; source: number; rotation?: number; uid: string }) {
  const width = size, height = size * columns / rows;
  const margin = Math.min(width, height) * 0.21, path = piecePath(index,columns,rows,width,height);
  return <View pointerEvents="none" style={{ width: width+margin*2, height: height+margin*2, transform:[{rotate:`${rotation*90}deg`}] }}>
    <Svg width={width+margin*2} height={height+margin*2} viewBox={`${-margin} ${-margin} ${width+margin*2} ${height+margin*2}`}>
      <Defs><ClipPath id={uid}><Path d={path}/></ClipPath></Defs>
      <SvgImage href={source} x={-(index%columns)*width} y={-Math.floor(index/columns)*height} width={width*columns} height={height*rows} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${uid})`}/>
      <Path d={path} stroke="#F7E5C4" strokeWidth={0.8} fill="none"/>
    </Svg>
  </View>;
}

function JigsawPuzzle({s,send,sending}:GameProps) {
  const v=s.view as PuzzleView;
  const j=v.jigsaw!;
  const [selected,setSelected]=useState<number|null>(null);
  const [edges,setEdges]=useState(false);
  const [sorted,setSorted]=useState(false);
  const [preview,setPreview]=useState(false);
  const [hint,setHint]=useState(false);
  const [zoom,setZoom]=useState(1);
  const {width}=useWindowDimensions();
  const source=covers[['puzzle-scene','dream-home','cooking-together'][v.image]!]! as number;
  const boardSize=Math.max(240,Math.min(320,width-40))*zoom;
  const cellWidth=boardSize/j.columns,cellHeight=boardSize/j.rows;
  const count=j.placed.filter(Boolean).length;
  const isEdge=(piece:number)=>piece%j.columns===0||piece%j.columns===j.columns-1||Math.floor(piece/j.columns)===0||Math.floor(piece/j.columns)===j.rows-1;
  const tray=j.tray.filter(p=>!j.placed[p]&&(!edges||isEdge(p)));
  if(sorted)tray.sort((a,b)=>Number(isEdge(b))-Number(isEdge(a))||a-b);
  useEffect(()=>{if(selected!==null&&j.placed[selected]){setSelected(null);setHint(false);}},[j.placed,selected]);
  return <Stack gap={14}>
    <Row gap={12}><Image source={source} accessible accessibilityLabel="Completed picture reference" style={{width:62,height:62,borderRadius:12}}/><View style={{flex:1,justifyContent:"center"}}><Text variant="headline">Piece by piece</Text><Text muted>{count} of {j.placed.length} pieces placed</Text></View></Row>
    <View style={{height:7,backgroundColor:'#E0D4BA',borderRadius:5,overflow:'hidden'}}><View style={{height:7,width:`${100*count/j.placed.length}%`,backgroundColor:'#69947E'}}/></View>
    <Row wrap gap={6}><Chip label={preview?'Hide preview':'Preview'} selected={preview} onPress={()=>setPreview(p=>!p)}/><Chip label="− Zoom" onPress={()=>setZoom(z=>Math.max(1,z-.4))}/><Chip label="+ Zoom" onPress={()=>setZoom(z=>Math.min(2.6,z+.4))}/><Chip label="Hint" selected={hint} onPress={()=>setHint(h=>!h)}/></Row>
    {preview?<Image source={source} accessible accessibilityLabel="Completed picture reference" style={{width:160,height:160,alignSelf:'center',borderRadius:16}}/>:null}
    <Row gap={8} wrap><Chip label="Edges only" selected={edges} onPress={()=>setEdges(v=>!v)}/><Chip label="Sort by edge" selected={sorted} onPress={()=>setSorted(v=>!v)}/></Row>
    <Text variant="small" muted>Piece tray</Text>
    <FlatList horizontal data={tray} keyExtractor={piece=>String(piece)} initialNumToRender={5} windowSize={5} contentContainerStyle={{gap:10,padding:6}} renderItem={({item:piece})=><Pressable accessibilityRole="button" accessibilityLabel={`Tray piece ${j.tray.indexOf(piece)+1}, rotation ${j.rotations[piece]!*90} degrees`} accessibilityState={{selected:piece===selected}} disabled={sending} onPress={()=>{setSelected(piece);setHint(false);}} style={{width:85,height:88,borderRadius:15,borderWidth:2,borderColor:piece===selected?'#D4AD62':'#C2AB8D',backgroundColor:'#E9D9BF',alignItems:'center',justifyContent:'center',overflow:'hidden'}}><PuzzlePiece index={piece} columns={j.columns} rows={j.rows} size={40} source={source} rotation={j.rotations[piece]} uid={`tray${piece}`}/></Pressable>}/>
    {selected!==null?<Button label="Rotate selected piece" variant="outline" disabled={sending} onPress={()=>void send({type:'rotate',piece:selected,orientation:j.rotations[selected]})}/>:null}
    <ScrollView horizontal showsHorizontalScrollIndicator={zoom>1} contentContainerStyle={{padding:3,flexGrow:1,justifyContent:zoom===1?"center":"flex-start"}}>
      <View style={{width:boardSize,height:boardSize,backgroundColor:'#D5C2A5',borderRadius:13,overflow:'hidden'}}>
        <Image source={source} accessible={false} style={{position:'absolute',width:boardSize,height:boardSize,opacity:preview?.18:0}}/>
        {j.placed.map((placed,i)=><Pressable key={i} accessibilityRole="button" accessibilityLabel={`Puzzle slot ${i+1}${placed?', placed':''}`} disabled={sending||placed||selected===null} onPress={()=>{if(selected!==null)void send({type:'place',piece:selected,slot:i}).then(result=>{if(result){setSelected(null);setHint(false);}});}} style={{position:'absolute',left:i%j.columns*cellWidth,top:Math.floor(i/j.columns)*cellHeight,width:cellWidth,height:cellHeight,borderWidth:placed?0:0.75,borderColor:'#B59B78',backgroundColor:hint&&selected===i?'#F5DA88':'transparent'}}>
          {placed?<View pointerEvents="none" style={{position:'absolute',left:-Math.min(cellWidth,cellHeight)*.21,top:-Math.min(cellWidth,cellHeight)*.21,zIndex:2}}><PuzzlePiece index={i} columns={j.columns} rows={j.rows} size={cellWidth} source={source} uid={`board${i}`}/></View>:null}
        </Pressable>)}
      </View>
    </ScrollView>
    <Text center muted>{selected===null?'Choose a piece from the tray.':'Rotate your piece and tap the matching slot. Both partners can place pieces.'}</Text>
  </Stack>;
}

export function TicTacToe({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { board: number[]; theme: string; line: number[]; round: number; series: number; over: boolean; yourPiece: number; yourTurn: boolean; wins: number[] };
  const symbols = v.theme === 'moon' ? ['','☀','☾'] : v.theme === 'classic' ? ['','×','○'] : ['','✿','❋'];
  return <Stack gap={18}>
    <Row gap={12}><View style={{ width: 86 }}><GameCover id="tic-tac-toe" icon="grid" colors={['#DCA2B6','#8F5E91']} pattern="rings" /></View>
      <View style={{ flex: 1, justifyContent: 'center', gap: 4 }}><Text variant="headline">Three in a row</Text><Text muted>Round {v.round + 1} of {v.series} · Your piece {symbols[v.yourPiece]}</Text></View></Row>
    <Row gap={12}><Surface tone="primarySoft" style={{ flex: 1 }}><Text center muted>You</Text><Text variant="title" center>{v.wins[v.yourPiece - 1]}</Text></Surface>
      <Surface tone="accentSoft" style={{ flex: 1 }}><Text center muted>{partnerName}</Text><Text variant="title" center>{v.wins[2 - v.yourPiece]}</Text></Surface></Row>
    <View style={{ padding: 10, borderRadius: 24, backgroundColor: '#93617C', gap: 8 }}>
      {Array.from({ length: 3 }, (_, row) => <Row key={row} gap={8}>{Array.from({ length: 3 }, (_, col) => {
        const index = row * 3 + col, piece = v.board[index]!;
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={`Square ${index + 1}, ${piece ? symbols[piece] : 'empty'}`} disabled={sending || !v.yourTurn || !!piece} onPress={() => void send({ type: 'place', index, round: v.round })} style={{ flex: 1, aspectRatio: 1, borderRadius: 16, borderWidth: 2, borderColor: v.line.includes(index) ? '#E6BA59' : '#C994A9', backgroundColor: v.line.includes(index) ? '#F7E2A5' : '#F9E9DF', alignItems: 'center', justifyContent: 'center' }}>
          <Text color={piece === 1 ? '#C04E74' : '#347C74'} style={{ fontSize: 46 }}>{symbols[piece]}</Text>
        </Pressable>;
      })}</Row>)}
    </View>
    {v.over ? <Stack gap={10}><Text variant="headline" center>{v.line.length ? 'Three in a row!' : 'A draw!'}</Text><Button label="Continue series" disabled={sending} onPress={() => void send({ type: 'next', round: v.round })} /></Stack> : <Text center muted>{v.yourTurn ? 'Choose an empty square.' : `${partnerName}’s turn`}</Text>}
  </Stack>;
}
