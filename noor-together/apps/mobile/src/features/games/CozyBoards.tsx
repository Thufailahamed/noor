import { Button, Chip, covers, Row, Stack, Surface, Text, useTheme, matchTiles, memoryArt, Icon } from '@noor-together/ui';
import { useEffect, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, View } from 'react-native';
import type { GameProps } from './use-session';

export function DateRoulette({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { idea: { title: string; detail: string; symbol: string } | null; index: number; declined: boolean; yourVote: boolean | null; total: number };
  const { reduceMotion } = useTheme();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!v.idea) return;
    spin.setValue(reduceMotion ? 1 : 0); if (reduceMotion) return; Animated.timing(spin, { toValue: 1, duration: 500, useNativeDriver: true }).start();
  }, [v.index, spin, v.idea, reduceMotion]);
  return <Stack gap={18}>
    <Image source={covers['date-roulette']} accessible={false} style={{ width: 210, height: 210, alignSelf: 'center', borderRadius: 24 }} />
    <Text variant="title" center>Let’s make a date</Text>
    <View style={{ backgroundColor: '#A94B68', padding: 24, borderRadius: 25, gap: 12 }}>
      {v.idea ? <Animated.View style={{ gap: 9, opacity: spin, transform: [{ scale: spin.interpolate({ inputRange: [0,1], outputRange: [0.96,1] }) }] }}>
        <Text center style={{ fontSize: 46 }} color="#F7D8A5">{v.idea.symbol}</Text><Text variant="headline" color="#FFFFFF" center>{v.idea.title}</Text><Text color="#FFFFFF" center>{v.idea.detail}</Text>
      </Animated.View> : <Text color="#FFFFFF" center>Spin together for an activity chosen by chance.</Text>}
    </View>
    {!v.idea || v.declined ? <Button label={v.idea ? 'Spin for another idea' : 'Spin the wheel'} disabled={sending} onPress={() => void send({ type: 'spin', index: v.index })} /> : v.yourVote !== null ? <Text center muted>Waiting for {partnerName}’s decision.</Text> : <Stack gap={8}>
      <Button label="I love this idea" disabled={sending} onPress={() => void send({ type: 'vote', index: v.index, accept: true })} />
      <Button label="Let’s try another" variant="outline" disabled={sending} onPress={() => void send({ type: 'vote', index: v.index, accept: false })} />
    </Stack>}
    <Text muted center>{Math.max(0, v.index + 1)} of {v.total} ideas explored</Text>
  </Stack>;
}
interface Furniture { id: string; label: string; width: number; height: number; cost: number; symbol: string; color: string }
interface Placement { item: string; x: number; y: number; rotated: boolean }
export function DreamHome({ s, send, sending }: GameProps) {
  const v = s.view as { challenge: { title: string; required: string[]; budget: number }; furniture: Furniture[]; placements: Placement[]; spent: number };
  const [selected, setSelected] = useState<string | null>(v.challenge.required[0]??null);
  const [rotated, setRotated] = useState(false);
  const [width, setWidth] = useState(300);
  const cell = width / 5;
  const ready = v.challenge.required.every(id => v.placements.some(p => p.item === id));
  return <Stack gap={16}>
    <Row gap={12}>
      <Image source={covers['dream-home']} accessible={false} style={{ width: 92, height: 92, borderRadius: 18 }} />
      <View style={{ flex: 1, justifyContent: 'center', gap: 4 }}><Text variant="headline">{v.challenge.title}</Text><Text muted>Budget: {v.challenge.budget - v.spent} / {v.challenge.budget} coins</Text></View>
    </Row>
    <Text variant="headline">Furniture catalog</Text>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{v.furniture.map(f => <Pressable key={f.id} accessibilityRole="button" accessibilityLabel={f.label} accessibilityState={{ selected: selected === f.id }} onPress={() => setSelected(f.id)} style={{ width: 110, minHeight: 74, padding: 10, borderRadius: 16, borderColor: selected === f.id ? '#77573A' : f.color, borderWidth: selected === f.id ? 3 : 1, backgroundColor: f.color, justifyContent: 'center' }}><Text color="#312A22">{f.symbol} {f.label}</Text><Text variant="caption" color="#312A22">{f.cost} coins · {f.width}×{f.height}</Text></Pressable>)}</ScrollView>
    {selected ? <Row wrap gap={8}><Chip label={rotated ? 'Rotated' : 'Rotate piece'} selected={rotated} onPress={() => setRotated(!rotated)} />{v.placements.some(p => p.item === selected) ? <Chip label="Remove from room" onPress={() => void send({ type: 'remove', item: selected })} /> : null}</Row> : null}
    <View onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ width: '100%', maxWidth: 340, alignSelf: 'center', height: width, borderRadius: 18, backgroundColor: '#DCC49E', overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {Array.from({ length: 25 }, (_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Place in row ${Math.floor(i/5)+1}, column ${i%5+1}`} disabled={sending || !selected} onPress={() => void send({ type: 'place', item: selected, x: i%5, y: Math.floor(i/5), rotated })} style={{ width: cell, height: cell, borderWidth: 1, borderColor: '#BCA07B', backgroundColor: i%2 ? '#EEDBBC' : '#E5CAA5' }} />)}
      </View>
      {v.placements.map(p => {
        const f = v.furniture.find(candidate => candidate.id === p.item)!;
        const w = p.rotated ? f.height : f.width, h = p.rotated ? f.width : f.height;
        return <View key={p.item} pointerEvents="none" style={{ position: 'absolute', left: p.x*cell+3, top: p.y*cell+3, width: w*cell-6, height: h*cell-6, borderRadius: 10, backgroundColor: f.color, borderWidth: 2, borderColor: '#FFFFFF88', alignItems: 'center', justifyContent: 'center' }}><Text color="#312A22" center style={{ fontSize: 24 }}>{f.symbol}</Text><Text color="#312A22" variant="caption" center>{f.label}</Text></View>;
      })}
    </View>
    <Surface tone="primarySoft"><Stack gap={5}><Text variant="headline">Required pieces</Text>{v.challenge.required.map(id => <Text key={id}>{v.placements.some(p => p.item === id) ? '✓' : '○'} {v.furniture.find(f => f.id === id)?.label}</Text>)}</Stack></Surface>
    <Text muted center>{selected ? 'Tap the room to place or move the selected piece.' : 'Choose furniture from the catalog.'}</Text>
    <Button label="Finish our design" disabled={sending || !ready} onPress={() => void send({ type: 'finish' })} />
    <Text variant="caption" muted center>This is a separate challenge room.</Text>
  </Stack>;
}

const miniArt = { moon: memoryArt['festive:crescent ornament'], leaf: matchTiles.leaf, star: matchTiles.star, flower: matchTiles.rose, gem: matchTiles.gem, shell: memoryArt['ocean:seashell'], lantern: matchTiles.lantern } as Record<string,typeof matchTiles.rose>;
const shades: Record<string, string> = { sun: '#E7B858', moon: '#A7BBDD', heart: '#D7859C', leaf: '#94B783', star: '#E3BE68', flower: '#C8A8D3', gem: '#77B6C1', shell: '#E0AF8C', lantern: '#E3B678' };
export function DailyMini({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { tiles: string[]; index: number; errors: number; yourTurn: boolean };
  return <Stack gap={18}>
    <Surface tone="primarySoft"><Text center variant="headline">Find the odd one out</Text><Text center muted>Puzzle {v.index + 1} of 3 · {v.errors} extra tries</Text></Surface>
    <View style={{ padding: 8, gap: 7, backgroundColor: '#C38E58', borderRadius: 22 }}>
      {Array.from({ length: 3 }, (_, row) => <Row gap={7} key={row}>{Array.from({ length: 3 }, (_, col) => {
        const index = row*3+col, tile = v.tiles[index]!;
        return <Pressable key={index} accessibilityRole="button" accessibilityLabel={tile} disabled={sending || !v.yourTurn} onPress={() => void send({ type: 'pick', index, round: v.index })} style={{ flex: 1, aspectRatio: 1, borderRadius: 18, backgroundColor: shades[tile], borderWidth: 2, borderColor: '#FFFFFF80', alignItems: 'center', justifyContent: 'center' }}>{miniArt[tile]?<Image source={miniArt[tile]} style={{width:'80%',height:'80%'}} accessible={false} resizeMode="contain"/>:<Icon name={tile==='sun'?'sunny':'heart'} color="#754530" size={42}/>}</Pressable>;
      })}</Row>)}
    </View>
    <Text center muted>{v.yourTurn ? 'Tap the symbol that differs from the others.' : `Waiting for ${partnerName}.`}</Text>
  </Stack>;
}
