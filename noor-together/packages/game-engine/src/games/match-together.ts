import { z } from 'zod';
import { mulberry32 } from '../rng';
import { GameError, type GameDefinition, type Pair } from '../types';

const SIZE = 6;
const COLORS = 6;
const config = z.object({ level: z.number().int().min(0).max(2).default(0) });
type Config = z.infer<typeof config>;
const action = z.object({ type: z.literal('swap'), from: z.number().int().min(0).max(35), to: z.number().int().min(0).max(35), move: z.number().int().min(0) });
const levels = [{ title: 'Blossom garden', target: 24, moves: 16 }, { title: 'Fruit courtyard', target: 36, moves: 20 }, { title: 'Lantern evening', target: 48, moves: 24 }];
export function matches(board: number[]): number[] {
  const matched = new Set<number>();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x, tile = board[i];
      if (x <= SIZE - 3 && tile === board[i+1] && tile === board[i+2]) [i,i+1,i+2].forEach(p => matched.add(p));
      if (y <= SIZE - 3 && tile === board[i+SIZE] && tile === board[i+2*SIZE]) [i,i+SIZE,i+2*SIZE].forEach(p => matched.add(p));
    }
  }
  return [...matched];
}
const swap = (board: number[], a: number, b: number) => { const next = [...board]; [next[a],next[b]] = [next[b]!,next[a]!]; return next; };
const adjacent = (a: number, b: number) => Math.abs(a%SIZE-b%SIZE)+Math.abs(Math.floor(a/SIZE)-Math.floor(b/SIZE))===1;
export function legalSwap(board: number[], a: number, b: number) { return adjacent(a,b) && matches(swap(board,a,b)).length > 0; }
export function availableMove(board: number[]) {
  for (let i=0;i<board.length;i++) for (const j of [i+1,i+SIZE]) if (j<board.length && legalSwap(board,i,j)) return [i,j] as const;
  return null;
}
export function matchBoard(seed: number) {
  const rng = mulberry32(seed);
  for (let attempt=0;attempt<100;attempt++) {
    const board: number[] = [];
    for (let i=0;i<SIZE*SIZE;i++) {
      const forbidden = [i%SIZE>=2 && board[i-1]===board[i-2] ? board[i-1] : -1, i>=SIZE*2 && board[i-SIZE]===board[i-SIZE*2] ? board[i-SIZE] : -1];
      const choices = Array.from({ length: COLORS }, (_,j)=>j).filter(j=>!forbidden.includes(j));
      board.push(choices[Math.floor(rng()*choices.length)]!);
    }
    if (availableMove(board)) return board;
  }
  throw new GameError('board_generation_failed', 'Try creating the level again');
}
function cascade(board: number[], seed: number) {
  const rng = mulberry32(seed);
  let current = [...board], cleared = 0, chain = 0;
  for (;chain<12;chain++) {
    const matched = matches(current);
    if (!matched.length) break;
    const remove = new Set(matched); cleared += matched.length;
    for (let x=0;x<SIZE;x++) {
      const kept = [];
      for (let y=0;y<SIZE;y++) if (!remove.has(y*SIZE+x)) kept.push(current[y*SIZE+x]!);
      const fresh = Array.from({ length: SIZE-kept.length },()=>Math.floor(rng()*COLORS));
      [...fresh,...kept].forEach((tile,y)=>{current[y*SIZE+x]=tile;});
    }
  }
  if (matches(current).length || !availableMove(current)) current = matchBoard(seed ^ 0xF3A42);
  return { board: current, cleared, chain };
}
interface State { players: Pair; board: number[]; level: number; seed: number; next: 0 | 1; moves: number; cleared: number; last: number; chain: number }
export const matchTogether: GameDefinition<State, z.infer<typeof action>, Config> = {
  info: { key:'match-together',version:1,title:'Match Together',tagline:'Swap adjacent illustrated tiles to clear sets of three.',category:'puzzle',modes:['sync','async'],minPlayers:2,maxPlayers:2,estimatedMinutes:8,cooperative:true,reward:{coins:15,xp:8},levels:levels.map((l,id)=>({id,title:l.title})) },
  parseConfig(raw) { const result=config.safeParse(raw??{}); if(!result.success) throw new GameError('invalid_config','Choose a level'); return result.data; },
  actionSchema:action,
  init:(players,c,seed)=>({players,board:matchBoard(seed),level:c.level,seed,next:0,moves:0,cleared:0,last:0,chain:0}),
  turn:s=>s.players[s.next],
  validate:(s,_,a)=>a.move!==s.moves?'The board has moved on':!legalSwap(s.board,a.from,a.to)?'Swap adjacent tiles to make a match':null,
  apply(s,_,a) { const result=cascade(swap(s.board,a.from,a.to),s.seed^(s.moves+1)*0x9E3779B1); return {...s,board:result.board,next:s.next===0?1:0,moves:s.moves+1,cleared:s.cleared+result.cleared,last:result.cleared,chain:result.chain}; },
  isComplete:s=>s.cleared>=levels[s.level]!.target||s.moves>=levels[s.level]!.moves,
  view:(s,viewer)=>({board:s.board,level:levels[s.level],moves:s.moves,cleared:s.cleared,last:s.last,chain:s.chain,yourTurn:s.players[s.next]===viewer}),
  outcome:s=>({scores:Object.fromEntries(s.players.map(p=>[p,s.cleared])),cooperative:true,rounds:s.moves,highlights:[s.cleared>=levels[s.level]!.target?'Level complete!':'You used all your moves.',`${s.cleared} tiles cleared together.`]}),
};
