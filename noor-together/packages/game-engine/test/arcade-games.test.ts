import { describe, expect, it } from 'vitest';
import { cozyBowling, bowlShot, wordBuilder, englishWords, matchTogether, matchBoard, matches, availableMove, startSession, submit, type GameDefinition, type GameSession } from '../src';
import { tenPinScore } from '../src/games/cozy-bowling';
const players = ['a','b'] as const;
const fresh = <S,A,C>(game:GameDefinition<S,A,C>,config:unknown={},seed=47)=>startSession(game,{id:'s',players,mode:'sync',config,seed});
function move<S,A,C>(game:GameDefinition<S,A,C>,session:GameSession<S>,actor:string,action:A){const r=submit(game,session,actor,action);if(!r.ok)throw new Error(r.message);return r.session;}
describe('new arcade games',()=>{
  it('validates bowling power and counts a deterministic series, including gutter shots',()=>{
    expect(bowlShot(Array(10).fill(true),1,100,1).filter(Boolean)).toHaveLength(10);
    expect(bowlShot(Array(10).fill(true),0,100,0)).toEqual(bowlShot(Array(10).fill(true),0,100,0));
    let session=fresh(cozyBowling,{frames:3});
    expect(submit(cozyBowling,session,'a',{type:'roll',aim:0,power:101,spin:0,roll:0}).ok).toBe(false);
    for(let guard=0;guard<12&&!cozyBowling.isComplete(session.state);guard++){
      session=move(cozyBowling,session,cozyBowling.turn(session.state)!,{type:'roll',aim:0,power:100,spin:0,roll:session.state.roll});
    }
    expect(cozyBowling.isComplete(session.state)).toBe(true);
    expect(session.state.scores.every(score=>score>0&&score<=30)).toBe(true);
  });
  it('scores a perfect game, spares, gutters and final-frame bonus rolls',()=>{
    expect(tenPinScore(Array.from({length:10},(_,i)=>i===9?[10,10,10]:[10]),10)).toBe(300);
    expect(tenPinScore(Array.from({length:10},(_,i)=>i===9?[5,5,5]:[5,5]),10)).toBe(150);
    expect(tenPinScore([[10],[5,5],[3,0]],3)).toBe(36);
    let session=fresh(cozyBowling,{frames:10,scoring:'standard'});
    expect(bowlShot(Array(10).fill(true),0,100,0).every(pin=>!pin)).toBe(true);
    let count=0;
    while(!cozyBowling.isComplete(session.state)&&count<40){
      const actor=cozyBowling.turn(session.state)!;
      session=move(cozyBowling,session,actor,{type:'roll',aim:actor==='a'?0:1,power:100,spin:actor==='a'?0:1,roll:session.state.roll});
      count++;
    }
    expect(session.state.done).toBe(true);
    expect(session.state.scores).toEqual([300,0]);
    expect(session.state.scorecard?.[0][9]).toEqual([10,10,10]);
    expect(session.state.scorecard?.[1][9]).toEqual([0,0]);
  });
  it('finds enough deterministic words with each rack and refuses arbitrary scores or repeated words',()=>{
    for(let seed=0;seed<100;seed++){
      let s=fresh(wordBuilder,{target:8},seed);
      const words=englishWords(s.state.letters);
      expect(words.length).toBeGreaterThanOrEqual(8);
      expect(submit(wordBuilder,s,'a',{type:'word',value:'zzzzzz',turn:0}).ok).toBe(false);
      for(const word of words.slice(0,s.state.target)){
        s=move(wordBuilder,s,wordBuilder.turn(s.state)!,{type:'word',value:word,turn:s.state.found.length});
      }
      expect(wordBuilder.isComplete(s.state)).toBe(true);
    }
  });
  it('always generates matchable boards and completes all level objectives with legal swaps',()=>{
    for(let seed=0;seed<100;seed++){
      const board=matchBoard(seed);expect(matches(board)).toEqual([]);expect(availableMove(board)).not.toBeNull();
    }
    for(let level=0;level<3;level++){
      let s=fresh(matchTogether,{level});
      expect(submit(matchTogether,s,'a',{type:'swap',from:0,to:35,move:0}).ok).toBe(false);
      while(!matchTogether.isComplete(s.state)){
        const [from,to]=availableMove(s.state.board)!;
        s=move(matchTogether,s,matchTogether.turn(s.state)!,{type:'swap',from,to,move:s.state.moves});
        expect(matches(s.state.board)).toEqual([]);
        expect(availableMove(s.state.board)).not.toBeNull();
      }
      expect(s.state.cleared).toBeGreaterThanOrEqual([24,36,48][level]!);
    }
  });
});
