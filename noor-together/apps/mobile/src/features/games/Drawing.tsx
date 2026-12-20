import { space, radius } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import type { DrawingStrokeDto } from '@noor-together/types';
import { Button, Chip, Row, Stack, Surface, Text, TextField, useScrollLock, useTheme } from '@noor-together/ui';
import { useEffect, useRef, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Svg, { Path } from 'react-native-svg';
import { CANVAS, PALETTE, PALETTE_NAMES, StrokeBatcher, toPath, WIDTHS } from './stroke-batcher';
import type { GameProps } from './use-session';

interface Round { index: number; drawer: string; guesser: string; status: 'draw' | 'solved' | 'gaveup'; hints: number; prompt: string | null; mask: string | null; guesses: { text: string; ok: boolean }[]; strokes: DrawingStrokeDto[]; canUndo: boolean; canRedo: boolean; background?: 'paper' | 'cream' | 'blue' | 'rose' }
interface DrawView { current: number; total: number; rounds: Round[] }
const backgrounds = { paper: '#FFFDF8', cream: '#F7E7C8', blue: '#E6F0FC', rose: '#FCE5E8' };

function shapePoints(shape:'free'|'line'|'rectangle'|'circle',start:{x:number;y:number},end:{x:number;y:number}){
  const clamp=(v:number)=>Math.max(0,Math.min(CANVAS,Math.round(v)));
  if(shape==='line'||shape==='free')return [start.x,start.y,end.x,end.y].map(clamp);
  if(shape==='rectangle')return [start.x,start.y,end.x,start.y,end.x,end.y,start.x,end.y,start.x,start.y].map(clamp);
  const cx=(start.x+end.x)/2,cy=(start.y+end.y)/2,rx=Math.abs(end.x-start.x)/2,ry=Math.abs(end.y-start.y)/2;
  return Array.from({length:33},(_,i)=>[clamp(cx+rx*Math.cos(i*Math.PI/16)),clamp(cy+ry*Math.sin(i*Math.PI/16))]).flat();
}

export function Canvas({ strokes, size, background = 'paper', children }: { strokes: DrawingStrokeDto[]; size: number; background?: keyof typeof backgrounds; children?: React.ReactNode }) {
  const BG=backgrounds[background];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={t('gamesUi.drCanvas')} style={{ width: size, height: size, backgroundColor: BG, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: '#E7DFD0' }}>
      <Svg width={size} height={size} pointerEvents="none">
        {strokes.map((st) => (
          <Path key={st.id} d={toPath(st.pts, size)} fill="none" stroke={st.tool === 'eraser' ? BG : PALETTE[st.color] ?? '#000'}
            strokeWidth={(WIDTHS[st.tool][st.size - 1] ?? 4) * (size / 380)} strokeLinecap="round" strokeLinejoin="round" />
        ))}
      </Svg>
      {children}
    </View>
  );
}

function Drawer({ r, send, size }: { r: Round; send: GameProps['send']; size: number }) {
  const { colors } = useTheme();
  const lockScroll = useScrollLock();
  const [tool, setTool] = useState<'pen' | 'brush' | 'eraser'>('pen');
  const [color, setColor] = useState(0);
  const [width, setWidth] = useState(2);
  const [shape,setShape]=useState<'free'|'rectangle'|'circle'|'line'>('free');
  const shapeStart=useRef<{x:number;y:number}|null>(null);
  const shapeEnd=useRef<{x:number;y:number}|null>(null);
  const frozen=useRef({tool,color,width,shape});
  const [live, setLive] = useState<DrawingStrokeDto | null>(null);
  const batcher = useRef<StrokeBatcher | null>(null);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const style = useRef({ tool, color, width });
  style.current = { tool, color, width };
  useEffect(() => () => { if (timer.current) clearInterval(timer.current); }, []);

  // Batches are sent one after another: the server extends a stroke only when it is the latest one.
  const flush = (final: boolean) => {
    const b = batcher.current;
    const pts = b?.take(final);
    if (!b || !pts) return;
    const { tool: tl, color: c, width: w } = frozen.current;
    queue.current = queue.current.then(() => send({ type: 'stroke', round:r.index, id: b.id, tool: tl, color: c, size: w, pts }));
  };
  const point = (px: number, py: number) => [(px / size) * CANVAS, (py / size) * CANVAS] as const;
  const start = (px: number, py: number) => {
    lockScroll(true);
    frozen.current={...style.current,shape};
    const id = `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
    const b = new StrokeBatcher(id);
    batcher.current = b;
    const [x, y] = point(px, py);
    shapeStart.current={x,y};shapeEnd.current={x,y};
    if(shape==='free')b.add(x, y);
    setLive({ id, tool: style.current.tool, color: style.current.color, size: style.current.width, pts: [Math.round(x), Math.round(y)] });
    if(shape==='free')timer.current = setInterval(() => flush(false), 350);
  };
  const move = (px: number, py: number) => {
    const b = batcher.current;
    if (!b) return;
    const [x, y] = point(px, py);
    if(frozen.current.shape!=='free'&&shapeStart.current){
      shapeEnd.current={x,y};
      setLive(l=>l?{...l,pts:shapePoints(frozen.current.shape,shapeStart.current!,{x,y})}:l);
      return;
    }
    const full = b.add(x, y);
    setLive((l) => (l ? { ...l, pts: [...l.pts, Math.round(x), Math.round(y)] } : l));
    if (full) flush(false);
  };
  const end = () => {
    lockScroll(false);
    if (timer.current) clearInterval(timer.current);
    if(frozen.current.shape !== 'free' && shapeStart.current && shapeEnd.current && batcher.current){
      const pts=shapePoints(frozen.current.shape,shapeStart.current,shapeEnd.current);
      const b=batcher.current;const f=frozen.current;
      queue.current=queue.current.then(()=>send({type:'stroke',round:r.index,id:b.id,tool:f.tool,color:f.color,size:f.width,pts}));
    }else flush(true);
    shapeStart.current=null;shapeEnd.current=null;
    queue.current.then(() => setLive(null));
    batcher.current = null;
  };
  // A native pan recognizer wins over the page's scroll view, so drawing never scrolls the screen.
  const pan = Gesture.Pan().minDistance(0).runOnJS(true).maxPointers(1)
    .onBegin((e) => start(e.x, e.y)).onUpdate((e) => move(e.x, e.y)).onFinalize(() => end());
  const shown = [...r.strokes.filter((s) => s.id !== live?.id), ...(live ? [live] : [])];
  return (
    <Stack gap={space.md}>
      <Text variant="small" muted>{t('gamesUi.drCanvasHint')}</Text>
      <View style={{ alignSelf: 'center' }}>
        <Canvas strokes={shown} size={size} background={r.background}>
          <GestureDetector gesture={pan}><View style={{ position: 'absolute', inset: 0 }} /></GestureDetector>
        </Canvas>
      </View>
      <Row gap={space.xs} wrap>
        {(['pen', 'brush', 'eraser'] as const).map((k) => <Chip key={k} label={t(`gamesUi.dr${k[0]!.toUpperCase()}${k.slice(1)}`)} selected={tool === k} onPress={() => setTool(k)} />)}
      </Row>
      <Row gap={space.xs} wrap>{(['free','line','rectangle','circle'] as const).map(k=><Chip key={k} label={k==='free'?'Freehand':k[0]!.toUpperCase()+k.slice(1)} selected={shape===k} onPress={()=>setShape(k)}/>)}</Row>
      {!r.strokes.length&&!live?<Row gap={space.xs} wrap>{(Object.keys(backgrounds) as (keyof typeof backgrounds)[]).map(bg=><Chip key={bg} label={bg} selected={(r.background??'paper')===bg} onPress={()=>void send({type:'background',round:r.index,background:bg})}/>)}</Row>:null}
      <Row gap={space.xs} wrap>
        {PALETTE.map((hex, i) => (
          <Pressable key={hex} accessibilityRole="button" accessibilityState={{ selected: color === i }} accessibilityLabel={`${t('gamesUi.drColor', { n: PALETTE_NAMES[i]! })}`}
            onPress={() => { setColor(i); if (tool === 'eraser') setTool('pen'); }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: hex, borderWidth: color === i ? 3 : 1, borderColor: color === i ? colors.primary : colors.border }} />
          </Pressable>
        ))}
      </Row>
      <Row gap={space.xs} wrap>
        {[1, 2, 3, 4, 5].map((n) => <Chip key={n} label={t('gamesUi.drSize', { n })} selected={width === n} onPress={() => setWidth(n)} />)}
      </Row>
      <Row gap={space.xs} wrap>
        <Button size="md" variant="secondary" label={t('gamesUi.drUndo')} icon="arrow-undo-outline" disabled={!r.canUndo} onPress={() => {queue.current=queue.current.then(()=>send({ type: 'undo' }));}} />
        <Button size="md" variant="secondary" label={t('gamesUi.drRedo')} icon="arrow-redo-outline" disabled={!r.canRedo} onPress={() => {queue.current=queue.current.then(()=>send({ type: 'redo' }));}} />
        <Button size="md" variant="outline" label={t('gamesUi.drClear')} icon="trash-outline" onPress={() => {queue.current=queue.current.then(()=>send({ type: 'clear' }));}} />
      </Row>
      <Row gap={space.xs} wrap>
        <Button size="md" variant="tertiary" label={t('gamesUi.drHint')} icon="bulb-outline" onPress={() => send({ type: 'hint' })} />
        <Button size="md" variant="tertiary" label={t('gamesUi.drSkip')} icon="play-skip-forward-outline" onPress={() => send({ type: 'giveup' })} />
      </Row>
      {r.guesses.length ? (
        <Stack gap={space.xs}>
          {r.guesses.map((g, i) => (
            <Row key={i} gap={space.sm}>
              <Text style={{ flex: 1 }}>{g.text}</Text>
              {!g.ok ? <Button size="sm" variant="secondary" label={t('gamesUi.drAccept')} onPress={() => send({ type: 'accept', guess: i })} /> : null}
            </Row>
          ))}
        </Stack>
      ) : null}
    </Stack>
  );
}

export function Drawing({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as DrawView;
  const r = v.rounds[v.current]!;
  const { width } = useWindowDimensions();
  const size = Math.min(width - space.lg * 2, 380);
  const [guess, setGuess] = useState('');
  const isDrawer = r.drawer === s.me;
  if (r.status !== 'draw') {
    return (
      <Stack gap={space.md}>
        <View style={{ alignSelf: 'center' }}><Canvas strokes={r.strokes} size={size} background={r.background} /></View>
        <Text variant="headline" accessibilityLiveRegion="polite">{r.status === 'solved' ? t('gamesUi.drSolved') : t('gamesUi.drSkipped')}</Text>
        <Text>{t('gamesUi.drWordWas', { word: r.prompt ?? '' })}</Text>
        <Button label={v.current + 1 >= v.total ? t('gamesUi.continue') : t('gamesUi.next')} disabled={sending} onPress={() => send({ type: 'next', round: r.index })} />
      </Stack>
    );
  }
  return (
    <Stack gap={space.md}>
      <Text variant="small" muted>{v.current + 1} / {v.total}</Text>
      {isDrawer ? <Surface tone="primarySoft"><Text variant="headline">{t('gamesUi.drYouDraw', { word: r.prompt ?? '' })}</Text></Surface> : (
        <Surface tone="primarySoft"><Text variant="small" muted>{t('gamesUi.drGuessWord')}</Text><Text variant="headline" accessibilityLabel={`${r.mask?.replace(/_/g, ' blank ')}`}>{r.mask}</Text></Surface>
      )}
      {isDrawer ? <Drawer r={r} send={send} size={size} /> : (
        <Stack gap={space.md}>
          <View style={{ alignSelf: 'center' }}><Canvas strokes={r.strokes} size={size} background={r.background} /></View>
          {!r.strokes.length ? <Text muted accessibilityLiveRegion="polite">{t('gamesUi.drWaitStrokes', { name: partnerName })}</Text> : null}
          <Text variant="small" muted>{t('gamesUi.drA11y')}</Text>
          <TextField label={t('gamesUi.drGuessPlaceholder')} value={guess} onChangeText={setGuess} maxLength={60} autoCorrect={false} onSubmitEditing={() => guess.trim() && send({ type: 'guess', text: guess.trim() }).then(() => setGuess(''))} />
          <Button label={t('gamesUi.send')} disabled={!guess.trim() || sending || !r.strokes.length} onPress={() => send({ type: 'guess', text: guess.trim() }).then(() => setGuess(''))} />
          {r.guesses.map((g, i) => <Text key={i} muted>{g.text}</Text>)}
        </Stack>
      )}
    </Stack>
  );
}
