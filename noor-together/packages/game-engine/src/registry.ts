import { gardenTogether, treasureHunt, escapeRoom, cozyCafe, buildTogether } from './games/cooperative-worlds';
import { cozyBowling } from './games/cozy-bowling';
import { wordBuilder } from './games/word-builder';
import { matchTogether } from './games/match-together';
import { islamicTrivia } from './games/islamic-trivia';
import { dateRoulette, dreamHome, dailyMini } from './games/cozy-experiences';
import { bingo, couplesPuzzle, ticTacToe } from './games/board-collections';
import { moreLikely, ourStory, wordAssociation, guessAnswer } from './games/relationship-rounds';
import { secretMessage } from './games/secret-message';
import { connectFour } from './games/connect-four';
import { miniGolf } from './games/mini-golf';
import { cooking } from './games/cooking';
import { drawing } from './games/drawing';
import { knowMe } from './games/know-me';
import { memoryMatch } from './games/memory-match';
import { wouldYouRather } from './games/would-you-rather';
import type { GameDefinition, GameInfo } from './types';

/** Adding a game means writing a `GameDefinition` and listing it here. No other platform code changes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const games: GameDefinition<any, any, any>[] = [knowMe, wouldYouRather, memoryMatch, drawing, connectFour, miniGolf, cooking, moreLikely, guessAnswer, ourStory, wordAssociation, secretMessage, bingo, couplesPuzzle, ticTacToe, dateRoulette, dreamHome, dailyMini, islamicTrivia, cozyBowling, wordBuilder, matchTogether, gardenTogether, treasureHunt, escapeRoom, cozyCafe, buildTogether];
const byKey = new Map(games.map((g) => [g.info.key, g]));

export const getGame = (key: string) => byKey.get(key);
export const listGames = (): GameInfo[] => games.map((g) => g.info);
