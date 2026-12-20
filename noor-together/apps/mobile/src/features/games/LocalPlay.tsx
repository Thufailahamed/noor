import { choosePracticeMove, practiceDefinition, practiceKeys, startPractice, submitPractice, type PracticeKey } from '@noor-together/game-engine/practice';
import { Button, Stack, Surface, Text, useToast } from '@noor-together/ui';
import type { GameSessionDto } from '@noor-together/types';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ConnectFour, MiniGolf } from './AdvancedBoards';
import { TicTacToe } from './BoardCollections';
import { Memory } from './Memory';
import { CozyBowling } from './ArcadeBoards';
import { t } from '@noor-together/localization';

const boards={ 'connect-four':ConnectFour, 'tic-tac-toe':TicTacToe, 'mini-golf':MiniGolf, 'cozy-bowling':CozyBowling, 'memory-match':Memory };
export function LocalPlay(){
  const {id,kind,settings}=useLocalSearchParams<{id:string;kind:string;settings?:string}>();
  const key=practiceKeys.includes(id as PracticeKey)?id as PracticeKey:'connect-four';
  const config=useMemo(()=>{try{return JSON.parse(settings??'{}');}catch{return{};}},[settings]);
  const solo=kind==='solo'&&key==='memory-match';
  const newSession=()=>{try{return startPractice(key,solo?{...config,variant:'coop'}:config,Date.now()>>>0);}catch{return startPractice(key,{},Date.now()>>>0);}};
  const [session,setSession]=useState(newSession);
  const definition=practiceDefinition(key);
  const computer=kind==='computer'&&(key==='connect-four'||key==='tic-tac-toe');
  const [error,setError]=useState<string|null>(null);
  const toast=useToast();
  const done=definition.isComplete(session.state);
  const next=definition.turn(session.state);
  const actor=computer?'player-one':next??'player-one';
  useEffect(()=>{
    if(!computer||done||next!=='player-two')return;
    const timer=setTimeout(()=>{
      const action=choosePracticeMove(key,session,'player-two');
      if(!action)return;
      const result=submitPractice(key,session,'player-two',action);
      if(result.ok)setSession(result.session);
    },350);
    return()=>clearTimeout(timer);
  },[computer,done,next,key,session]);
  const send=async(action:Record<string,unknown>)=>{
    const result=submitPractice(key,session,actor,action);
    if(!result.ok){setError(result.message);toast({message:result.message,tone:'error'});return undefined;}
    setError(null);setSession(result.session);return result.session;
  };
  const Board=boards[key];
  const local:GameSessionDto={id:session.id,gameKey:key,mode:'sync',status:done?'completed':'active',seq:session.seq,startedBy:'player-one',rematchOf:null,expiresAt:0,config,players:session.players.map(userId=>({userId,ready:true})),me:actor,view:done?null:definition.view(session.state,actor),yourTurn:next===actor,result:null};
  if(done){
    const result=definition.outcome(session.state);
    return <Stack gap={16}><Text variant="title" center>Practice complete</Text><Surface tone="primarySoft"><Stack gap={8}>{result.highlights.map((h,i)=><Text key={i} center>{h}</Text>)}</Stack></Surface><Button label="Play again" onPress={()=>{setSession(newSession());setError(null);}}/><Button label="Back to Play" variant="tertiary" onPress={()=>router.replace('/play')}/></Stack>;
  }
  return <Stack gap={16}>
    <Text variant="title" center>{t(`games.${key}`)}</Text>
    <Surface tone="primarySoft"><Text center>{solo?'Solo memory practice':computer?'Practice against the computer':`${actor==='player-one'?'Player 1':'Player 2'} · pass and play`}</Text><Text muted center variant="caption">Local play · no couple rewards</Text></Surface>
    {error?<Text color="#B3261E" center>{error}</Text>:null}
    <Board key={key} s={local} send={send} sending={computer&&next==='player-two'} partnerName={computer?'Computer':actor==='player-one'?'Player 2':'Player 1'}/>
    <Button label="Back to Play" variant="tertiary" onPress={()=>router.replace('/play')}/>
  </Stack>;
}
