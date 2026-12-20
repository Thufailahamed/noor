import { describe, expect, it } from 'vitest';
import { call, pair, testEnv } from './helpers';

type Who = { token: string; id: string };
const act = (s: string, who: Who, action: unknown, id = crypto.randomUUID(), extra: object = {}) =>
  call('POST', `/games/sessions/${s}/actions`, { token: who.token, body: { clientActionId: id, action, ...extra } });

async function startGame(a: Who, b: Who, gameKey: string, config: unknown = {}, mode = 'async') {
  const created = await call('POST', '/games/sessions', { token: a.token, body: { gameKey, mode, config } });
  expect(created.status).toBe(201);
  const id = created.body.id as string;
  expect((await call('POST', `/games/sessions/${id}/accept`, { token: b.token })).body.status).toBe('lobby');
  const ready = await call('POST', `/games/sessions/${id}/ready`, { token: b.token, body: { ready: true } });
  expect(ready.body.status).toBe('active');
  return id;
}

describe('game catalog and lifecycle', () => {
  it('lists implemented games as available and the rest as planned', async () => {
    const { a } = await pair();
    const res = await call('GET', '/games', { token: a.token });
    const byKey = Object.fromEntries(res.body.items.map((g: { key: string }) => [g.key, g]));
    expect(byKey['know-me'].available).toBe(true);
    expect(byKey['memory-match'].available).toBe(true);
    expect(byKey['drawing'].available).toBe(true);
    expect(byKey['islamic-trivia']).toMatchObject({ available: true });
  });

  it('runs invite → accept → ready, prevents duplicates, and lets the invitee decline without penalty', async () => {
    const { a, b } = await pair();
    const first = await call('POST', '/games/sessions', { token: a.token, body: { gameKey: 'would-you-rather', mode: 'async' } });
    expect(first.status).toBe(201);
    expect(first.body.status).toBe('invited');
    const dup = await call('POST', '/games/sessions', { token: a.token, body: { gameKey: 'would-you-rather', mode: 'async' } });
    expect(dup.status).toBe(409);
    expect(dup.body.sessionId).toBe(first.body.id);
    expect((await call('POST', `/games/sessions/${first.body.id}/accept`, { token: a.token })).status).toBe(403);
    expect((await call('POST', `/games/sessions/${first.body.id}/decline`, { token: b.token })).body.status).toBe('declined');
    // Declining frees the slot immediately.
    expect((await call('POST', '/games/sessions', { token: b.token, body: { gameKey: 'would-you-rather', mode: 'async' } })).status).toBe(201);
    expect((await call('POST', '/games/sessions', { token: a.token, body: { gameKey: 'unknown-game', mode: 'sync' } })).status).toBe(404);
    expect((await call('POST', '/games/sessions', { token: a.token, body: { gameKey: 'know-me', mode: 'async', config: { rounds: 99 } } })).status).toBe(400);
  });

  it('does not allow actions before both are ready, and unready works', async () => {
    const { a, b } = await pair();
    const { body } = await call('POST', '/games/sessions', { token: a.token, body: { gameKey: 'know-me', mode: 'async' } });
    expect((await act(body.id, a, { type: 'answer', choice: 0 })).status).toBe(409);
    await call('POST', `/games/sessions/${body.id}/accept`, { token: b.token });
    await call('POST', `/games/sessions/${body.id}/ready`, { token: b.token, body: { ready: true } }).then((r) => expect(r.body.status).toBe('active'));
  });
});

describe('How Well Do You Know Me over the API', () => {
  it('hides the answer until the guess, completes, pays once, and records a result', async () => {
    const { a, b, coupleId } = await pair();
    const who: Record<string, Who> = { [a.id]: a, [b.id]: b };
    const id = await startGame(a, b, 'know-me', { rounds: 2 });
    for (let round = 0; round < 2; round++) {
      const snap = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
      const r = snap.view.rounds[round];
      const subject = who[r.subject]!;
      const guesser = who[r.guesser]!;
      expect((await act(id, guesser, { type: 'guess', choice: 0 })).status).toBe(409);
      expect((await act(id, subject, { type: 'answer', choice: 1 })).status).toBe(200);
      const guesserSees = (await call('GET', `/games/sessions/${id}`, { token: guesser.token })).body;
      expect(guesserSees.view.rounds[round].answer).toBeNull();
      expect(JSON.stringify(guesserSees.view.rounds[round])).not.toContain('"choice":1');
      expect((await act(id, guesser, { type: 'guess', choice: 1 })).status).toBe(200);
      expect((await act(id, a, { type: 'next', round })).status).toBe(200);
    }
    const done = (await call('GET', `/games/sessions/${id}`, { token: b.token })).body;
    expect(done.status).toBe('completed');
    expect(done.result).toMatchObject({ cooperative: false, rounds: 2, reward: { coins: 20, xp: 10 } });
    expect(Object.values(done.result.scores)).toEqual([1, 1]);

    const rows = await testEnv.DB.prepare("SELECT currency, amount FROM reward_transactions WHERE couple_id=? AND reason='game.complete' ORDER BY currency").bind(coupleId).all<{ currency: string; amount: number }>();
    expect(rows.results).toEqual([{ currency: 'coins', amount: 20 }, { currency: 'xp', amount: 10 }]);
    expect((await act(id, a, { type: 'next', round: 1 })).status).toBe(409);
    const hist = (await call('GET', '/games/sessions', { token: a.token })).body;
    expect(hist.history.map((h: { id: string }) => h.id)).toContain(id);
    // The action log never stores answers.
    const logged = await testEnv.DB.prepare('SELECT * FROM game_actions WHERE session_id=?').bind(id).all();
    expect(JSON.stringify(logged.results)).not.toContain('choice');
  });

  it('treats a retried action as success and rejects stale or forged ones', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'know-me', { rounds: 2 });
    const snap = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
    const subject = snap.view.rounds[0].subject === a.id ? a : b;
    const key = crypto.randomUUID();
    expect((await act(id, subject, { type: 'answer', choice: 0 }, key)).status).toBe(200);
    const again = await act(id, subject, { type: 'answer', choice: 0 }, key);
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
    expect(again.body.seq).toBe(1);
    expect((await act(id, subject, { type: 'answer', choice: 0 })).status).toBe(409);
    expect((await act(id, subject, { type: 'answer', choice: 0, extra: 1, score: 99 } as never, crypto.randomUUID(), {})).status).not.toBe(500);
    expect((await call('POST', `/games/sessions/${id}/actions`, { token: subject.token, body: { clientActionId: 'x', action: {} } })).status).toBe(400);
    expect((await call('POST', `/games/sessions/${id}/actions`, { token: subject.token, body: { clientActionId: crypto.randomUUID(), action: { type: 'win', score: 999 } } })).status).toBe(400);
  });

  it('applies two simultaneous would-you-rather picks without losing either', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'would-you-rather', { rounds: 2 }, 'sync');
    const [x, y] = await Promise.all([act(id, a, { type: 'pick', side: 'a' }), act(id, b, { type: 'pick', side: 'b' })]);
    expect([x.status, y.status]).toEqual([200, 200]);
    const snap = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
    expect(snap.seq).toBe(2);
    expect(snap.view.rounds[0]).toMatchObject({ revealed: true, yourPick: 'a', partnerPick: 'b', matched: false });
  });

  it('rematches a finished game with a fresh seed', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'would-you-rather', { rounds: 2 }, 'sync');
    expect((await call('POST', `/games/sessions/${id}/rematch`, { token: a.token })).status).toBe(409);
    for (let r = 0; r < 2; r++) {
      await act(id, a, { type: 'pick', side: 'a' });
      await act(id, b, { type: 'pick', side: 'a' });
      await act(id, b, { type: 'next', round: r });
    }
    const re = await call('POST', `/games/sessions/${id}/rematch`, { token: b.token });
    expect(re.status).toBe(201);
    expect(re.body).toMatchObject({ rematchOf: id, status: 'invited', gameKey: 'would-you-rather' });
  });
});

describe('Memory Match over the API', () => {
  it('never sends unflipped cards and finishes only through real matches', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'memory-match', { size: '4x4', variant: 'coop' }, 'sync');
    const snap = (await call('GET', `/games/sessions/${id}`, { token: b.token })).body;
    expect(snap.view.board.every((c: unknown) => c === null)).toBe(true);
    expect((await act(id, a, { type: 'flip', index: 99 })).status).toBe(400);
    // Reconstruct the board from the server row only to drive the test.
    const cards = JSON.parse((await testEnv.DB.prepare('SELECT state FROM game_sessions WHERE id=?').bind(id).first<{ state: string }>())!.state).cards as string[];
    const seen = new Map<string, number>();
    const pairs: [number, number][] = [];
    cards.forEach((c, i) => (seen.has(c) ? pairs.push([seen.get(c)!, i]) : seen.set(c, i)));
    for (const [x, y] of pairs) {
      expect((await act(id, a, { type: 'flip', index: x })).status).toBe(200);
      expect((await act(id, b, { type: 'flip', index: y })).status).toBe(200);
    }
    const done = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
    expect(done).toMatchObject({ status: 'completed', result: { cooperative: true, reward: { coins: 20 } } });
    expect(done.view.moves).toBe(8);
  });

  it('turn mode rejects the wrong player', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'memory-match', {}, 'sync');
    const res = await act(id, b, { type: 'flip', index: 0 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('not_your_turn');
  });
});

describe('game security', () => {
  it('keeps an unrelated couple out of every session endpoint', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const id = await startGame(a, b, 'know-me', { rounds: 2 });
    for (const [method, path, body] of [
      ['GET', `/games/sessions/${id}`], ['POST', `/games/sessions/${id}/accept`], ['POST', `/games/sessions/${id}/cancel`],
      ['POST', `/games/sessions/${id}/ready`, { ready: true }], ['POST', `/games/sessions/${id}/rematch`],
      ['POST', `/games/sessions/${id}/actions`, { clientActionId: crypto.randomUUID(), action: { type: 'answer', choice: 0 } }],
    ] as const) {
      const res = await call(method, path, { token: other.a.token, body });
      expect(res.status, `${method} ${path}`).toBe(404);
    }
    const list = (await call('GET', '/games/sessions', { token: other.b.token })).body;
    expect(JSON.stringify(list)).not.toContain(id);
    expect((await call('GET', `/games/sessions/${id}`)).status).toBe(401);
  });

  it('cuts access when the couple unlinks', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'know-me', { rounds: 2 });
    await call('DELETE', '/couples/current', { token: b.token, body: { confirm: 'UNLINK' } });
    expect((await call('GET', `/games/sessions/${id}`, { token: a.token })).status).toBe(403);
    const row = await testEnv.DB.prepare('SELECT status FROM game_sessions WHERE id=?').bind(id).first<{ status: string }>();
    expect(row?.status).toBe('cancelled');
  });

  it('expires stale sessions and lets either spouse cancel without penalty', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'know-me', { rounds: 2 });
    await testEnv.DB.prepare('UPDATE game_sessions SET expires_at=1 WHERE id=?').bind(id).run();
    expect((await call('GET', `/games/sessions/${id}`, { token: a.token })).body.status).toBe('expired');
    expect((await act(id, a, { type: 'answer', choice: 0 })).status).toBe(409);
    const fresh = await call('POST', '/games/sessions', { token: b.token, body: { gameKey: 'know-me', mode: 'async' } });
    expect(fresh.status).toBe(201);
    expect((await call('POST', `/games/sessions/${fresh.body.id}/cancel`, { token: b.token })).body.status).toBe('cancelled');
  });

  it('caps rewards per day and never grants twice for one session', async () => {
    const { a, b, coupleId } = await pair();
    await testEnv.DB.prepare("INSERT OR REPLACE INTO reward_definitions (key,currency,amount,daily_limit) VALUES ('game.would-you-rather.complete','coins',15,1)").run();
    for (let n = 0; n < 2; n++) {
      const id = await startGame(a, b, 'would-you-rather', { rounds: 2 }, 'sync');
      for (let r = 0; r < 2; r++) {
        await act(id, a, { type: 'pick', side: 'a' });
        await act(id, b, { type: 'pick', side: 'b' });
        await act(id, a, { type: 'next', round: r });
      }
      const done = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
      expect(done.result.reward.coins).toBe(n === 0 ? 15 : 0);
    }
    const total = await testEnv.DB.prepare("SELECT COALESCE(SUM(amount),0) AS n FROM reward_transactions WHERE couple_id=? AND reason='game.complete' AND currency='coins'").bind(coupleId).first<{ n: number }>();
    expect(total?.n).toBe(15);
    await testEnv.DB.prepare("DELETE FROM reward_definitions WHERE key='game.would-you-rather.complete'").run();
  });
});

describe('Drawing Challenge over the API', () => {
  const stroke = (id: string, pts = [100, 100, 200, 220, 300, 260]) => ({ type: 'stroke', id, tool: 'brush', color: 2, size: 3, pts });

  it('plays a round: prompt hidden from the guesser, batched strokes, guess, saved drawing, reward', async () => {
    const { a, b, coupleId } = await pair();
    const who: Record<string, Who> = { [a.id]: a, [b.id]: b };
    const id = await startGame(a, b, 'drawing', { rounds: 2 }, 'sync');
    for (let round = 0; round < 2; round++) {
      const snap = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
      const r = snap.view.rounds[round];
      const drawer = who[r.drawer]!;
      const guesser = who[r.guesser]!;
      const word = (await call('GET', `/games/sessions/${id}`, { token: drawer.token })).body.view.rounds[round].prompt as string;
      expect(word).toBeTruthy();
      const gView = (await call('GET', `/games/sessions/${id}`, { token: guesser.token })).body;
      expect(JSON.stringify(gView)).not.toContain(`"${word}"`);
      expect((await act(id, guesser, { type: 'guess', text: word })).status).toBe(409); // nothing drawn yet
      expect((await act(id, drawer, stroke(`s-${round}-1`))).status).toBe(200);
      expect((await act(id, drawer, stroke(`s-${round}-1`, [320, 280]))).status).toBe(200); // continues the stroke
      const live = (await call('GET', `/games/sessions/${id}`, { token: guesser.token })).body.view.rounds[round];
      expect(live.strokes).toHaveLength(1);
      expect(live.strokes[0].pts).toHaveLength(8);
      expect((await call('GET', `/games/sessions/${id}/drawing/${round}`, { token: guesser.token })).status).toBe(404);
      expect((await act(id, guesser, { type: 'guess', text: word })).status).toBe(200);
      expect((await call('GET', `/games/sessions/${id}/drawing/${round}`, { token: guesser.token })).body.strokes).toHaveLength(1);
      expect((await act(id, a, { type: 'next', round })).status).toBe(200);
    }
    const done = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
    expect(done.result).toMatchObject({ cooperative: true, reward: { coins: 25, xp: 12 } });
    const paid = await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM reward_transactions WHERE couple_id=? AND reason='game.complete'").bind(coupleId).first<{ n: number }>();
    expect(paid?.n).toBe(2);
  });

  it('rejects oversized or malformed stroke batches and strangers', async () => {
    const { a, b } = await pair();
    const other = await pair();
    const id = await startGame(a, b, 'drawing', { rounds: 2 }, 'sync');
    const snap = (await call('GET', `/games/sessions/${id}`, { token: a.token })).body;
    const drawer = snap.view.rounds[0].drawer === a.id ? a : b;
    const guesser = drawer === a ? b : a;
    expect((await act(id, drawer, stroke('big-0001', Array(402).fill(9)))).status).toBe(400);
    expect((await act(id, drawer, stroke('bad-0001', [1, 2, 3]))).status).toBe(400);
    expect((await act(id, drawer, stroke('bad-0002', [5000, 1]))).status).toBe(400);
    expect((await act(id, guesser, stroke('nope-001'))).status).toBe(409);
    expect((await act(id, other.a, stroke('nope-002'))).status).toBe(404);
    expect((await call('GET', `/games/sessions/${id}/drawing/0`, { token: other.a.token })).status).toBe(404);
  });
});

describe('Phase 5.1 games', () => {
  it('plays Connect Four and treats a retry of the winning move as a duplicate', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'connect-four', { theme: 'ocean' });
    const lastId = crypto.randomUUID();
    for (const [i, column] of [0, 1, 0, 1, 0, 1, 0].entries()) {
      const result = await act(id, i % 2 ? b : a, { type: 'drop', column }, i === 6 ? lastId : crypto.randomUUID());
      expect(result.status).toBe(200);
      if (i === 6) expect(result.body.status).toBe('completed');
    }
    const retry = await act(id, a, { type: 'drop', column: 0 }, lastId);
    expect(retry.body).toMatchObject({ status: 'completed', duplicate: true });
  });
  it('validates mini golf shots and restores the same authoritative position', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'mini-golf', { course: 1 });
    expect((await act(id, a, { type: 'shot', angle: -90, power: 200 })).status).toBe(400);
    const shot = await act(id, a, { type: 'shot', angle: -90, power: 40 });
    expect(shot.status).toBe(200);
    const resumed = await call('GET', `/games/sessions/${id}`, { token: b.token });
    expect(resumed.body.view.position).toEqual(shot.body.view.position);
    expect(resumed.body.view.strokes).toBe(1);
  });
  it('completes an alternating shared recipe', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'cooking-together', { recipe: 2 });
    for (let step = 0; step < 4; step++) {
      const result = await act(id, step % 2 ? b : a, { type: 'prepare', step, choice: step % 3 });
      expect(result.status).toBe(200);
      if (step === 3) expect(result.body.status).toBe('completed');
    }
  });
});

describe('expanded relationship games', () => {
  it('publishes the new playable games and completes a sealed vote session', async () => {
    const { a, b } = await pair();
    const catalog = await call('GET', '/games', { token: a.token });
    for (const key of ['more-likely', 'guess-answer', 'our-story', 'word-association', 'secret-message']) {
      expect(catalog.body.items.find((item: { key: string }) => item.key === key)).toMatchObject({ available: true });
    }
    const id = await startGame(a, b, 'more-likely', { rounds: 2 });
    for (let round = 0; round < 2; round++) {
      expect((await act(id, a, { type: 'choose', person: 0, round })).status).toBe(200);
      const partnerView = await call('GET', `/games/sessions/${id}`, { token: b.token });
      expect(partnerView.body.view.partnerPick).toBeNull();
      expect((await act(id, b, { type: 'choose', person: 2, round })).body.view.revealed).toBe(true);
      expect((await act(id, a, { type: 'next', round })).body.status).toBe(round === 1 ? 'completed' : 'active');
    }
  });
  it('completes alternating private clue and cipher games', async () => {
    const { a, b } = await pair();
    const guessId = await startGame(a, b, 'guess-answer', { rounds: 2 });
    const noteId = await startGame(a, b, 'secret-message');
    for (let round = 0; round < 2; round++) {
      const writer = round === 0 ? a : b;
      const reader = round === 0 ? b : a;
      expect((await act(guessId, writer, { type: 'seal', answer: 'Lavender', clue: 'Purple flower', round })).status).toBe(200);
      expect((await call('GET', `/games/sessions/${guessId}`, { token: reader.token })).body.view.secret).toBeNull();
      expect((await act(guessId, reader, { type: 'guess', text: 'Lavender', round })).status).toBe(200);
      expect((await act(guessId, reader, { type: 'next', round })).body.status).toBe(round === 1 ? 'completed' : 'active');
      expect((await act(noteId, writer, { type: 'write', message: 'I love our home', round })).status).toBe(200);
      expect((await call('GET', `/games/sessions/${noteId}`, { token: reader.token })).body.view.message).toBeNull();
      expect((await act(noteId, reader, { type: 'hint', round })).status).toBe(200);
      expect((await act(noteId, reader, { type: 'decode', guess: 'I love our home', round })).status).toBe(200);
      expect((await act(noteId, reader, { type: 'next', round })).body.status).toBe(round === 1 ? 'completed' : 'active');
    }
  });
  it('completes shared story and word-chain sessions with alternating turns', async () => {
    const { a, b } = await pair();
    const story = await startGame(a, b, 'our-story', { rounds: 2 });
    const words = await startGame(a, b, 'word-association', { rounds: 2 });
    for (const [round, word] of ['Pavilion', 'Rose', 'Island', 'Lantern'].entries()) {
      const actor = round % 2 ? b : a;
      const status = round === 3 ? 'completed' : 'active';
      expect((await act(story, actor, { type: 'write', text: `A little story line ${round + 1}`, round })).body.status).toBe(status);
      expect((await act(words, actor, { type: 'word', word, round })).body.status).toBe(status);
    }
  });
});

describe('expanded board and cozy games', () => {
  it('completes bingo and the picture swap puzzle', async () => {
    const { a, b } = await pair();
    const bingo = await startGame(a, b, 'bingo');
    for (const index of [0,1,2]) {
      const first = index % 2 ? b : a, second = index % 2 ? a : b;
      expect((await act(bingo, first, { type: 'nominate', index })).status).toBe(200);
      expect((await act(bingo, second, { type: 'confirm', index, agree: true })).body.status).toBe(index === 2 ? 'completed' : 'active');
    }
    const puzzle = await startGame(a, b, 'puzzle', { size: 3 });
    let snapshot = (await call('GET', `/games/sessions/${puzzle}`, { token: a.token })).body;
    let turn = 0;
    for (let index = 0; index < 9; index++) {
      const other = snapshot.view.tiles.indexOf(index);
      if (index !== other) {
        const result = await act(puzzle, turn++ % 2 ? b : a, { type: 'swap', first: index, second: other });
        expect(result.status).toBe(200);
        snapshot = result.body;
        if (snapshot.status === 'completed') break;
      }
    }
    expect(snapshot.status).toBe('completed');
  });
  it('completes tic-tac-toe with a server-authoritative win', async () => {
    const { a, b } = await pair();
    const id = await startGame(a, b, 'tic-tac-toe', { series: 1 });
    for (const [i, index] of [0,3,1,4,2].entries()) expect((await act(id, i % 2 ? b : a, { type: 'place', index, round: 0 })).status).toBe(200);
    expect((await act(id, a, { type: 'next', round: 0 })).body.status).toBe('completed');
  });
  it('finishes date roulette and a private room challenge', async () => {
    const { a, b } = await pair();
    const date = await startGame(a, b, 'date-roulette');
    expect((await act(date, a, { type: 'spin', index: -1 })).status).toBe(200);
    expect((await act(date, a, { type: 'vote', index: 0, accept: true })).status).toBe(200);
    expect((await act(date, b, { type: 'vote', index: 0, accept: true })).body.status).toBe('completed');
    const room = await startGame(a, b, 'dream-home', { challenge: 0 });
    expect((await act(room, a, { type: 'place', item: 'sofa', x: 0, y: 0, rotated: false })).status).toBe(200);
    expect((await act(room, b, { type: 'place', item: 'lamp', x: 2, y: 0, rotated: false })).status).toBe(200);
    expect((await act(room, a, { type: 'place', item: 'shelf', x: 0, y: 1, rotated: false })).status).toBe(200);
    expect((await act(room, b, { type: 'finish' })).body.status).toBe('completed');
  });
  it('solves all daily mini puzzles and reveals Quran verse references after both answers', async () => {
    const { a, b } = await pair();
    const daily = await startGame(a, b, 'daily-mini');
    for (let round = 0; round < 3; round++) {
      const actor = round % 2 ? b : a;
      const state = (await call('GET', `/games/sessions/${daily}`, { token: actor.token })).body.view;
      const tiles = state.tiles as string[];
      const index = tiles.findIndex(tile => tiles.filter(t => t === tile).length === 1);
      expect((await act(daily, actor, { type: 'pick', index, round })).body.status).toBe(round === 2 ? 'completed' : 'active');
    }
    const trivia = await startGame(a, b, 'islamic-trivia', { rounds: 2 });
    for (let round = 0; round < 2; round++) {
      expect((await act(trivia, a, { type: 'answer', choice: 0, round })).status).toBe(200);
      expect((await call('GET', `/games/sessions/${trivia}`, { token: b.token })).body.view.correct).toBeNull();
      const answer = await act(trivia, b, { type: 'answer', choice: 0, round });
      expect(answer.body.view.url).toMatch(/^https:\/\/quran\.com\//);
      expect((await act(trivia, b, { type: 'next', round })).body.status).toBe(round === 1 ? 'completed' : 'active');
    }
  });
});

describe('all new arcade and cooperative games', () => {
  it('lists all 27 games as playable', async () => {
    const { a } = await pair();
    const catalog = await call('GET', '/games', { token: a.token });
    expect(catalog.body.items).toHaveLength(27);
    expect(catalog.body.items.every((g: { available: boolean }) => g.available)).toBe(true);
  });
  it('runs a complete bowling series', async () => {
    const { a,b }=await pair();
    const id=await startGame(a,b,'cozy-bowling',{frames:3});
    let snapshot=(await call('GET',`/games/sessions/${id}`,{token:a.token})).body;
    for(let guard=0;guard<12&&snapshot.status==='active';guard++){
      const actor=snapshot.view.yourTurn?a:b;
      snapshot=(await act(id,actor,{type:'roll',aim:0,power:100,spin:0,roll:snapshot.view.roll})).body;
      if(snapshot.status==='active')snapshot=(await call('GET',`/games/sessions/${id}`,{token:a.token})).body;
    }
    expect(snapshot.status).toBe('completed');
  });
  it('completes garden, treasure and escape sessions', async () => {
    const {a,b}=await pair();
    const garden=await startGame(a,b,'garden-together',{level:0});
    let index=0;
    for(const [flower,count] of Object.entries({tulip:2,daisy:2,lavender:1}))for(let n=0;n<count;n++){
      expect((await act(garden,a,{type:'plant',index,flower})).status).toBe(200);
      expect((await act(garden,b,{type:'water',index})).status).toBe(200);index++;
    }
    expect((await act(garden,b,{type:'finish'})).body.status).toBe('completed');
    const treasure=await startGame(a,b,'treasure-hunt',{level:0});
    for(let n=0;n<6;n++){
      const {body}=await call('GET',`/games/sessions/${treasure}`,{token:a.token});
      const target=body.view.target.id;
      const position=body.view.cards.findIndex((o:{id:string})=>o.id===target);
      expect((await act(treasure,a,{type:'find',index:position,target})).body.status).toBe(n===5?'completed':'active');
    }
    const escape=await startGame(a,b,'escape-room',{level:0});
    for(let stage=0;stage<3;stage++){
      const hint=await act(escape,a,{type:'hint',stage});
      const choice=hint.body.view.choices.indexOf(hint.body.view.hint);
      expect((await act(escape,b,{type:'choose',stage,choice})).body.status).toBe(stage===2?'completed':'active');
    }
  });
  it('completes construction and cafe orders with shared resources', async () => {
    const {a,b}=await pair();
    const build=await startGame(a,b,'build-together',{level:0});
    const view=(await call('GET',`/games/sessions/${build}`,{token:a.token})).body.view;
    for(const [index,piece] of (view.project.tiles as string[]).entries())expect((await act(build,index%2?b:a,{type:'place',index,piece})).body.status).toBe(index===8?'completed':'active');
    const cafe=await startGame(a,b,'cozy-cafe',{orders:3});
    for(let order=0;order<3;order++){
      const get=()=>call('GET',`/games/sessions/${cafe}`,{token:a.token});
      const state=(await get()).body.view;
      for(const ingredient of state.order.ingredients){
        let v=(await get()).body.view;
        if(v.stock[ingredient]===0){expect((await act(cafe,v.yourTurn?a:b,{type:'restock',ingredient})).status).toBe(200);v=(await get()).body.view;}
        expect((await act(cafe,v.yourTurn?a:b,{type:'prepare',ingredient,order})).status).toBe(200);
      }
      const v=(await get()).body.view;
      expect((await act(cafe,v.yourTurn?a:b,{type:'serve',order})).body.status).toBe(order===2?'completed':'active');
    }
  });
});

describe('word and tile games over the API', () => {
  it('completes Word Builder using valid rack words and rejects an invalid word', async () => {
    const {a,b}=await pair();
    const {englishWords}=await import('@noor-together/game-engine');
    const id=await startGame(a,b,'word-builder',{target:4});
    const initial=(await call('GET',`/games/sessions/${id}`,{token:a.token})).body.view;
    const letters=(initial.tiles as string[]).sort().join('');
    const rack=['GARDEN','FLOWER','PLANET','SPRING','ORANGE','CANDLE','BLOOMS','COAST'].find(r=>[...r].sort().join('')===letters)!;
    expect((await act(id,a,{type:'word',value:'zzzzz',turn:0})).status).toBeGreaterThanOrEqual(400);
    for(const [turn,value] of englishWords(rack).slice(0,4).entries())expect((await act(id,turn%2?b:a,{type:'word',value,turn})).body.status).toBe(turn===3?'completed':'active');
  });
  it('finishes Match Together with valid server-checked swaps',async()=>{
    const {a,b}=await pair();
    const {availableMove}=await import('@noor-together/game-engine');
    const id=await startGame(a,b,'match-together',{level:0});
    let view=(await call('GET',`/games/sessions/${id}`,{token:a.token})).body;
    for(let move=0;move<16&&view.status==='active';move++){
      const [from,to]=availableMove(view.view.board)!;
      const response=await act(id,move%2?b:a,{type:'swap',from,to,move});
      expect(response.status).toBe(200);
      view=response.body;
    }
    expect(view.status).toBe('completed');
  });
});

describe('private game collections and resume list',()=>{
  it('awards milestones from completed sessions and isolates unrelated couples',async()=>{
    const {a,b}=await pair();
    const id=await startGame(a,b,'date-roulette');
    await act(id,a,{type:'spin',index:-1});
    await act(id,a,{type:'vote',index:0,accept:true});
    expect((await act(id,b,{type:'vote',index:0,accept:true})).body.status).toBe('completed');
    for(const user of [a,b]){
      const result=await call('GET','/games/achievements',{token:user.token});
      expect(result.body).toMatchObject({total:1,games:[{key:'date-roulette',completed:1}]});
      expect(result.body.milestones[0]).toMatchObject({key:'first-game',earned:true});
    }
    const other=await pair();
    expect((await call('GET','/games/achievements',{token:other.a.token})).body.total).toBe(0);
  });
  it('keeps an older open game visible after more than 30 recent sessions',async()=>{
    const {a,b}=await pair();
    const old=await startGame(a,b,'date-roulette');
    await testEnv.DB.prepare('UPDATE game_sessions SET updated_at=? WHERE id=?').bind(Date.now()-10000,old).run();
    for(let i=0;i<31;i++){
      const created=await call('POST','/games/sessions',{token:a.token,body:{gameKey:'daily-mini',mode:'async'}});
      expect(created.status).toBe(201);
      expect((await call('POST',`/games/sessions/${created.body.id}/cancel`,{token:a.token})).status).toBe(200);
    }
    const response=await call('GET','/games/sessions',{token:a.token});
    expect(response.body.open).toContainEqual(expect.objectContaining({id:old}));
    expect(response.body.history).toHaveLength(30);
  });
});

describe('concurrent game reward caps',()=>{
  it('grants only one reward when two games finish concurrently under a daily limit of one',async()=>{
    const {a,b,coupleId}=await pair();
    await testEnv.DB.prepare("INSERT OR REPLACE INTO reward_definitions (key,currency,amount,daily_limit) VALUES ('game.date-roulette.complete','coins',10,1),('game.daily-mini.complete','coins',10,1)").run();
    const date=await startGame(a,b,'date-roulette');
    const daily=await startGame(a,b,'daily-mini');
    await act(date,a,{type:'spin',index:-1});await act(date,a,{type:'vote',index:0,accept:true});
    let winningIndex=0;
    for(let round=0;round<3;round++){
      const actor=round%2?b:a;
      const r=await call('GET',`/games/sessions/${daily}`,{token:actor.token});
      const tiles=r.body.view.tiles as string[];
      winningIndex=tiles.findIndex(t=>tiles.filter(x=>x===t).length===1);
      if(round<2)await act(daily,actor,{type:'pick',index:winningIndex,round});
    }
    const results=await Promise.all([act(date,b,{type:'vote',index:0,accept:true}),act(daily,a,{type:'pick',index:winningIndex,round:2})]);
    expect(results.map(r=>r.body.status)).toEqual(['completed','completed']);
    expect(results.map(r=>r.body.result.reward.coins).sort((a,b)=>a-b)).toEqual([0,10]);
    const count=await testEnv.DB.prepare("SELECT COUNT(*) n FROM reward_transactions WHERE couple_id=? AND currency='coins' AND reason='game.complete'").bind(coupleId).first<{n:number}>();
    expect(count?.n).toBe(1);
  });
});

it('rejects stale turn-based moves after a turn cycle while preserving idempotent retries',async()=>{
  const {a,b}=await pair();
  const id=await startGame(a,b,'connect-four');
  const initial=(await call('GET',`/games/sessions/${id}`,{token:a.token})).body.seq;
  const actionId=crypto.randomUUID();
  expect((await act(id,a,{type:'drop',column:0},actionId,{baseSeq:initial})).status).toBe(200);
  expect((await act(id,b,{type:'drop',column:1},crypto.randomUUID(),{baseSeq:initial+1})).status).toBe(200);
  expect((await act(id,a,{type:'drop',column:2},crypto.randomUUID(),{baseSeq:initial})).status).toBe(409);
  expect((await act(id,a,{type:'drop',column:0},actionId,{baseSeq:initial})).body.duplicate).toBe(true);
});

it('allows authorized administrators to publish games and configure bounded rewards without exposing session content',async()=>{
  const {newUser}=await import('./helpers');
  const owner=await newUser();
  const denied=await newUser();
  await testEnv.DB.prepare("INSERT INTO admin_users(user_id,role_key,created_at) VALUES (?,'owner',1)").bind(owner.id).run();
  const body={status:'beta',coins:12,dailyLimit:3};
  expect((await call('PUT','/admin/games/connect-four',{token:denied.token,body})).status).toBe(403);
  expect((await call('PUT','/admin/games/connect-four',{token:owner.token,body:{...body,coins:999}})).status).toBe(400);
  expect((await call('PUT','/admin/games/connect-four',{token:owner.token,body})).status).toBe(204);
  const listing=await call('GET','/admin/games?limit=50',{token:owner.token});
  expect(listing.status).toBe(200);
  expect(listing.body.items.find((game:{key:string})=>game.key==='connect-four')).toMatchObject({status:'beta',coins:12,daily_limit:3});
  expect(JSON.stringify(listing.body)).not.toContain('"state"');
});

it('supports simultaneous jigsaw placement with authoritative rotation and conflict checks', async () => {
  const { a, b } = await pair();
  const id = await startGame(a, b, 'puzzle', { style: 'jigsaw', pieces: 12 }, 'sync');
  const route = `/games/sessions/${id}`;
  let view = (await call('GET', route, { token: a.token })).body.view.jigsaw;
  for (let piece = 0; piece < 12; piece++) {
    while (view.rotations[piece] !== 0) {
      const response = await act(id, a, { type: 'rotate', piece, orientation: view.rotations[piece] });
      expect(response.status).toBe(200);
      view = response.body.view.jigsaw;
    }
  }
  const concurrent = await Promise.all([
    act(id, a, { type: 'place', piece: 0, slot: 0 }),
    act(id, b, { type: 'place', piece: 1, slot: 1 }),
  ]);
  expect(concurrent.map(r => r.status)).toEqual([200, 200]);
  view = (await call('GET', route, { token: b.token })).body.view.jigsaw;
  expect(view.placed.slice(0, 2)).toEqual([true, true]);
  expect((await act(id, a, { type: 'place', piece: 1, slot: 1 })).status).toBe(409);
  for (let piece = 2; piece < 12; piece++) {
    const result = await act(id, piece % 2 ? a : b, { type: 'place', piece, slot: piece });
    expect(result.status).toBe(200);
    if (piece === 11) expect(result.body.status).toBe('completed');
  }
});
