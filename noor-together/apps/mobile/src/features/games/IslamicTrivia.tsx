import { Button, covers, Stack, Surface, Text } from '@noor-together/ui';
import { Image, Linking } from 'react-native';
import type { GameProps } from './use-session';

export function IslamicTrivia({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as { index: number; total: number; prompt: string; answers: string[]; yours: number | null; partner: number | null; revealed: boolean; correct: string | null; reference: string | null; url: string | null };
  return <Stack gap={16}>
    <Image source={covers['islamic-trivia']} accessible={false} style={{ width: 150, height: 150, borderRadius: 22, alignSelf: 'center' }} />
    <Text center variant="headline">Little discoveries</Text>
    <Text center muted>Question {v.index + 1} of {v.total}</Text>
    <Surface tone="primarySoft"><Text variant="headline">{v.prompt}</Text></Surface>
    {!v.revealed && v.yours === null ? <Stack gap={8}>{v.answers.map((answer, choice) => <Button key={answer} label={answer} variant="outline" disabled={sending} onPress={() => void send({ type: 'answer', choice, round: v.index })} />)}</Stack> : null}
    {!v.revealed && v.yours !== null ? <Surface><Text muted>Waiting for {partnerName}.</Text><Text>{v.answers[v.yours]}</Text></Surface> : null}
    {v.revealed ? <Stack gap={10}>
      <Surface tone="accentSoft"><Stack gap={6}><Text muted>Answer</Text><Text variant="headline">{v.correct}</Text><Text variant="small">Reference: {v.reference}</Text></Stack></Surface>
      {v.url ? <Button label="Read the verse" variant="outline" onPress={() => void Linking.openURL(v.url!)} /> : null}
      <Button label="Continue learning" disabled={sending} onPress={() => void send({ type: 'next', round: v.index })} />
    </Stack> : null}
  </Stack>;
}
