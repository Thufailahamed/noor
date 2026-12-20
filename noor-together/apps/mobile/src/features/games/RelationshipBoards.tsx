import { games } from '@noor-together/content';
import { Button, GameCover, Row, Stack, Surface, Text, TextField } from '@noor-together/ui';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { GameProps } from './use-session';

function Scene({ id, title, subtitle }: { id: string; title: string; subtitle: string }) {
  const game = games.find(g => g.key === id)!;
  return <View style={{ borderRadius: 26, overflow: 'hidden', backgroundColor: game.art.colors[1], padding: 16 }}>
    <Row gap={14}>
      <View style={{ width: 104 }}><GameCover id={id} colors={game.art.colors} pattern={game.art.pattern} icon={game.icon} /></View>
      <View style={{ flex: 1, justifyContent: 'center', gap: 6 }}>
        <Text variant="headline" color="#FFFFFF">{title}</Text>
        <Text variant="small" color="#FFFFFF">{subtitle}</Text>
      </View>
    </Row>
  </View>;
}
function Progress({ current, total, color }: { current: number; total: number; color: string }) {
  return <Stack gap={5}>
    <Text variant="small" muted accessibilityLiveRegion="polite">{Math.min(current, total)} of {total}</Text>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {Array.from({ length: total }, (_, i) => <View key={i} style={{ flex: 1, borderRadius: 8, height: 5, backgroundColor: color, opacity: i < current ? 1 : 0.22 }} />)}
    </View>
  </Stack>;
}
function Wait({ name }: { name: string }) {
  return <Text center muted accessibilityLiveRegion="polite">Waiting for {name} to take their turn.</Text>;
}

export function MoreLikely({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { prompt: string; index: number; total: number; yourPick: string | null; partnerPick: string | null; revealed: boolean; youIndex: number };
  const choices = [{ label: 'Me', value: v.youIndex, symbol: '✦', color: '#395BA8' }, { label: partnerName, value: 1 - v.youIndex, symbol: '♡', color: '#9257A2' }, { label: 'Both of us', value: 2, symbol: '✧', color: '#95612A' }];
  return <Stack gap={18}>
    <Scene id="more-likely" title="Who would…?" subtitle="A playful peek at your everyday habits." />
    <Progress current={v.index + 1} total={v.total} color="#5B8DEF" />
    <Surface tone="primarySoft"><Text variant="headline" center>{v.prompt}?</Text></Surface>
    {!v.yourPick ? <Stack gap={10}>{choices.map(c => <Pressable key={c.value} accessibilityRole="button" accessibilityLabel={c.label} disabled={sending} onPress={() => void send({ type: 'choose', person: c.value, round: v.index })} style={{ minHeight: 68, padding: 16, borderRadius: 18, backgroundColor: c.color, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ backgroundColor: '#FFFFFF25', borderRadius: 30, width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Text color="#FFFFFF" variant="headline">{c.symbol}</Text></View><Text color="#FFFFFF" variant="headline">{c.label}</Text>
    </Pressable>)}</Stack> : <Surface><Text muted variant="small">Your vote</Text><Text variant="headline">{v.yourPick}</Text></Surface>}
    {v.revealed ? <Stack gap={12}>
      <Surface tone="accentSoft"><Text muted variant="small">{partnerName}’s vote</Text><Text variant="headline">{v.partnerPick}</Text></Surface>
      <Button label={v.index + 1 === v.total ? 'Finish together' : 'Next question'} disabled={sending} onPress={() => void send({ type: 'next', round: v.index })} />
    </Stack> : v.yourPick ? <Wait name={partnerName} /> : <Text muted center>Your votes remain sealed until you both choose.</Text>}
  </Stack>;
}

export function GuessAnswer({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { prompt: string; index: number; total: number; subject: boolean; clue: string | null; secret: string | null; guess: string | null; sealed: boolean; revealed: boolean };
  const [answer, setAnswer] = useState('');
  const [clue, setClue] = useState('');
  const [guess, setGuess] = useState('');
  return <Stack gap={18}>
    <Scene id="guess-answer" title="A little mystery" subtitle="A clue is worth a thousand guesses." />
    <Progress current={v.index + 1} total={v.total} color="#3FA7A3" />
    <Surface tone="primarySoft"><Text variant="headline">{v.prompt}</Text></Surface>
    {!v.sealed && v.subject ? <Stack gap={12}>
      <TextField label="Your secret answer" value={answer} maxLength={100} onChangeText={setAnswer} />
      <TextField label="A helpful clue" value={clue} maxLength={100} onChangeText={setClue} />
      <Button label="Seal answer" disabled={sending || !answer.trim() || clue.trim().length < 2 || answer.trim().toLowerCase() === clue.trim().toLowerCase()} onPress={() => void send({ type: 'seal', answer, clue, round: v.index })} />
    </Stack> : null}
    {!v.sealed && !v.subject ? <Wait name={partnerName} /> : null}
    {v.sealed ? <Surface><Text muted variant="caption">Clue</Text><Text variant="headline">{v.clue}</Text></Surface> : null}
    {v.sealed && !v.revealed && !v.subject ? <Stack gap={10}>
      <TextField label="Your guess" value={guess} onChangeText={setGuess} maxLength={100} />
      <Button label="Reveal the answer" disabled={sending || !guess.trim()} onPress={() => void send({ type: 'guess', text: guess, round: v.index })} />
    </Stack> : null}
    {v.sealed && !v.revealed && v.subject ? <Wait name={partnerName} /> : null}
    {v.revealed ? <Stack gap={10}>
      <Surface tone="accentSoft"><Text muted variant="caption">Answer</Text><Text variant="headline">{v.secret}</Text></Surface>
      <Surface><Text muted variant="caption">Guess</Text><Text variant="headline">{v.guess}</Text></Surface>
      <Button label="Continue together" disabled={sending} onPress={() => { setAnswer(''); setClue(''); setGuess(''); void send({ type: 'next', round: v.index }); }} />
    </Stack> : null}
  </Stack>;
}

export function OurStory({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { prompt: string; total: number; entries: { text: string; mine: boolean }[]; yourTurn: boolean };
  const [line, setLine] = useState('');
  return <Stack gap={18}>
    <Scene id="our-story" title="Our little book" subtitle="A story written by two hearts." />
    <Progress current={v.entries.length} total={v.total} color="#B07A5B" />
    <View style={{ padding: 22, borderRadius: 20, backgroundColor: '#F5E7CE', gap: 16, borderWidth: 2, borderColor: '#D8B787' }}>
      <Text variant="caption" color="#825C3C">THE BEGINNING</Text>
      <Text variant="headline" color="#49362A">{v.prompt}</Text>
      {v.entries.map((entry, i) => <View key={i} style={{ borderTopWidth: 1, borderColor: '#CFB99B', paddingTop: 12 }}>
        <Text variant="caption" color="#825C3C">{entry.mine ? 'You' : partnerName}</Text><Text color="#49362A">{entry.text}</Text>
      </View>)}
    </View>
    {v.yourTurn ? <Stack gap={8}>
      <TextField label="Write the next line" value={line} maxLength={240} onChangeText={setLine} multiline />
      <Button label="Add to our story" disabled={sending || line.trim().length < 3} onPress={() => { void send({ type: 'write', text: line, round: v.entries.length }).then(result => { if (result) setLine(''); }); }} />
    </Stack> : <Wait name={partnerName} />}
  </Stack>;
}

export function WordAssociation({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { words: string[]; total: number; yourTurn: boolean };
  const [word, setWord] = useState('');
  return <Stack gap={18}>
    <Scene id="word-association" title="Follow the thought" subtitle="Let one idea lead to another." />
    <Progress current={v.words.length - 1} total={v.total} color="#4A90D9" />
    <Surface tone="primarySoft">
      <Text variant="small" muted center>Latest inspiration</Text><Text variant="display" center>{v.words[v.words.length - 1]}</Text>
    </Surface>
    <Row wrap gap={8}>{v.words.map((w, i) => <View key={i} style={{ paddingVertical: 10, paddingHorizontal: 15, backgroundColor: i % 2 ? '#A3DFD6' : '#D3E5FF', borderRadius: 20 }}><Text color="#17445D">{w}</Text></View>)}</Row>
    {v.yourTurn ? <Stack gap={8}><TextField label="What does it make you think of?" value={word} onChangeText={setWord} maxLength={32} />
      <Button label="Add a word" disabled={sending || !/^\p{L}+(?:[-' ]\p{L}+)*$/u.test(word.trim())} onPress={() => { void send({ type: 'word', word, round: v.words.length - 1 }).then(result => { if (result) setWord(''); }); }} /></Stack> : <Wait name={partnerName} />}
  </Stack>;
}

export function SecretMessage({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { index: number; writer: boolean; encrypted: string | null; message: string | null; attempts: number; shift: number | null; revealed: boolean; solved: boolean };
  const [text, setText] = useState('');
  const [shift, setShift] = useState(1);
  const decode = (value: string) => value.replace(/[A-Z]/g, char => String.fromCharCode(65 + (char.charCodeAt(0) - 65 - shift + 26) % 26));
  return <Stack gap={18}>
    <Scene id="secret-message" title="Sealed with love" subtitle="A letter only the two of you can open." />
    <Progress current={v.index + 1} total={2} color="#6A6FD8" />
    {!v.encrypted && v.writer ? <Stack gap={12}>
      <Text>Write a short affectionate note using English letters.</Text>
      <TextField label="Your message" value={text} onChangeText={setText} multiline maxLength={100} />
      <Button label="Seal the note" disabled={sending || text.trim().length < 4 || !/^[a-zA-Z ,.?!'-]+$/.test(text) || !/[a-z]/i.test(text)} onPress={() => { void send({ type: 'write', message: text, round: v.index }).then(result => { if (result) setText(''); }); }} />
    </Stack> : null}
    {!v.encrypted && !v.writer ? <Wait name={partnerName} /> : null}
    {v.encrypted && !v.revealed ? <View style={{ padding: 24, borderRadius: 20, backgroundColor: '#E7D7F1', borderWidth: 2, borderColor: '#BA8BC8', gap: 12 }}>
      <Text center color="#69447E" variant="caption">CLASSIFIED CORRESPONDENCE</Text>
      <Text center color="#39244D" variant="headline">{v.encrypted}</Text>
      {v.writer ? <Text color="#69447E" center>Waiting for {partnerName} to decode.</Text> : <Text color="#69447E" center>{v.attempts} attempts · shift the letters backwards</Text>}
    </View> : null}
    {v.encrypted && !v.writer && !v.revealed ? <Stack gap={12}>
      <Row gap={8} wrap>{[1, 2, 3, 4, 5].map(value => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: shift === value }} onPress={() => setShift(value)} style={{ flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: shift === value ? '#6753AD' : '#E7D7F1' }}><Text color={shift === value ? '#FFFFFF' : '#39244D'}>{value}</Text></Pressable>)}</Row>
      <Surface><Text muted variant="caption">Decoded preview</Text><Text variant="headline">{decode(v.encrypted)}</Text></Surface>
      <Button label="Try this message" disabled={sending || v.attempts >= 12} onPress={() => void send({ type: 'decode', guess: decode(v.encrypted!), round: v.index })} />
      {v.shift === null ? <Button label="Get a hint" variant="outline" disabled={sending} onPress={() => void send({ type: 'hint', round: v.index })} /> : <Text center>Hint: move each letter {v.shift} places backwards.</Text>}
      <Button label="Open the note" variant="tertiary" disabled={sending} onPress={() => void send({ type: 'reveal', round: v.index })} />
    </Stack> : null}
    {v.revealed ? <Stack gap={12}>
      <Surface tone="accentSoft"><Text muted variant="small">{v.solved ? 'Decoded!' : 'Your note'}</Text><Text variant="headline" center>{v.message}</Text></Surface>
      <Button label={v.index === 0 ? 'Swap roles' : 'Finish together'} disabled={sending} onPress={() => { setShift(1); void send({ type: 'next', round: v.index }); }} />
    </Stack> : null}
  </Stack>;
}
