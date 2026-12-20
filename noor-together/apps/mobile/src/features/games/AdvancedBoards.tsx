import { Button, Chip, Row, Stack, Text, useTheme, mealArt } from '@noor-together/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, View } from 'react-native';
import type { GameProps } from './use-session';

const boardThemes: Record<string, string> = { wood: '#87583D', ocean: '#28658A', blossom: '#A64D78', garden: '#346B52', moonlight: '#45466F', gold: '#957033' };
function Turn({ yours, partnerName }: { yours: boolean; partnerName: string }) {
  return <Text center accessibilityLiveRegion="polite">{yours ? 'Your turn' : `${partnerName}’s turn`}</Text>;
}
function Disc({ piece }: { piece: number }) {
  const { reduceMotion } = useTheme();
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!piece) return;
    fall.setValue(reduceMotion ? 0 : -24);
    const animation = Animated.spring(fall, { toValue: 0, stiffness: 240, damping: 20, mass: 0.6, useNativeDriver: true });
    if (!reduceMotion) animation.start();
    return () => animation.stop();
  }, [piece, fall, reduceMotion]);
  return <Animated.View style={{ transform: [{ translateY: fall }] }}>
    <Text color={piece ? '#292D38' : '#FFFFFF'}>{piece === 1 ? '●' : piece === 2 ? '◆' : '·'}</Text>
  </Animated.View>;
}
export function ConnectFour({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { board: number[]; theme: string; line: number[]; moves: number; yourTurn: boolean; yourPiece: number };
  return <Stack gap={12}>
    <Text variant="headline" center>Four in a row</Text>
    <Turn yours={v.yourTurn} partnerName={partnerName} />
    <Text center muted> Your piece {v.yourPiece === 1 ? '● Sun' : '◆ Moon'} · {v.moves} moves</Text>
    <View style={{ backgroundColor: boardThemes[v.theme] ?? boardThemes.wood, borderRadius: 24, padding: 10, gap: 6 }}>
      {Array.from({ length: 6 }, (_, row) => <View key={row} style={{ flexDirection: 'row', gap: 5 }}>
        {Array.from({ length: 7 }, (_, col) => {
          const i = row * 7 + col, piece = v.board[i];
          return <Pressable key={col} accessibilityRole="button" accessibilityLabel={`Column ${col + 1}, row ${row + 1}, ${piece === 1 ? 'sun' : piece === 2 ? 'moon' : 'empty'}`} disabled={sending || !v.yourTurn || !!v.board[col]} onPress={() => void send({ type: 'drop', column: col })} style={{ flex: 1, aspectRatio: 1, borderRadius: 50, backgroundColor: piece === 1 ? '#F8C969' : piece === 2 ? '#D5E5FF' : '#312D35', justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: v.line.includes(i) ? '#FFFFFF' : '#FFFFFF30' }}>
            <Disc piece={piece ?? 0} />
          </Pressable>;
        })}
      </View>)}
    </View>
    <Text muted center>Tap any space in a column to drop a piece. Connect four across, down or diagonally.</Text>
  </Stack>;
}
type Point = { x: number; y: number };
export function MiniGolf({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { course: { title: string; hole: Point; obstacles: { x: number; y: number; width: number; height: number }[] }; position: Point; path: Point[]; strokes: number; yourTurn: boolean };
  const [angle, setAngle] = useState(-90);
  const [power, setPower] = useState(60);
  const { reduceMotion } = useTheme();
  const ball = useRef(new Animated.ValueXY(v.position)).current;
  const [courseSize, setCourseSize] = useState({ width: 1, height: 1 });
  useEffect(() => {
    if (reduceMotion || v.path.length < 2) {
      ball.setValue(v.position);
      return;
    }
    ball.setValue(v.path[0]!);
    const points = v.path.filter((_, i) => i % 3 === 0).slice(1);
    points.push(v.position);
    const animation = Animated.sequence(points.map(point => Animated.timing(ball, { toValue: point, duration: 45, useNativeDriver: false })));
    animation.start();
    return () => animation.stop();
  }, [ball, reduceMotion, v.path, v.position]);
  return <Stack gap={12}>
    <Text variant="headline" center>{v.course.title}</Text>
    <Turn yours={v.yourTurn} partnerName={partnerName} />
    <Text center muted>{v.strokes} shared strokes</Text>
    <View onLayout={e => setCourseSize(e.nativeEvent.layout)} style={{ aspectRatio: 100 / 160, width: '100%', maxWidth: 225, alignSelf: 'center', borderRadius: 22, overflow: 'hidden', backgroundColor: '#528764', borderWidth: 6, borderColor: '#BBA37C' }}>
      {Array.from({ length: 8 }, (_, i) => <View key={i} style={{ position: 'absolute', top: `${i * 12.5}%`, height: '6.25%', width: '100%', backgroundColor: '#FFFFFF0D' }} />)}
      {v.course.obstacles.map((r, i) => <View key={i} style={{ position: 'absolute', left: `${r.x}%`, top: `${r.y / 1.6}%`, width: `${r.width}%`, height: `${r.height / 1.6}%`, borderRadius: 6, backgroundColor: '#31503D', borderWidth: 2, borderColor: '#81A878' }} />)}
      {v.path.filter((_, i) => i % 3 === 0).map((p, i) => <View key={i} pointerEvents="none" style={{ position: 'absolute', left: `${p.x}%`, top: `${p.y / 1.6}%`, width: 3, height: 3, borderRadius: 2, backgroundColor: '#DBEAB5' }} />)}
      <View accessibilityLabel="Hole" style={{ position: 'absolute', left: `${v.course.hole.x}%`, top: `${v.course.hole.y / 1.6}%`, width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: 7, backgroundColor: '#1D392F', borderWidth: 2, borderColor: '#D2E6AA' }} />
      <Animated.View accessibilityLabel="Ball" style={{ position: 'absolute', left: ball.x.interpolate({ inputRange: [0, 100], outputRange: [0, courseSize.width - 12] }), top: ball.y.interpolate({ inputRange: [0, 160], outputRange: [0, courseSize.height - 12] }), width: 16, height: 16, marginLeft: -8, marginTop: -8, borderRadius: 8, backgroundColor: '#FFF9E5', borderWidth: 2, borderColor: '#D0BC8D' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: `${v.position.x}%`, top: `${v.position.y / 1.6}%`, width: 38, height: 3, marginLeft: -19, backgroundColor: '#FDE09B', transform: [{ rotate: `${angle}deg` }, { translateX: 19 }] }} />
    </View>
    <Row gap={8} wrap><Chip label="Aim −15°" onPress={() => setAngle(a => a <= -165 ? a + 345 : a - 15)} /><Text variant="headline"> {angle}° </Text><Chip label="Aim +15°" onPress={() => setAngle(a => a >= 165 ? a - 345 : a + 15)} /></Row>
    <Row gap={8} wrap><Chip label="Aim −5°" onPress={() => setAngle(a => a <= -175 ? a + 355 : a - 5)} /><Chip label="Aim +5°" onPress={() => setAngle(a => a >= 175 ? a - 355 : a + 5)} /><Chip label="Straight ahead" onPress={() => setAngle(-90)} /></Row>
    <Row gap={8} wrap><Chip label="Power −5%" onPress={() => setPower(p => Math.max(5, p - 5))} /><Text variant="headline">{power}%</Text><Chip label="Power +5%" onPress={() => setPower(p => Math.min(100, p + 5))} /></Row>
    <Button label="Putt" disabled={!v.yourTurn || sending} onPress={() => void send({ type: 'shot', angle, power })} />
    <Text variant="caption" muted>Share the ball, alternate shots and guide it into the hole.</Text>
  </Stack>;
}
export function Cooking({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { recipe: { title: string; steps: string[] }; progress: number; options: string[]; selections: number[]; yourTurn: boolean };
  const [choice, setChoice] = useState(0);
  const dishes:Record<string,string>={'Breakfast Together':'breakfast','Homemade Pizza':'pizza','Fresh Fruit Bowl':'fruit','Cozy Tea Time':'tea','Pasta Dinner':'pasta','Cupcake Decoration':'cupcake','Family Dinner':'dinner','Iftar Meal':'iftar','Eid Dessert Table':'eid'};
  return <Stack gap={16}>
    <Text variant="headline" center>{v.recipe.title}</Text>
    <Turn yours={v.yourTurn} partnerName={partnerName} />
    <View style={{ backgroundColor: '#AC6C60', borderRadius: 24, padding: 20, alignItems: 'center' }}>
      <View style={{ backgroundColor: '#F5E3C9', width: 148, height: 148, borderRadius: 74, borderWidth: 8, borderColor: '#E5AD85', justifyContent: 'center', alignItems: 'center' }}>
        <Image source={mealArt[dishes[v.recipe.title]??'breakfast']} accessible={false} resizeMode="contain" style={{width:140,height:140,opacity:0.45+v.progress*0.18}}/>
      </View>
      <Text color="#FFFFFF" center>{v.progress} of 4 tasks prepared</Text>
    </View>
    {v.recipe.steps.map((step, i) => <View key={step} style={{ flexDirection: 'row', gap: 8, opacity: i > v.progress ? 0.5 : 1 }}>
      <Text color={i < v.progress ? '#579064' : undefined}>{i < v.progress ? '✓' : i + 1 + '.'}</Text><Text>{step}</Text>
    </View>)}
    <Text variant="headline">{v.recipe.steps[v.progress]}</Text>
    <Row gap={8} wrap>{v.options.map((option, i) => <Chip key={option} label={option} selected={choice === i} onPress={() => setChoice(i)} />)}</Row>
    <Button label="Prepare together" disabled={!v.yourTurn || sending} onPress={() => void send({ type: 'prepare', step: v.progress, choice })} />
    <Text muted center>Take turns in your virtual kitchen. Play at your own pace.</Text>
  </Stack>;
}
