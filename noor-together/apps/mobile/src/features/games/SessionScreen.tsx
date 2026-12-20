import { GardenTogether, TreasureHunt, EscapeRoom, CozyCafe, BuildTogether } from './CooperativeBoards';
import { CozyBowling, WordBuilder, MatchTogether } from './ArcadeBoards';
import { IslamicTrivia } from './IslamicTrivia';
import { DateRoulette, DreamHome, DailyMini } from './CozyBoards';
import { Bingo, CouplesPuzzle, TicTacToe } from './BoardCollections';
import { useGameAudio } from './use-game-audio';
import { MoreLikely, GuessAnswer, OurStory, WordAssociation, SecretMessage } from './RelationshipBoards';
import { ConnectFour, MiniGolf, Cooking } from './AdvancedBoards';
import { games } from '@noor-together/content';
import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, Chip, CoupleAvatars, EmptyState, gameCompanions, GameCover, Row, ErrorState, ListGroup, ListRow, Loading, Stack, Surface, Text } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { Image, View } from 'react-native';
import { useMe } from '../../lib/hooks';
import { Drawing } from './Drawing';
import { KnowMe } from './KnowMe';
import { Memory } from './Memory';
import { useGameActions, useGameSession, type GameProps } from './use-session';
import { WouldYouRather } from './WouldYouRather';

const boards: Record<string, (p: GameProps) => React.JSX.Element> = { 'know-me': KnowMe, 'would-you-rather': WouldYouRather, 'memory-match': Memory, drawing: Drawing, 'connect-four': ConnectFour, 'mini-golf': MiniGolf, 'cooking-together': Cooking, 'more-likely': MoreLikely, 'guess-answer': GuessAnswer, 'our-story': OurStory, 'word-association': WordAssociation, 'secret-message': SecretMessage, bingo: Bingo, puzzle: CouplesPuzzle, 'tic-tac-toe': TicTacToe, 'date-roulette': DateRoulette, 'dream-home': DreamHome, 'daily-mini': DailyMini, 'islamic-trivia': IslamicTrivia, 'cozy-bowling': CozyBowling, 'word-builder': WordBuilder, 'match-together': MatchTogether, 'garden-together': GardenTogether, 'treasure-hunt': TreasureHunt, 'escape-room': EscapeRoom, 'cozy-cafe': CozyCafe, 'build-together': BuildTogether };
const home = () => router.replace('/play');

/** One screen for every phase of a session: invitation, lobby, play, and result. */
export function SessionScreen() {
  const { sid } = useLocalSearchParams<{ sid?: string }>();
  const q = useGameSession(sid);
  const me = useMe().data;
  const audio = useGameAudio();
  const { lifecycle, send, sending } = useGameActions(sid ?? '', q.data?.seq, audio.play);
  const partnerName = me?.couple?.partner?.displayName ?? t('common.spouse');
  if (!sid) return <EmptyState compact icon="game-controller-outline" title={t('gamesUi.noOpen')} actionLabel={t('gamesUi.backToPlay')} onAction={home} />;
  if (q.isLoading) return <Loading layout="hero" />;
  if (q.error || !q.data) return <ErrorState message={t('errors.generic')} onRetry={() => void q.refetch()} />;
  const s = q.data;
  const inviter = s.startedBy === s.me;
  const mine = s.players.find((p) => p.userId === s.me);
  const theirs = s.players.find((p) => p.userId !== s.me);
  const Board = boards[s.gameKey];

  if (s.status === 'declined' || s.status === 'cancelled' || s.status === 'expired') {
    return <EmptyState compact icon="information-circle-outline" title={t(`gamesUi.${s.status}`)} actionLabel={t('gamesUi.backToPlay')} onAction={home} />;
  }
  if (s.status === 'invited' || s.status === 'lobby') {
    return (
      <Stack gap={space.lg}>
        <View style={{ alignItems: 'center' }}>
          <CoupleAvatars me={me?.profile.displayName ?? '?'} partner={partnerName} myRole={me?.preferences.role} partnerRole={me?.couple?.partner?.role} linked size={72} />
        </View>
        <Text variant="title" center>{t(`games.${s.gameKey}`)}</Text>
        <ListGroup>
          <ListRow icon={mine?.ready ? 'checkmark-circle' : 'ellipse-outline'} title={t('common.you')} value={mine?.ready ? t('gamesUi.ready') : t('gamesUi.notReady')} />
          <ListRow icon={theirs?.ready ? 'checkmark-circle' : 'ellipse-outline'} tone="accentSoft" title={partnerName} value={theirs?.ready ? t('gamesUi.ready') : t('gamesUi.notReady')} />
        </ListGroup>
        {s.status === 'invited' ? (
          inviter ? <Text muted center accessibilityLiveRegion="polite">{t('gamesUi.lobbyInvited', { name: partnerName })}</Text> : (
            <Stack gap={space.sm}>
              <Text center>{t('gamesUi.lobbyAcceptPrompt', { name: partnerName })}</Text>
              <Button label={t('gamesUi.accept')} loading={lifecycle.isPending} onPress={() => lifecycle.mutate('accept')} />
              <Button label={t('gamesUi.decline')} variant="tertiary" onPress={() => lifecycle.mutate('decline')} />
            </Stack>
          )
        ) : (
          <Stack gap={space.sm}>
            <Text muted center>{t('gamesUi.lobbyReady')}</Text>
            <Button label={mine?.ready ? t('gamesUi.notReady') : t('gamesUi.ready')} variant={mine?.ready ? 'outline' : 'primary'} loading={lifecycle.isPending} onPress={() => lifecycle.mutate(mine?.ready ? 'unready' : 'ready')} />
          </Stack>
        )}
        <Button label={t('gamesUi.cancel')} variant="tertiary" onPress={() => lifecycle.mutateAsync('cancel').then(home)} />
      </Stack>
    );
  }
  if (s.status === 'completed') {
    const r = s.result;
    return (
      <Stack gap={space.lg}>
        <Text variant="title" center>{t(`games.${s.gameKey}`)}</Text>
        <Image source={gameCompanions} accessible={false} resizeMode="contain" style={{ width: '100%', aspectRatio: 1.5, borderRadius: 22 }} />
        <Surface tone="primarySoft">
          <Stack gap={space.xs}>
            {r?.highlights.map((h) => <Text key={h}>{h}</Text>)}
            <Text variant="small" muted>{t('gamesUi.scoresNote')}</Text>
          </Stack>
        </Surface>
        <Text center accessibilityLiveRegion="polite">{r && r.reward.coins > 0 ? t('gamesUi.reward', { coins: r.reward.coins }) : t('gamesUi.noReward')}</Text>
        <Button label={t('gamesUi.rematch')} loading={lifecycle.isPending} onPress={() => lifecycle.mutateAsync('rematch').then((n) => router.replace(`/play/session?sid=${n.id}`)).catch(() => undefined)} />
        <Button label={t('gamesUi.backToPlay')} variant="tertiary" onPress={home} />
      </Stack>
    );
  }
  if (!Board || !s.view) return <ErrorState message={t('errors.generic')} onRetry={() => void q.refetch()} />;
  const game = games.find(g => g.key === s.gameKey);
  const original = ['know-me','would-you-rather','memory-match','drawing'].includes(s.gameKey);
  return (
    <Stack gap={space.lg}>
      {original && game ? <Row gap={space.md}><View style={{ width: 88 }}><GameCover id={game.key} colors={game.art.colors} pattern={game.art.pattern} icon={game.icon} /></View><View style={{ flex: 1, justifyContent: 'center' }}><Text variant="headline">{t(`games.${game.key}`)}</Text><Text muted variant="small">{game.minutes} min · private play</Text></View></Row> : null}
      {audio.supported?<View style={{alignItems:'flex-end'}}><Chip label={audio.enabled?'Sound on':'Sound off'} icon={audio.enabled?'volume-high-outline':'volume-mute-outline'} selected={audio.enabled} onPress={()=>audio.setEnabled(!audio.enabled)}/></View>:null}
      <Board s={s} send={send} sending={sending} partnerName={partnerName} />
      <Button label={t('gamesUi.cancel')} variant="tertiary" size="md" onPress={() => lifecycle.mutateAsync('cancel').then(home)} />
    </Stack>
  );
}
