/**
 * The contract every NOOR Together game implements.
 * Game rules are pure: no network, no storage, no clock, no randomness except the seed.
 * The API Worker runs them on the server; clients only render `view()` output and send actions.
 */
import type { z } from 'zod';

export type PlayMode = 'sync' | 'async';
export type Pair = readonly [string, string];

export interface GameInfo {
  key: string;
  /** Rules version. Stored with every session so old sessions replay under the rules they started with. */
  version: number;
  title: string;
  tagline: string;
  category: 'conversation' | 'puzzle' | 'creative' | 'knowledge' | 'quick';
  /** Only modes the rules actually support. */
  modes: readonly PlayMode[];
  minPlayers: 2;
  maxPlayers: 2;
  estimatedMinutes: number;
  levels?: readonly { id: number; title: string }[];
  /** True when both spouses work toward one shared outcome. */
  cooperative: boolean;
  /** Coins for a completed session. Overridable at runtime from `reward_definitions`. */
  reward: { coins: number; xp: number };
}

export interface GameOutcome {
  /** Scores describe this game only. Never compatibility, love, faith or marriage quality. */
  scores: Record<string, number>;
  cooperative: boolean;
  rounds: number;
  /** Short neutral summary lines for the result screen. */
  highlights: string[];
}

export interface GameDefinition<S = unknown, A = unknown, C = unknown> {
  info: GameInfo;
  /** Validates configuration from the client and fills defaults. Throws `GameError` when invalid. */
  parseConfig(raw: unknown): C;
  actionSchema: z.ZodType<A>;
  init(players: Pair, config: C, seed: number): S;
  /** Whose action is allowed next. `null` means any player may act (simultaneous play). */
  turn(state: S): string | null;
  /** Returns a reason when the action is illegal now, otherwise `null`. Must not mutate state. */
  validate(state: S, actor: string, action: A): string | null;
  /** Pure transition. Only called after `validate` returned `null`. */
  apply(state: S, actor: string, action: A): S;
  isComplete(state: S): boolean;
  /** What `viewer` may see. Hidden answers and unrevealed cards must be absent, not merely hidden. */
  view(state: S, viewer: string): unknown;
  outcome(state: S): GameOutcome;
}

export class GameError extends Error {
  constructor(public readonly code: string, message: string) {
    super(message);
  }
}

/** Server-side record of one play-through. `state` never leaves the server except through `view`. */
export interface GameSession<S = unknown> {
  id: string;
  gameKey: string;
  gameVersion: number;
  mode: PlayMode;
  players: Pair;
  config: unknown;
  seed: number;
  state: S;
  /** Increments once per accepted action. Clients use it to detect missed updates. */
  seq: number;
}
