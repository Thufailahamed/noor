/** Contracts every future game implements. No game logic exists yet. */
export type GameMode = 'sync' | 'async';

export interface GameConfig {
  key: string;
  modes: GameMode[];
  minPlayers: 2;
  maxPlayers: 2;
  rounds: number;
  sessionTtlMs: number;
  premium: boolean;
}

export interface PlayerState {
  userId: string;
  ready: boolean;
  connected: boolean;
  score: number;
}

export type SessionStatus = 'lobby' | 'active' | 'completed' | 'expired' | 'abandoned';

export interface GameSession<S = unknown> {
  id: string;
  gameKey: string;
  mode: GameMode;
  status: SessionStatus;
  players: PlayerState[];
  turn: { number: number; userId: string | null };
  state: S;
  version: number;
  expiresAt: number;
}

export interface GameAction<P = unknown> {
  id: string;
  sessionId: string;
  userId: string;
  type: string;
  payload: P;
  baseVersion: number;
}

export interface GameResult {
  sessionId: string;
  scores: Record<string, number>;
  cooperative: boolean;
  completedAt: number;
}

/** A game is a pure reducer run on the server, so clients cannot forge turns or scores. */
export interface GameEngine<S, P = unknown> {
  config: GameConfig;
  init(players: string[], seed: number): S;
  validate(session: GameSession<S>, action: GameAction<P>): string | null;
  apply(session: GameSession<S>, action: GameAction<P>): S;
  view(session: GameSession<S>, userId: string): unknown;
  result(session: GameSession<S>): GameResult | null;
}

export const gameKeys = [
  'know-me', 'would-you-rather', 'more-likely', 'guess-answer', 'islamic-trivia', 'memory-match', 'drawing',
  'dream-home', 'date-roulette', 'our-story', 'secret-message', 'bingo', 'word-association', 'puzzle', 'daily-mini', 'connect-four', 'mini-golf', 'cooking-together', 'tic-tac-toe', 'cozy-bowling', 'word-builder', 'match-together', 'garden-together', 'treasure-hunt', 'escape-room', 'cozy-cafe', 'build-together',
] as const;
export type GameKey = (typeof gameKeys)[number];

/** Client-side shapes of the `/games` API. `view` is game specific and already redacted for the caller. */
export interface GameSessionDto {
  id: string; gameKey: GameKey; mode: GameMode; status: 'invited' | 'lobby' | 'active' | 'completed' | 'declined' | 'cancelled' | 'expired';
  seq: number; startedBy: string; rematchOf: string | null; expiresAt: number; config: Record<string, unknown>;
  players: { userId: string; ready: boolean }[]; me: string; view: unknown; yourTurn: boolean;
  result: { scores: Record<string, number>; cooperative: boolean; rounds: number; highlights: string[]; reward: { coins: number; xp: number } } | null;
  duplicate?: boolean;
}
export interface GameSessionBrief { id: string; gameKey: GameKey; mode: GameMode; status: GameSessionDto['status']; seq: number; startedBy: string; updatedAt: number; expiresAt: number }
export interface GameCatalogItem { key: GameKey; available: boolean; planned?: boolean; title?: string; tagline?: string; estimatedMinutes?: number; cooperative?: boolean; modes?: GameMode[]; levels?: { id: number; title: string }[] }
export interface DrawingStrokeDto { id: string; tool: 'pen' | 'brush' | 'eraser'; color: number; size: number; pts: number[] }
