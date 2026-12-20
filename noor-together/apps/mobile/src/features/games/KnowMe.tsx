import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, Stack, Surface, Text, TextField } from '@noor-together/ui';
import { useState } from 'react';
import type { GameProps } from './use-session';

type Ans = { choice: number } | { text: string } | null;
interface Round { index: number; prompt: string; choices: string[]; subject: string; guesser: string; phase: 'answer' | 'guess' | 'confirm' | 'reveal'; discussion: string | null; answer: Ans; answered: boolean; guess: Ans; correct: boolean | null }
interface View { current: number; total: number; allowCustom: boolean; rounds: Round[] }

const show = (a: Ans, choices: string[]) => (!a ? '—' : 'choice' in a ? choices[a.choice] ?? '—' : a.text);

export function KnowMe({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as View;
  const r = v.rounds[v.current]!;
  const mine = (user: string) => user === s.me;
  const [text, setText] = useState('');
  const submit = (type: 'answer' | 'guess', body: { choice: number } | { text: string }) => { setText(''); return send({ type, ...body }); };
  const pickers = (type: 'answer' | 'guess') => (
    <Stack gap={space.sm}>
      <Text variant="small" muted>{t('gamesUi.pickOne')}</Text>
      {r.choices.map((c, i) => <Button key={c} label={c} variant="outline" disabled={sending} onPress={() => submit(type, { choice: i })} />)}
      {v.allowCustom ? (
        <>
          <TextField label={t('gamesUi.typeOwn')} value={text} onChangeText={setText} maxLength={120} />
          <Button label={t('gamesUi.send')} variant="secondary" disabled={!text.trim() || sending} onPress={() => submit(type, { text: text.trim() })} />
        </>
      ) : null}
    </Stack>
  );
  const other = partnerName;
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted accessibilityLiveRegion="polite">{v.current + 1} / {v.total}</Text>
      <Surface tone="primarySoft"><Text variant="headline">{r.prompt}</Text></Surface>
      {r.phase === 'answer' ? (mine(r.subject) ? <><Text>{t('gamesUi.kmAnswer')}</Text>{pickers('answer')}</> : <Text muted accessibilityLiveRegion="polite">{t('gamesUi.kmWaitAnswer', { name: other })}</Text>) : null}
      {r.phase === 'guess' ? (mine(r.guesser) ? <><Text>{t('gamesUi.kmGuess', { name: other })}</Text>{pickers('guess')}</> : <Text muted accessibilityLiveRegion="polite">{t('gamesUi.kmWaitGuess', { name: other })}</Text>) : null}
      {r.phase === 'confirm' || r.phase === 'reveal' ? (
        <Stack gap={space.sm}>
          <Surface><Text variant="small" muted>{t('gamesUi.kmYouChose', { name: mine(r.subject) ? t('common.you') : other })}</Text><Text variant="headline">{show(r.answer, r.choices)}</Text></Surface>
          <Surface><Text variant="small" muted>{t('gamesUi.kmGuessed', { name: mine(r.guesser) ? t('common.you') : other })}</Text><Text variant="headline">{show(r.guess, r.choices)}</Text></Surface>
        </Stack>
      ) : null}
      {r.phase === 'confirm' ? (mine(r.subject) ? (
        <Stack gap={space.sm}><Text>{t('gamesUi.kmConfirm', { name: other })}</Text>
          <Button label={t('gamesUi.kmSame')} disabled={sending} onPress={() => send({ type: 'confirm', match: true })} />
          <Button label={t('gamesUi.kmNotSame')} variant="outline" disabled={sending} onPress={() => send({ type: 'confirm', match: false })} /></Stack>
      ) : <Text muted>{t('gamesUi.kmWaitConfirm', { name: other })}</Text>) : null}
      {r.phase === 'reveal' ? (
        <Stack gap={space.sm}>
          <Text variant="headline" accessibilityLiveRegion="polite">{r.correct ? t('gamesUi.kmMatch') : t('gamesUi.kmMiss')}</Text>
          {r.discussion ? <Text muted>{r.discussion}</Text> : null}
          <Button label={v.current + 1 >= v.total ? t('gamesUi.continue') : t('gamesUi.next')} disabled={sending} onPress={() => send({ type: 'next', round: r.index })} />
        </Stack>
      ) : null}
    </Stack>
  );
}
