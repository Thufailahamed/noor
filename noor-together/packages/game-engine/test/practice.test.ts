import {describe,expect,it} from 'vitest';
import {choosePracticeMove,practiceDefinition,startPractice,submitPractice} from '../src/practice';
describe('local practice',()=>{
  it('blocks an immediate Connect Four win and completes legal local turns',()=>{
    let session=startPractice('connect-four',{},11);
    for(const [index,column] of [0,3,0,4,0].entries()){
      const result=submitPractice('connect-four',session,session.players[index%2]!,{type:'drop',column});
      if(!result.ok)throw new Error(result.message);session=result.session;
    }
    expect(choosePracticeMove('connect-four',session,'player-two')).toEqual({type:'drop',column:0});
  });
  it('plays a deterministic perfect tic-tac-toe game',()=>{
    let s=startPractice('tic-tac-toe',{series:1},2);
    const def=practiceDefinition('tic-tac-toe');
    while(def.turn(s.state)){
      const actor=def.turn(s.state)!;
      const move=choosePracticeMove('tic-tac-toe',s,actor)!;
      const result=submitPractice('tic-tac-toe',s,actor,move);
      if(!result.ok)throw new Error(result.message);s=result.session;
    }
    const end=submitPractice('tic-tac-toe',s,'player-one',{type:'next',round:0});
    expect(end.ok&&end.complete).toBe(true);
    expect(end.ok&&end.outcome?.scores).toEqual({'player-one':0,'player-two':0});
  });
});
