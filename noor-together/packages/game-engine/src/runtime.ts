import { GameError, type GameDefinition, type GameOutcome, type GameSession, type Pair, type PlayMode } from './types';

export function startSession<S, A, C>(def: GameDefinition<S, A, C>, input: { id: string; players: Pair; mode: PlayMode; config: unknown; seed: number }): GameSession<S> {
  if (!def.info.modes.includes(input.mode)) throw new GameError('mode_unsupported', `${def.info.title} does not support ${input.mode} play`);
  if (input.players[0] === input.players[1]) throw new GameError('invalid_players', 'A game needs two different players');
  const config = def.parseConfig(input.config);
  return { id: input.id, gameKey: def.info.key, gameVersion: def.info.version, mode: input.mode, players: input.players, config, seed: input.seed, state: def.init(input.players, config, input.seed), seq: 0 };
}

export type SubmitResult<S> =
  | { ok: true; session: GameSession<S>; complete: boolean; outcome: GameOutcome | null }
  | { ok: false; code: 'not_a_player' | 'invalid_action' | 'not_your_turn' | 'illegal_action' | 'game_over'; message: string };

/** The only way state changes. The caller persists the returned session with an optimistic `seq` check. */
export function submit<S, A, C>(def: GameDefinition<S, A, C>, session: GameSession<S>, actor: string, raw: unknown): SubmitResult<S> {
  if (!session.players.includes(actor)) return { ok: false, code: 'not_a_player', message: 'You are not part of this game' };
  if (def.isComplete(session.state)) return { ok: false, code: 'game_over', message: 'This game has finished' };
  const parsed = def.actionSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, code: 'invalid_action', message: 'That action is not valid' };
  const turn = def.turn(session.state);
  if (turn !== null && turn !== actor) return { ok: false, code: 'not_your_turn', message: 'It is your spouse’s turn' };
  const reason = def.validate(session.state, actor, parsed.data);
  if (reason) return { ok: false, code: 'illegal_action', message: reason };
  const state = def.apply(session.state, actor, parsed.data);
  const next: GameSession<S> = { ...session, state, seq: session.seq + 1 };
  const complete = def.isComplete(state);
  return { ok: true, session: next, complete, outcome: complete ? def.outcome(state) : null };
}

export const viewOf = <S, A, C>(def: GameDefinition<S, A, C>, session: GameSession<S>, viewer: string) => {
  if (!session.players.includes(viewer)) throw new GameError('not_a_player', 'You are not part of this game');
  return def.view(session.state, viewer);
};

/** Serialization for D1. State is plain JSON, so a snapshot is enough to recover a session. */
export const serialize = (session: GameSession): string => JSON.stringify(session.state);
export const restore = <S>(base: Omit<GameSession<S>, 'state'>, json: string): GameSession<S> => ({ ...base, state: JSON.parse(json) as S });
