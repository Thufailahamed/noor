import { requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import type { AudioPlayer } from 'expo-audio';

type Cue = 'move' | 'complete' | 'hint';
const sources = {
  move: require('../../../assets/game-audio/move.wav'),
  complete: require('../../../assets/game-audio/complete.wav'),
  hint: require('../../../assets/game-audio/hint.wav'),
};
export function useGameAudio() {
  const [enabled,setEnabled]=useState(false);
  const supported=!!requireOptionalNativeModule('ExpoAudio');
  const players=useRef<Partial<Record<Cue,AudioPlayer>>>({});
  useEffect(()=>{
    if(!enabled||!supported)return;
    const {createAudioPlayer,setAudioModeAsync}=require('expo-audio') as typeof import('expo-audio');
    const active=players.current;
    for(const cue of Object.keys(sources) as Cue[]){
      const p=createAudioPlayer(sources[cue]);p.volume=.35;active[cue]=p;
    }
    void setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers',shouldPlayInBackground:false}).catch(()=>setEnabled(false));
    return ()=>{for(const p of Object.values(active))p?.remove();players.current={};};
  },[enabled,supported]);
  const play=(cue:Cue)=>{
    const p=players.current[cue];
    if(!enabled||!p||AppState.currentState!=='active')return;
    void p.seekTo(0).then(()=>{if(players.current[cue]===p)p.play();}).catch(()=>undefined);
  };
  return {enabled,supported,setEnabled,play};
}
