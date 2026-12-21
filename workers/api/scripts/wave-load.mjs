#!/usr/bin/env node
/**
 * Wave presence load test with synthetic clients.
 *
 *   node scripts/wave-load.mjs --base http://127.0.0.1:8799 --participants 1000 --sockets 200 --concurrency 50
 *
 * What it does, against a local `wrangler dev` (or staging, with --staging and WAVE_SYNTHETIC_KEY set):
 *   1. creates anonymous identities marked synthetic,
 *   2. opens WebSocket listeners and waits for their first snapshot,
 *   3. joins one public session per identity (a mix of waves, regional and global),
 *   4. measures how long until the listeners see the new worldwide count,
 *   5. sends one foreground renewal per session (a heartbeat round),
 *   6. ends every session and measures how long until the count drops back,
 * and prints latency percentiles, error codes and the server's own metrics as JSON.
 *
 * Safety:
 *   - Every client sends the synthetic header. The server refuses synthetic clients in production outright, and
 *     excludes them from production counts in any case (see src/wave/shard.ts countSessions).
 *   - The script refuses any host other than localhost unless --staging is given, and refuses hostnames that look
 *     like production.
 *   - Locally it gives each client its own cf-connecting-ip so the per-IP identity limit models many phones rather
 *     than one. Cloudflare overwrites that header at the edge, so this does nothing against a deployed worker.
 */
import { performance } from 'node:perf_hooks';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => {
    if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : 'true']);
    return acc;
  }, []),
);
const BASE = (args.base ?? 'http://127.0.0.1:8799').replace(/\/$/, '');
const PARTICIPANTS = Number(args.participants ?? 100);
const SOCKETS = Number(args.sockets ?? 50);
const CONCURRENCY = Number(args.concurrency ?? 25);
const OUT = args.out ?? null;
const KEY = process.env.WAVE_SYNTHETIC_KEY ?? 'local-synthetic';
const host = new URL(BASE).hostname;
const local = host === '127.0.0.1' || host === 'localhost';
if (!local && args.staging !== 'true') throw new Error('Refusing a non-local target without --staging');
if (/prod|api\.noor/i.test(host)) throw new Error('Refusing what looks like production');

const API = `${BASE}/api/v1/wave`;
const WAVES = ['global-quran', 'fajr-awakening', 'maghrib', 'morning-adhkar', 'friday-kahf', 'tahajjud'];
const REGIONS = ['south-asia', 'middle-east', 'southeast-asia', 'west-africa', 'western-europe', 'north-america', 'east-africa', 'north-africa'];

const errors = new Map();
const note = (code) => errors.set(code, (errors.get(code) ?? 0) + 1);
const ip = (i) => `10.${(i >> 16) & 255}.${(i >> 8) & 255}.${i & 255}`;

function percentiles(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
  return { n: s.length, p50: +at(50).toFixed(1), p95: +at(95).toFixed(1), p99: +at(99).toFixed(1), max: +s[s.length - 1].toFixed(1) };
}

async function pool(n, worker) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, n) }, async () => {
      while (next < n) await worker(next++);
    }),
  );
}

async function call(method, path, { token, body, i } = {}) {
  const started = performance.now();
  try {
    const res = await fetch(API + path, {
      method,
      headers: {
        'x-wave-synthetic': KEY,
        ...(token ? { 'x-wave-token': token } : null),
        ...(body ? { 'content-type': 'application/json' } : null),
        ...(local && i !== undefined ? { 'cf-connecting-ip': ip(i) } : null),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const ms = performance.now() - started;
    const json = await res.json().catch(() => null);
    if (!res.ok) note(`${method} ${path.replace(/ws\d+_[0-9a-f]+/, ':id')} ${res.status} ${json?.error?.code ?? ''}`);
    return { ok: res.ok, ms, json };
  } catch (e) {
    note(`${method} network ${e?.cause?.code ?? e?.name}`);
    return { ok: false, ms: performance.now() - started, json: null };
  }
}

function listener(i) {
  // Node's WebSocket accepts headers; locally each listener gets its own address, like a separate phone.
  const ws = new globalThis.WebSocket(`${BASE.replace(/^http/, 'ws')}/api/v1/wave/realtime`, local ? { headers: { 'cf-connecting-ip': ip(1_000_000 + i) } } : undefined);
  const l = { ws, snapshot: null, firstAt: null, messages: 0, bytes: 0, gaps: 0, opened: performance.now(), watchers: [] };
  ws.addEventListener('open', () => ws.send(JSON.stringify({ t: 'hello', protocol: 1, channels: ['global', 'regions', 'waves', 'status'], version: null })));
  ws.addEventListener('message', (e) => {
    if (e.data === 'pong') return;
    l.messages++;
    l.bytes += e.data.length;
    const m = JSON.parse(e.data);
    if (m.t === 'snapshot') {
      l.snapshot = m.snapshot;
      l.firstAt ??= performance.now();
    } else if (m.t === 'delta' && l.snapshot) {
      if (m.delta.base !== l.snapshot.version) {
        l.gaps++;
        ws.send(JSON.stringify({ t: 'sync' }));
        return;
      }
      l.snapshot = { ...l.snapshot, version: m.delta.version, asOf: m.delta.asOf, global: m.delta.global ?? l.snapshot.global, status: m.delta.status ?? l.snapshot.status };
    }
    for (const w of [...l.watchers]) w();
  });
  ws.addEventListener('error', () => note('ws error'));
  return l;
}

/** Resolves with the time (ms from `since`) at which each listener's worldwide count satisfies `test`. */
function until(listeners, test, since, timeoutMs) {
  return Promise.all(
    listeners.map(
      (l) =>
        new Promise((resolve) => {
          const check = () => {
            if (l.snapshot && test(l.snapshot.global)) {
              l.watchers = l.watchers.filter((w) => w !== check);
              resolve(performance.now() - since);
              return true;
            }
            return false;
          };
          if (check()) return;
          l.watchers.push(check);
          setTimeout(() => {
            l.watchers = l.watchers.filter((w) => w !== check);
            resolve(null);
          }, timeoutMs);
        }),
    ),
  );
}

const report = { target: local ? 'local wrangler dev (workerd)' : host, participants: PARTICIPANTS, sockets: SOCKETS, concurrency: CONCURRENCY, startedAt: new Date().toISOString() };
const t0 = performance.now();

// 1. Identities
const identities = new Array(PARTICIPANTS);
const identityMs = [];
await pool(PARTICIPANTS, async (i) => {
  const r = await call('POST', '/identity', { i });
  identityMs.push(r.ms);
  if (r.ok) identities[i] = r.json.token;
});
report.identity = percentiles(identityMs);

// 2. Listeners
const before = (await call('GET', '/presence')).json?.snapshot?.global ?? null;
const listeners = Array.from({ length: SOCKETS }, (_, i) => listener(i));
const firstSnapshot = await Promise.all(
  listeners.map(
    (l) =>
      new Promise((resolve) => {
        const done = () => resolve(l.firstAt ? l.firstAt - l.opened : null);
        if (l.snapshot) return done();
        l.watchers.push(() => l.snapshot && done());
        setTimeout(done, 20_000);
      }),
  ),
);
report.socketFirstSnapshot = percentiles(firstSnapshot.filter((x) => x !== null));
report.socketsWithoutSnapshot = firstSnapshot.filter((x) => x === null).length;

// 3. Joins
const sessions = new Array(PARTICIPANTS);
const joinMs = [];
const joinStart = performance.now();
await pool(PARTICIPANTS, async (i) => {
  if (!identities[i]) return;
  const regional = i % 10 < 7;
  const r = await call('POST', '/sessions', {
    token: identities[i],
    i,
    body: {
      requestId: randomUUID(),
      wave: WAVES[i % WAVES.length],
      mode: regional ? 'region' : 'global',
      region: regional ? REGIONS[i % REGIONS.length] : null,
      durationMinutes: i % 3 === 0 ? null : 30,
      phase: i % 4 === 0 ? 'screen-free' : 'foreground',
    },
  });
  joinMs.push(r.ms);
  if (r.ok) sessions[i] = r.json.session.id;
});
const joinEnd = performance.now();
report.join = { ...percentiles(joinMs), perSecond: +((joinMs.length / (joinEnd - joinStart)) * 1000).toFixed(1) };
const joined = sessions.filter(Boolean).length;
report.joined = joined;

// 4. Propagation to listeners: the count reaches at least 90% of what joined (it is rounded down).
const target = Math.floor(((before?.participants ?? 0) + joined) * 0.9);
const seen = await until(listeners, (g) => (g.participants ?? 0) >= target, joinEnd, 60_000);
report.propagationAfterLastJoin = percentiles(seen.filter((x) => x !== null));
report.listenersThatNeverSawTheCount = seen.filter((x) => x === null).length;
report.countSeen = listeners[0]?.snapshot?.global ?? null;

// 5. A heartbeat round
const renewMs = [];
await pool(PARTICIPANTS, async (i) => {
  if (!sessions[i]) return;
  const r = await call('POST', `/sessions/${sessions[i]}/renew`, { token: identities[i], i, body: { phase: 'foreground' } });
  renewMs.push(r.ms);
});
report.renew = percentiles(renewMs);

// 6. Ends
const endMs = [];
const endStart = performance.now();
await pool(PARTICIPANTS, async (i) => {
  if (!sessions[i]) return;
  const r = await call('POST', `/sessions/${sessions[i]}/end`, { token: identities[i], i });
  endMs.push(r.ms);
});
const endEnd = performance.now();
report.end = { ...percentiles(endMs), perSecond: +((endMs.length / (endEnd - endStart)) * 1000).toFixed(1) };
const back = before?.participants ?? null;
const cleared = await until(listeners, (g) => (back === null ? g.participants === null : (g.participants ?? 0) <= back), endEnd, 60_000);
report.propagationAfterLastEnd = percentiles(cleared.filter((x) => x !== null));

report.socketMessages = listeners.reduce((n, l) => n + l.messages, 0);
report.socketKilobytes = +(listeners.reduce((n, l) => n + l.bytes, 0) / 1024).toFixed(1);
report.socketGaps = listeners.reduce((n, l) => n + l.gaps, 0);
for (const l of listeners) l.ws.close();

const metrics = process.env.WAVE_ADMIN_TOKEN
  ? await fetch(`${API}/admin/metrics`, { headers: { authorization: `Bearer ${process.env.WAVE_ADMIN_TOKEN}` } })
      .then((r) => r.json())
      .catch(() => null)
  : null;
report.serverMetrics = metrics;
report.errors = Object.fromEntries(errors);
report.totalSeconds = +((performance.now() - t0) / 1000).toFixed(1);

const text = JSON.stringify(report, null, 2);
console.log(text);
if (OUT) writeFileSync(OUT, text + '\n');
process.exit(0);
