#!/usr/bin/env node
/**
 * Seeds a LOCAL test couple with data for every native widget (Phase 9 device checks).
 * Local development only: talks to the local API and reads verification codes from the local D1 dev_outbox.
 *
 *   node scripts/seed-widget-demo.mjs [http://localhost:8791]
 *
 * Test accounts (local only, safe to reset):
 *   widget-demo-a@example.test / widget-demo-b@example.test, password below.
 */
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const API = `${process.argv[2] ?? 'http://localhost:8791'}/api/v1`;
const PASSWORD = 'widget demo local only';
const apiDir = join(dirname(fileURLToPath(import.meta.url)), '../services/api');

async function call(method, path, { token, body } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID(), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
const must = (r, what) => { if (r.status >= 300) throw new Error(`${what}: ${r.status} ${JSON.stringify(r.body)}`); return r.body; };

function latestCode(email) {
  const out = execFileSync('npx', ['wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', `SELECT code FROM dev_outbox WHERE recipient='${email}' ORDER BY rowid DESC LIMIT 1`], { cwd: apiDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  return JSON.parse(out)[0].results[0].code;
}

async function account(email, name) {
  let r = await call('POST', '/auth/login', { body: { email, password: PASSWORD } });
  if (r.status !== 200) {
    r = await call('POST', '/auth/register', { body: { email, password: PASSWORD, displayName: name } });
    const token = must(r, 'register').tokens.accessToken;
    must(await call('POST', '/auth/verify-email', { token, body: { code: latestCode(email) } }), 'verify');
    await call('PATCH', '/users/me/profile', { token, body: { displayName: name, timeZone: 'Asia/Dubai' } });
    must(await call('POST', '/users/me/onboarding-complete', { token }), 'onboarding');
    return { token, fresh: true };
  }
  return { token: r.body.tokens.accessToken, fresh: false };
}

const a = await account('widget-demo-a@example.test', 'Aisha');
const b = await account('widget-demo-b@example.test', 'Bilal');
const paired = (await call('GET', '/world', { token: b.token })).status === 200;
if (!paired) {
  must(await call('POST', '/couples', { token: a.token, body: { weddingDate: '2019-03-14' } }), 'couple');
  const inv = must(await call('POST', '/invitations', { token: a.token }), 'invite');
  must(await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code } }), 'join');
  must(await call('POST', `/invitations/${inv.id}/accept`, { token: a.token }), 'accept');
  const send = (token, revision, action) => call('POST', '/world', { token, body: { revision, requestId: crypto.randomUUID(), action } });
  must(await send(a.token, 0, { kind: 'propose', name: 'Misty', nature: 'Calm' }), 'pet propose');
  must(await send(b.token, 1, { kind: 'confirm' }), 'pet confirm');
}

must(await call('POST', '/love-notes', { token: a.token, body: { title: 'Good morning', body: 'Thank you for the tea this morning. You make ordinary days feel special.' } }), 'note');
const heart = Array.from({ length: 120 }, (_, i) => {
  const t = (i / 119) * Math.PI * 2;
  return { x: 0.5 + 0.026 * 16 * Math.sin(t) ** 3, y: 0.45 - 0.026 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) };
});
const drawing = must(await call('POST', '/drawings', { token: a.token, body: { title: 'For you', strokes: [{ color: '#D45D8C', width: 6, points: heart }], background: 'cream', width: 320, height: 420 } }), 'drawing');
must(await call('POST', `/drawings/${drawing.id}/send`, { token: a.token }), 'send drawing');
const today = new Date().toISOString().slice(0, 10);
for (const title of ['Buy dates and milk', 'Call Mama', 'Water the plants', 'Book the car service'])
  must(await call('POST', '/life/tasks', { token: a.token, body: { title, dueDate: today, scope: 'shared', visibility: 'shared' } }), 'task');

must(await call('PATCH', '/deen/prayer/settings', { token: b.token, body: { method: 'Dubai', locationMode: 'manual', latitude: 25.2048, longitude: 55.2708, locationLabel: 'Dubai', timeZone: 'Asia/Dubai' } }), 'prayer settings');
must(await call('PUT', '/widgets/privacy', { token: b.token, body: { showLoveNotes: true, showDrawings: true, showSpouseName: true } }), 'privacy');
const existing = must(await call('GET', '/widgets/configurations', { token: b.token }), 'configs').items;
const designs = [
  ['our-pet', 'Misty', 'systemMedium', 'warm-ivory'], ['love-notes', 'Notes', 'systemMedium', 'blossom-pink'],
  ['love-canvas', 'Canvas', 'systemSmall', 'blossom-pink'], ['together-since', 'Since our nikah', 'systemSmall', 'azure-blue'],
  ['thinking-of-you', 'Thinking of you', 'systemMedium', 'blossom-pink'], ['prayer-times', 'Prayer', 'systemMedium', 'emerald-deen'],
  ['our-tasks', 'Today', 'systemMedium', 'azure-blue'],
];
for (const [kind, name, size, themeKey] of designs) {
  if (existing.some((c) => c.kind === kind && c.platform === 'ios')) continue;
  must(await call('POST', '/widgets/configurations', { token: b.token, body: { kind, name, size, themeKey, platform: 'ios' } }), `design ${kind}`);
}
const snaps = must(await call('GET', '/widgets/snapshots', { token: b.token }), 'snapshots');
console.log(snaps.snapshots.map((s) => `${s.widgetKind}: ${s.state}/${s.privacy}`).join('\n'));
