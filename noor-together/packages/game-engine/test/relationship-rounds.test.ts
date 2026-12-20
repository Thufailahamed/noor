import { describe, expect, it } from 'vitest';
import { guessAnswer, moreLikely, ourStory, secretMessage, wordAssociation, startSession, submit, viewOf, type GameDefinition, type GameSession } from '../src';

const players = ['a', 'b'] as const;
const fresh = <S, A, C>(game: GameDefinition<S, A, C>) => startSession(game, { id: 's', players, mode: 'async', config: { rounds: 2 }, seed: 5 });
function move<S, A, C>(game: GameDefinition<S, A, C>, session: GameSession<S>, actor: string, action: A) {
  const result = submit(game, session, actor, action);
  if (!result.ok) throw new Error(result.message);
  return result.session;
}
describe('relationship game rules', () => {
  it('seals both more-likely votes, rejects stale rounds and completes', () => {
    let session = fresh(moreLikely);
    for (let round = 0; round < 2; round++) {
      session = move(moreLikely, session, 'a', { type: 'choose', person: 0, round });
      expect(viewOf(moreLikely, session, 'b')).toMatchObject({ partnerPick: null, revealed: false });
      expect(submit(moreLikely, session, 'a', { type: 'choose', person: 1, round }).ok).toBe(false);
      session = move(moreLikely, session, 'b', { type: 'choose', person: 2, round });
      expect(viewOf(moreLikely, session, 'b')).toMatchObject({ partnerPick: 'Your partner', revealed: true });
      session = move(moreLikely, session, 'a', { type: 'next', round });
    }
    expect(moreLikely.isComplete(session.state)).toBe(true);
  });
  it('alternates story authors and rejects out-of-date submissions', () => {
    let session = fresh(ourStory);
    expect(submit(ourStory, session, 'b', { type: 'write', text: 'A little story', round: 0 }).ok).toBe(false);
    for (let round = 0; round < 4; round++) {
      session = move(ourStory, session, players[round % 2]!, { type: 'write', text: `Story line ${round}`, round });
      expect(submit(ourStory, session, players[(round + 1) % 2]!, { type: 'write', text: 'A stale line', round }).ok).toBe(false);
    }
    expect(ourStory.isComplete(session.state)).toBe(true);
    expect(ourStory.outcome(session.state).highlights).toHaveLength(5);
  });
  it('builds a unique word chain without duplicate words or stale moves', () => {
    let session = fresh(wordAssociation);
    expect(submit(wordAssociation, session, 'a', { type: 'word', word: session.state.words[0]!.toUpperCase(), round: 0 }).ok).toBe(false);
    for (const [round, word] of ['Pavilion', 'Rose', 'Island', 'Lantern'].entries()) {
      session = move(wordAssociation, session, players[round % 2]!, { type: 'word', word, round });
    }
    expect(wordAssociation.isComplete(session.state)).toBe(true);
  });
  it('redacts guess answers until the prediction and swaps roles', () => {
    let session = fresh(guessAnswer);
    for (let round = 0; round < 2; round++) {
      const writer = players[round]!, reader = players[1 - round]!;
      session = move(guessAnswer, session, writer, { type: 'seal', answer: 'Lavender', clue: 'A flower', round });
      expect(viewOf(guessAnswer, session, reader)).toMatchObject({ secret: null, clue: 'A flower' });
      expect(submit(guessAnswer, session, writer, { type: 'guess', text: 'Lavender', round }).ok).toBe(false);
      session = move(guessAnswer, session, reader, { type: 'guess', text: 'lavender', round });
      expect(viewOf(guessAnswer, session, reader)).toMatchObject({ secret: 'Lavender', revealed: true });
      session = move(guessAnswer, session, writer, { type: 'next', round });
    }
    expect(guessAnswer.outcome(session.state).scores).toEqual({ a: 2, b: 2 });
  });
  it('encrypts a private note, exposes a requested hint and decodes both rounds', () => {
    let session = fresh(secretMessage);
    for (let round = 0; round < 2; round++) {
      const writer = players[round]!, reader = players[1 - round]!;
      session = move(secretMessage, session, writer, { type: 'write', message: 'You are my sunshine!', round });
      expect(viewOf(secretMessage, session, reader)).toMatchObject({ message: null, shift: null, revealed: false });
      session = move(secretMessage, session, reader, { type: 'decode', guess: 'A wrong message', round });
      expect(viewOf(secretMessage, session, reader)).toMatchObject({ message: null, attempts: 1 });
      session = move(secretMessage, session, reader, { type: 'hint', round });
      expect(viewOf(secretMessage, session, reader)).toMatchObject({ shift: session.state.rounds[round]!.shift });
      session = move(secretMessage, session, reader, { type: 'decode', guess: 'YOU ARE MY SUNSHINE!', round });
      expect(viewOf(secretMessage, session, writer)).toMatchObject({ solved: true, revealed: true });
      session = move(secretMessage, session, reader, { type: 'next', round });
    }
    expect(secretMessage.isComplete(session.state)).toBe(true);
  });
});
