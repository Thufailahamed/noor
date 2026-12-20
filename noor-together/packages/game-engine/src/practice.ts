import { connectFour, landing, winningLine, type Piece } from './games/connect-four';
import { ticTacToe } from './games/board-collections';
import { miniGolf } from './games/mini-golf';
import { memoryMatch } from './games/memory-match';
import { cozyBowling } from './games/cozy-bowling';
import { startSession, submit } from './runtime';
import type { GameDefinition, GameSession } from './types';

export type PracticeKey = 'connect-four' | 'tic-tac-toe' | 'mini-golf' | 'cozy-bowling' | 'memory-match';
const definitions: Record<PracticeKey, GameDefinition<any, any, any>> = {
  'connect-four': connectFour, 'tic-tac-toe': ticTacToe, 'mini-golf': miniGolf, 'cozy-bowling': cozyBowling, 'memory-match': memoryMatch,
};
export const practiceKeys = Object.keys(definitions) as PracticeKey[];
export const practiceDefinition = (key: PracticeKey) => definitions[key];
export function startPractice(key: PracticeKey, config: unknown, seed: number): GameSession {
  return startSession(definitions[key], { id: 'local', players: ['player-one','player-two'], mode: 'sync', config, seed });
}
const c4Order = [3,2,4,1,5,0,6];
function connectMove(board: Piece[], piece: Piece): number {
  const columns = c4Order.filter(c => landing(board,c)>=0);
  for (const target of [piece,piece===1?2:1] as Piece[]) for(const c of columns){
    const copy=[...board],index=landing(copy,c);copy[index]=target;
    if(winningLine(copy,index).length)return c;
  }
  return columns[0]!;
}
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function tttWinner(board:number[]) {return lines.map(line=>board[line[0]!]&&line.every(i=>board[i]===board[line[0]!])?board[line[0]!]:0).find(Boolean)??0;}
function minimax(board:number[],turn:number,player:number,depth:number):number{
  const win=tttWinner(board);
  if(win)return win===player?10-depth:depth-10;
  if(board.every(Boolean))return 0;
  const values=board.flatMap((v,i)=>{if(v)return[];const copy=[...board];copy[i]=turn;return[minimax(copy,3-turn,player,depth+1)];});
  return turn===player?Math.max(...values):Math.min(...values);
}
export function choosePracticeMove(key:PracticeKey,session:GameSession,actor:string):Record<string,unknown>|null{
  const def=definitions[key];if(def.isComplete(session.state)||def.turn(session.state)!==actor)return null;
  if(key==='connect-four'){
    const state=session.state as {board:Piece[];next:number};return{type:'drop',column:connectMove(state.board,(state.next+1) as Piece)};
  }
  if(key==='tic-tac-toe'){
    const state=session.state as {board:number[];round:number;next:number};const piece=state.next+1;
    const choices=[4,0,2,6,8,1,3,5,7].filter(i=>!state.board[i]);
    const ranked=choices.map(i=>{const copy=[...state.board];copy[i]=piece;return{i,score:minimax(copy,3-piece,piece,0)};}).sort((a,b)=>b.score-a.score);
    return{type:'place',index:ranked[0]!.i,round:state.round};
  }
  return null;
}
export const submitPractice = (key:PracticeKey,session:GameSession,actor:string,action:unknown)=>submit(definitions[key],session,actor,action);
