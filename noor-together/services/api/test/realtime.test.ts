import { parseRealtimeEvent, type RealtimeEvent } from '@noor-together/types';
import { describe, expect, it } from 'vitest';
import { call, newUser, pair, worker } from './helpers';

async function connect(ticket: string) {
  const response = await worker.fetch(
    new Request(`http://api.test/api/v1/realtime?ticket=${ticket}`, { headers: { upgrade: 'websocket' } }),
  );
  if (!response.webSocket)
    return { status: response.status, events: [] as RealtimeEvent[], closed: () => 0, socket: null };
  const socket = response.webSocket;
  const events: RealtimeEvent[] = [];
  let code = 0;
  socket.addEventListener('message', (m) => {
    const e = parseRealtimeEvent(String(m.data));
    if (e) events.push(e);
  });
  socket.addEventListener('close', (e) => (code = e.code));
  socket.accept();
  return { status: response.status, events, closed: () => code, socket };
}
const ticketFor = async (token: string) =>
  (await call('POST', '/realtime/ticket', { token })).body.ticket as string;
const until = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(check()).toBe(true);
};

describe('realtime', () => {
  it('delivers events to the couple only and closes on unlink', async () => {
    const one = await pair();
    const two = await pair();
    const a = await connect(await ticketFor(one.a.token));
    const other = await connect(await ticketFor(two.a.token));
    expect(a.status).toBe(101);
    await call('POST', '/moods', { token: one.b.token, body: { mood: 'joyful', note: 'do not broadcast' } });
    await until(() => a.events.some((e) => e.type === 'mood.updated'));
    expect(JSON.stringify(a.events)).not.toContain('do not broadcast');
    expect(other.events.some((e) => e.type === 'mood.updated')).toBe(false);
    await call('DELETE', '/couples/current', { token: one.b.token, body: { confirm: 'UNLINK' } });
    await until(() => a.closed() === 4003);
    other.socket?.close();
  });

  it('makes tickets single use and requires a couple', async () => {
    const { a } = await pair();
    const ticket = await ticketFor(a.token);
    const first = await connect(ticket);
    expect((await connect(ticket)).status).toBe(401);
    first.socket?.close();
    const solo = await newUser();
    expect((await call('POST', '/realtime/ticket', { token: solo.token })).status).toBe(403);
  });
});

it('commits exactly one concurrent edit, replays safely and isolates home snapshots', async () => {
  const { a, b } = await pair(),
    other = await pair();
  const peer = await connect(await ticketFor(b.token)),
    outside = await connect(await ticketFor(other.a.token));
  const read = async (token: string) => (await call('GET', '/home', { token })).body;
  const { revision, owned, ...layout } = await read(a.token);
  expect(owned).toHaveLength(12);
  expect((await read(b.token)).owned).toEqual(owned);
  const send = (token: string, body: unknown) => call('PUT', '/rooms/living/layout', { token, body });
  const edit = (name: string) => ({
    requestId: crypto.randomUUID(),
    baseVersion: revision,
    layout: { ...layout, name, items: layout.items.slice(1) },
  });
  const one = edit('First'),
    two = edit('Second');
  expect((await send(other.a.token, one)).status).toBe(400);
  const bad = edit('Duplicate');
  bad.layout.items.push(bad.layout.items[0]);
  expect((await send(a.token, bad)).status).toBe(400);
  const results = await Promise.all([send(a.token, one), send(b.token, two)]);
  expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  const winner = results[0]!.status === 200;
  expect((await (winner ? send(a.token, one) : send(b.token, two))).body.revision).toBe(1);
  await until(() => peer.events.some((e) => e.type === 'home.changed' && e.data.revision === 1));
  expect(outside.events.some((e) => e.type === 'home.changed')).toBe(false);
  peer.socket?.close();
  const fresh = await connect(await ticketFor(b.token));
  expect(await read(b.token)).toEqual(await read(a.token));
  expect((await read(b.token)).items).toHaveLength(7);
  expect((await read(other.a.token)).revision).toBe(0);
  fresh.socket?.close();
  outside.socket?.close();
});

it('shares adoption, care and garden, isolates peers and serializes ribbon purchases', async () => {
  const { a, b } = await pair(),
    other = await pair();
  const peer = await connect(await ticketFor(b.token)),
    outside = await connect(await ticketFor(other.a.token));
  const send = (token: string, revision: number, action: unknown, requestId = crypto.randomUUID()) =>
    call('POST', '/world', { token, body: { revision, requestId, action } });
  const read = async (token: string, path = '/world') => (await call('GET', path, { token })).body;
  const key = crypto.randomUUID(),
    proposal = { kind: 'propose', name: 'Misty', nature: 'Calm' };
  expect((await call('GET', '/world')).status).toBe(401);
  expect((await send(a.token, 0, { ...proposal, name: ' ' })).status).toBe(400);
  expect((await send(a.token, 0, proposal, key)).status).toBe(200);
  await until(() => peer.events.some((e) => e.type === 'world.changed'));
  expect((await send(a.token, 0, proposal, key)).status).toBe(200);
  expect((await send(a.token, 1, { kind: 'confirm' })).status).toBe(409);
  expect((await send(b.token, 1, { kind: 'confirm' })).body.pet.name).toBe('Misty');
  expect((await send(a.token, 2, { kind: 'wear' })).status).toBe(409);
  const both = await Promise.all([a, b].map((u) => send(u.token, 2, { kind: 'buy' })));
  expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
  expect((await send(a.token, 3, { kind: 'wear' })).body.pet.ribbon).toBe(true);
  const rose = (await send(a.token, 4, { kind: 'plant', name: 'June', date: '2025-06-01', note: 'Our day' })).body
    .plants[0];
  const water = { kind: 'water', id: rose.id };
  expect((await send(other.a.token, 0, water)).status).toBe(409);
  expect((await send(b.token, 5, water)).body.plants[0].water).toBe(1);
  expect((await send(a.token, 6, water)).body.today.water).toHaveLength(2);
  expect((await read(a.token, '/rewards')).coins).toBe(565);
  expect((await read(b.token)).plants[0].water).toBe(1);
  expect((await read(other.a.token)).revision).toBe(0);
  expect(outside.events.some((e) => e.type === 'world.changed')).toBe(false);
  expect((await read(a.token, '/home')).owned).toHaveLength(12);
  peer.socket?.close();
  outside.socket?.close();
});
it('requires progression and joint approval for each additional species', async () => {
  const { a, b } = await pair();
  let revision = 0;
  async function act(token: string, action: unknown, status = 200) {
    const r = await call('POST', '/world', { token, body: { requestId: crypto.randomUUID(), action, revision } });
    expect(r.status).toBe(status);
    if (status === 200) revision++;
    return r.body;
  }
  const proposal = { kind: 'propose', name: 'Maple', nature: 'Playful', species: 'maple' };
  await act(a.token, proposal);
  const cat = (await act(b.token, { kind: 'confirm' })).pet;
  const bunny = { ...proposal, species: 'honey', name: 'Honey' };
  await act(b.token, bunny, 409);
  await act(a.token, { kind: 'play' });
  await act(a.token, { kind: 'brush' });
  await act(a.token, { kind: 'plant', name: 'Light', note: '', date: '2025-01-01' });
  await act(b.token, bunny);
  expect((await act(a.token, { kind: 'confirm' })).pet.species).toBe('honey');
  expect((await act(b.token, { kind: 'visit', id: cat.id })).pet.name).toBe('Maple');
  await act(a.token, proposal, 409);
  await act(a.token, { kind: 'portrait', frame: 12 }, 400);
  await act(a.token, { kind: 'portrait', frame: 9 });
  expect((await call('GET', '/world', { token: b.token })).body.pet.portraits[0].frame).toBe(9);
  await act(a.token, { kind: 'buy', amount: -10 }, 400);
});
it('serializes flower cards, recovers lost acknowledgments and restricts opening to the recipient', async () => {
  const { a, b } = await pair(),
    other = await pair();
  const post = (token: string, revision: number, action: unknown, requestId = crypto.randomUUID()) =>
    call('POST', '/world', { token, body: { revision, action, requestId } });
  const gift = { kind: 'gift', flower: 'Rose', message: 'A quiet morning' };
  expect((await post(a.token, 0, gift)).status).toBe(409);
  const plant = (await post(a.token, 0, { kind: 'plant', name: 'Our day', date: '2025-01-01', note: '' })).body
    .plants[0];
  expect((await post(b.token, 1, { kind: 'feature', id: plant.id })).body.featured).toBe(plant.id);
  const key = crypto.randomUUID();
  const send = () => post(a.token, 2, gift, key);
  const pairResults = await Promise.all([send(), send()]);
  expect(pairResults.map((r) => r.status)).toEqual([200, 200]);
  const card = pairResults[0]!.body.gifts[0];
  const open = { kind: 'openGift', id: card.id };
  expect((await post(b.token, 3, { kind: 'displayGift', id: card.id })).status).toBe(409);
  expect((await post(a.token, 3, open)).status).toBe(409);
  expect((await post(other.a.token, 0, open)).status).toBe(409);
  expect((await post(b.token, 3, open)).body.gifts[0].opened).toBeTruthy();
  expect((await post(b.token, 4, open)).status).toBe(409);
  expect((await send()).body.gifts).toHaveLength(1);
  expect((await post(a.token, 2, { ...gift, message: 'changed' }, key)).status).toBe(409);
  expect((await call('GET', '/rewards', { token: b.token })).body.coins).toBe(530);
  const water = { kind: 'water', id: plant.id };
  expect((await post(b.token, 4, water)).status).toBe(200);
  expect((await post(b.token, 5, water)).status).toBe(409);
  expect((await post(b.token, 5, { kind: 'displayGift', id: card.id })).body.displayedGift).toBe(card.id);
});
it('guards silk unlocks, charges once across spouses and retains portrait colors', async () => {
  const { a, b } = await pair();
  const post = (token: string, revision: number, action: unknown) =>
    call('POST', '/world', { token, body: { revision, action, requestId: crypto.randomUUID() } });
  const lake = { kind: 'tailor', silk: 'Lake' };
  await post(a.token, 0, { kind: 'propose', species: 'snow', name: 'Snow', nature: 'Curious' });
  await post(b.token, 1, { kind: 'confirm' });
  expect((await post(a.token, 2, lake)).status).toBe(409);
  await post(a.token, 2, { kind: 'buy' });
  expect((await post(a.token, 3, lake)).status).toBe(409);
  await post(a.token, 3, { kind: 'play' });
  await post(a.token, 4, { kind: 'brush' });
  await post(a.token, 5, { kind: 'plant', flower: 'Rose', name: 'Rose', date: '2026-01-01', note: '' });
  expect((await post(a.token, 6, { ...lake, silk: 'Rose', price: -1 })).status).toBe(400);
  const race = await Promise.all([post(a.token, 6, lake), post(b.token, 6, lake)]);
  expect(race.map((r) => r.status).sort()).toEqual([200, 409]);
  expect((await post(a.token, 7, { kind: 'portrait', frame: 8 })).body.pet.portraits[0].silk).toBe('Lake');
  expect((await post(b.token, 8, lake)).body.silks).toEqual(['Rose', 'Lake']);
  expect((await call('GET', '/rewards', { token: b.token })).body.coins).toBe(405);
});
