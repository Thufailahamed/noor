import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, Stack, Surface, Text } from '@noor-together/ui';
import type { GameProps } from './use-session';

interface Round { index: number; a: string; b: string; discussion: string | null; revealed: boolean; yourPick: 'a' | 'b' | null; partnerAnswered: boolean; partnerPick: 'a' | 'b' | null; matched: boolean | null }
interface View { current: number; total: number; rounds: Round[] }

export function WouldYouRather({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as View;
  const r = v.rounds[v.current]!;
  const label = (side: 'a' | 'b' | null) => (side ? r[side] : '—');
  return (
    <Stack gap={space.lg}>
      <Text variant="small" muted>{v.current + 1} / {v.total}</Text>
      {!r.yourPick ? (
        <Stack gap={space.md}>
          <Text variant="headline">{t('gamesUi.pickOne')}</Text>
          <Button label={r.a} variant="outline" disabled={sending} onPress={() => send({ type: 'pick', side: 'a' })} />
          <Text center muted>{t('gamesUi.wyrOr')}</Text>
          <Button label={r.b} variant="outline" disabled={sending} onPress={() => send({ type: 'pick', side: 'b' })} />
        </Stack>
      ) : !r.revealed ? (
        <Stack gap={space.sm}><Surface><Text variant="small" muted>{t('gamesUi.wyrYou')}</Text><Text variant="headline">{label(r.yourPick)}</Text></Surface>
          <Text muted accessibilityLiveRegion="polite">{t('gamesUi.wyrWait', { name: partnerName })}</Text></Stack>
      ) : (
        <Stack gap={space.sm}>
          <Surface><Text variant="small" muted>{t('gamesUi.wyrYou')}</Text><Text variant="headline">{label(r.yourPick)}</Text></Surface>
          <Surface><Text variant="small" muted>{t('gamesUi.wyrThem', { name: partnerName })}</Text><Text variant="headline">{label(r.partnerPick)}</Text></Surface>
          <Text variant="headline" accessibilityLiveRegion="polite">{r.matched ? t('gamesUi.wyrSame') : t('gamesUi.wyrDifferent')}</Text>
          {r.discussion ? <Text muted>{r.discussion}</Text> : null}
          <Button label={v.current + 1 >= v.total ? t('gamesUi.continue') : t('gamesUi.next')} disabled={sending} onPress={() => send({ type: 'next', round: r.index })} />
        </Stack>
      )}
    </Stack>
  );
}
