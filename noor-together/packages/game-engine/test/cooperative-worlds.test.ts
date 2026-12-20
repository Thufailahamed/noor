import {describe,expect,it} from 'vitest';
import { gardenTogether,treasureHunt,escapeRoom,cozyCafe,buildTogether,startSession,submit,type GameDefinition,type GameSession,viewOf } from '../src';
const players=['a','b'] as const;
const fresh=<S,A,C>(game:GameDefinition<S,A,C>, config:unknown={})=>startSession(game,{id:'s',players,mode:'sync',config,seed:17});
function move<S,A,C>(game:GameDefinition<S,A,C>,s:GameSession<S>,actor:string,action:A){const r=submit(game,s,actor,action);if(!r.ok)throw new Error(r.message);return r.session;}
describe('cooperative worlds',()=>{
  it('completes every garden objective without watering empty beds or overwriting plants',()=>{
    for(let level=0;level<6;level++){
      let s=fresh(gardenTogether,{level});
      expect(submit(gardenTogether,s,'a',{type:'water',index:0}).ok).toBe(false);
      const view=viewOf(gardenTogether,s,'a') as {garden:{targets:Record<string,number>}};
      let index=0;
      for(const [flower,n] of Object.entries(view.garden.targets))for(let i=0;i<n;i++){
        s=move(gardenTogether,s,'a',{type:'plant',index,flower});
        expect(submit(gardenTogether,s,'b',{type:'plant',index,flower}).ok).toBe(false);
        s=move(gardenTogether,s,'b',{type:'water',index});index++;
      }
      s=move(gardenTogether,s,'a',{type:'finish'});expect(gardenTogether.isComplete(s.state)).toBe(true);
    }
  });
  it('finds every treasure with distinct targets and shared discoveries',()=>{
    for(let level=0;level<8;level++){
      let s=fresh(treasureHunt,{level});
      expect(new Set(s.state.targets).size).toBe(6);
      for(const target of s.state.targets){
        s=move(treasureHunt,s,'a',{type:'hint',target});
        const index=s.state.cards.indexOf(target);
        expect((viewOf(treasureHunt,s,'b') as {hintIndex:number}).hintIndex).toBe(index);
        s=move(treasureHunt,s,'b',{type:'find',index,target});
      }
      expect(treasureHunt.isComplete(s.state)).toBe(true);
    }
  });
  it('solves every escape scenario using sourced stage hints and rejects skipping stages',()=>{
    for(let level=0;level<6;level++){
      let s=fresh(escapeRoom,{level});
      expect(submit(escapeRoom,s,'a',{type:'choose',stage:1,choice:0}).ok).toBe(false);
      for(let stage=0;stage<3;stage++){
        s=move(escapeRoom,s,'a',{type:'hint',stage});
        const v=viewOf(escapeRoom,s,'b') as {choices:string[];hint:string};
        s=move(escapeRoom,s,'b',{type:'choose',stage,choice:v.choices.indexOf(v.hint)});
      }
      expect(escapeRoom.isComplete(s.state)).toBe(true);
    }
  });
  it('serves all cafe orders with pantry replenishment and no negative resources',()=>{
    for(const orders of [3,4,5]){
      let s=fresh(cozyCafe,{orders});
      expect(submit(cozyCafe,s,'a',{type:'serve',order:0}).ok).toBe(false);
      expect(submit(cozyCafe,s,'a',{type:'restock',ingredient:'tea'}).ok).toBe(false);
      for(let index=0;index<orders;index++){
        const v=viewOf(cozyCafe,s,'a') as {order:{ingredients:string[]}};
        for(const ingredient of v.order.ingredients){
          if(s.state.stock[ingredient]===0)s=move(cozyCafe,s,cozyCafe.turn(s.state)!,{type:'restock',ingredient});
          s=move(cozyCafe,s,cozyCafe.turn(s.state)!,{type:'prepare',ingredient,order:index});
        }
        s=move(cozyCafe,s,cozyCafe.turn(s.state)!,{type:'serve',order:index});
        expect(s.state.coins).toBeGreaterThanOrEqual(0);
      }
      expect(cozyCafe.isComplete(s.state)).toBe(true);
    }
  });
  it('completes every construction blueprint and prevents unsupported or mismatched placements',()=>{
    for(let level=0;level<5;level++){
      let s=fresh(buildTogether,{level});
      const v=viewOf(buildTogether,s,'a') as {project:{tiles:string[]}};
      expect(submit(buildTogether,s,'a',{type:'place',index:1,piece:v.project.tiles[1]}).ok).toBe(false);
      for(const [index,piece] of v.project.tiles.entries())s=move(buildTogether,s,players[index%2]!,{type:'place',index,piece});
      expect(buildTogether.isComplete(s.state)).toBe(true);
    }
  });
});
