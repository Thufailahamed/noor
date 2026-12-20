import { games } from '@noor-together/content';
import { radius } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { gameKeys } from '@noor-together/types';
import { Button, GameCard, ListGroup, ListRow, Loading, Stack, Surface, Text, gameCompanions, useTheme } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Image } from 'react-native';
import { router } from 'expo-router';
import { api } from '../../lib/api';
import { Empty } from '../blocks';
import { Invite } from '../games/Invite';
import { LocalPlay } from '../games/LocalPlay';
import { SessionScreen } from '../games/SessionScreen';

function History() {
  const q = useQuery({ queryKey: ['gameSessions'], queryFn: api.games.sessions });
  if (q.isLoading) return <Loading layout="list" />;
  const items = q.data?.history ?? [];
  if (!items.length) return <Empty id="play.history" icon="time-outline" />;
  return (
    <ListGroup>
      {items.map((h) => <ListRow key={h.id} icon="game-controller-outline" title={t(`games.${h.gameKey}`)} subtitle={new Date(h.updatedAt).toLocaleDateString()} value={t(`gamesUi.${h.status === 'completed' ? 'continue' : h.status}`)} onPress={() => router.push(`/play/session?sid=${h.id}`)} />)}
    </ListGroup>
  );
}

const nights = [
  { title: 'Quick date', description: 'Three lighthearted games for a short break.', games: ['daily-mini','more-likely','date-roulette'] },
  { title: 'Cozy evening', description: 'Relax together at your own pace.', games: ['memory-match','mini-golf','cozy-cafe'] },
  { title: 'Creative together', description: 'Make something lovely as a team.', games: ['drawing','our-story','dream-home'] },
  { title: 'Friendly competition', description: 'A little strategy and arcade fun.', games: ['tic-tac-toe','connect-four','cozy-bowling'] },
  { title: 'Long-distance date', description: 'Take turns whenever you both have a moment.', games: ['guess-answer','secret-message','word-association'] },
  { title: 'Anniversary night', description: 'Share happy memories and grow something beautiful.', games: ['bingo','garden-together','cooking-together'] },
];
function GameNight() {
  const { colors }=useTheme();
  const [selected,setSelected]=useState(0);
  const night=nights[selected]!;
  return <Stack gap={16}>
    <Image source={gameCompanions} accessible={false} resizeMode="contain" style={{width:'100%',aspectRatio:1.85,borderRadius:radius.xl,backgroundColor:colors.feature.play}}/>
    <ListGroup title="Choose your evening">{nights.map((n,i)=><ListRow key={n.title} icon={selected===i?'checkmark-circle':'moon-outline'} title={n.title} subtitle={n.description} onPress={()=>setSelected(i)}/>)}</ListGroup>
    <Text variant="headline">{night.title}</Text>
    {night.games.map(key=>{const g=games.find(g=>g.key===key)!;return <GameCard key={key} wide id={key} title={t(`games.${key}`)} icon={g.icon} art={g.art} meta={`${g.minutes} min`} onPress={()=>router.push(`/play/game?id=${key}`)}/>;})}
    <Button label="Start the first game" onPress={()=>router.push(`/play/game?id=${night.games[0]}`)}/>
  </Stack>;
}
function Achievements(){
  const q=useQuery({queryKey:['gameAchievements'],queryFn:api.games.achievements});
  if(q.isLoading)return <Loading layout="list"/>;
  const data=q.data;
  if(!data)return <Empty id="play.achievements" icon="ribbon-outline"/>;
  return <Stack gap={16}>
    <Surface tone="primarySoft"><Text variant="headline" center>{data.total} games completed</Text><Text center muted>{data.games.length} different games explored together</Text></Surface>
    <ListGroup title="Shared milestones">{data.milestones.map(m=><ListRow key={m.key} icon={m.earned?'ribbon':'lock-closed-outline'} title={m.title} subtitle={m.description} value={m.earned?'Earned':'In progress'}/>)}</ListGroup>
    <Text variant="headline">Your game collection</Text>
    {data.games.map(item=>{const g=games.find(g=>g.key===item.key);return g?<GameCard key={item.key} wide id={item.key} title={t(`games.${item.key}`)} icon={g.icon} art={g.art} meta={`${item.completed} completed`} onPress={()=>router.push(`/play/game?id=${item.key}`)}/>:null;})}
    {!data.games.length?<Text muted center>Complete a game together to begin your collection.</Text>:null}
  </Stack>;
}

export const playKeys = gameKeys;
export const play = {
  game: Invite,
  local: LocalPlay,
  lobby: SessionScreen,
  invite: SessionScreen,
  waiting: SessionScreen,
  session: SessionScreen,
  results: SessionScreen,
  history: History,
  achievements: Achievements,
  'game-night': GameNight,
};
