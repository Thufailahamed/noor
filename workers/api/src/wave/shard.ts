/**
 * Layer 2: a presence shard. Holds the active sessions of the participants hashed to it, expires them with alarms,
 * and reports *aggregate counts* upward, never sessions.
 *
 * Participants are spread over shards by a hash of their counting key, not by geography. One person therefore lives
 * in exactly one shard, which makes worldwide distinct counts exact sums, and a dense region at Fajr spreads over
 * every shard instead of melting one. Region is an attribute counted inside each shard.
 *
 * Cost rules: a heartbeat is a memory update. Storage is written when a session starts, ends, changes phase, or its
 * lease moves by more than a minute. Nothing is written to D1. With no sessions the object sets no alarm and sleeps.
 */
import { isPublicWave, WAVE_CATEGORY, type PresenceJoinRequest, type PresencePhase, type PresenceSession } from '@noor/validation';
import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';
import { loadConfig, SHARD_MAPS, type PresenceConfig } from './config';
import { emptyCounts, type Counts } from './policy';
import type { ParticipationClaims } from './tokens';

export interface StoredSession {
  id: string;
  /** Participant (install) that owns it. */
  p: string;
  /** Counting key: what counts as one person. */
  k: string;
  requestId: string;
  wave: PresenceSession['wave'];
  mode: PresenceSession['mode'];
  region: PresenceSession['region'];
  startedAt: number;
  plannedEndAt: number | null;
  /** Open-ended sessions only: counted until here unless renewed. */
  leaseUntil: number;
  /** Hard end, whatever happens. */
  maxEndAt: number;
  phase: PresencePhase;
  lastSeen: number;
  version: number;
  state: PresenceSession['state'];
  endedAt: number | null;
  synthetic: boolean;
  /** Lease last written to storage, to skip writes for small moves. Not itself stored meaningfully. */
  storedLease?: number;
}

export type ShardResult<T> = { ok: true; data: T } | { ok: false; status: 400 | 403 | 404 | 409 | 429 | 503; code: string; message: string };
const fail = (status: 400 | 403 | 404 | 409 | 429 | 503, code: string, message: string) => ({ ok: false as const, status, code, message });

export interface ShardMetrics {
  joins: number;
  replays: number;
  renewals: number;
  ends: number;
  expiries: number;
  rejected: number;
  writes: number;
  /** Highest number of active sessions held at once since start. */
  peak: number;
}

export interface ChildReport {
  seq: number;
  at: number;
  counts: Counts;
  metrics: ShardMetrics;
  /** Number of reporting shards below this point, for status. */
  reporters: number;
  /** Reporters below this point that went silent and were dropped. Non-zero makes the snapshot "degraded". */
  degraded?: number;
}

/** How long ended sessions are remembered, so a repeated end or join answers the same. */
const TOMBSTONE_MS = 10 * 60_000;

/** FNV-1a: a stable, fast, non-cryptographic spread of counting keys over shards. */
export function shardIndex(countingKey: string, shards: number): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < countingKey.length; i++) {
    h ^= countingKey.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) % shards;
}

export const shardName = (map: number, index: number) => `s:${map}:${index}`;
export const groupName = (map: number, index: number) => `g:${map}:${Math.floor(index / SHARD_MAPS[map]!.groupSize)}`;

/** A session id carries its shard map version, so it can be found again after shards are split. */
export const sessionMap = (id: string): number | null => {
  const m = /^ws(\d+)_[\w-]{16,40}$/.exec(id);
  return m ? Number(m[1]) : null;
};

export function expiresAt(s: StoredSession): number {
  return s.plannedEndAt !== null ? Math.min(s.plannedEndAt, s.maxEndAt) : Math.min(s.leaseUntil, s.maxEndAt);
}

/** Counts for the sessions in one shard. Distinct by counting key at every level. */
export function countSessions(sessions: Iterable<StoredSession>, now: number, graceMs: number, includeSynthetic: boolean): Counts {
  const c = emptyCounts();
  const people = new Set<string>();
  const byWave = new Map<string, Set<string>>();
  const byRegion = new Map<string, Set<string>>();
  const byCell = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, key: string, k: string) => {
    let set = map.get(key);
    if (!set) map.set(key, (set = new Set()));
    set.add(k);
  };
  for (const s of sessions) {
    if (s.state !== 'active' || expiresAt(s) <= now || (s.synthetic && !includeSynthetic)) continue;
    const category = WAVE_CATEGORY[s.wave];
    if (!category) continue;
    c.sessions++;
    if (s.phase === 'foreground' && now - s.lastSeen <= graceMs) c.foreground++;
    else c.screenFree++;
    people.add(s.k);
    add(byWave, s.wave, s.k);
    if (s.mode === 'region' && s.region) {
      add(byRegion, s.region, s.k);
      add(byCell, `${s.region}|${category}`, s.k);
    }
  }
  c.participants = people.size;
  for (const [k, v] of byWave) (c.waves as Record<string, number>)[k] = v.size;
  for (const [k, v] of byRegion) (c.regions as Record<string, number>)[k] = v.size;
  for (const [k, v] of byCell) c.cells[k] = v.size;
  return c;
}

export function sessionView(s: StoredSession, config: PresenceConfig, now: number): PresenceSession {
  const live = s.state === 'active' && expiresAt(s) > now;
  return {
    id: s.id,
    wave: s.wave,
    mode: s.mode,
    region: s.region,
    state: live ? 'active' : s.state === 'active' ? 'expired' : s.state,
    phase: s.phase,
    startedAt: s.startedAt,
    plannedEndAt: s.plannedEndAt,
    expiresAt: expiresAt(s),
    endedAt: live ? null : (s.endedAt ?? expiresAt(s)),
    version: s.version,
    // Timed sessions need no renewal to stay counted; open-ended ones renew while on screen.
    heartbeatMs: live && s.phase === 'foreground' ? config.heartbeatMs : 0,
    serverTime: now,
  };
}

export class PresenceShard extends DurableObject<Env> {
  private sessions = new Map<string, StoredSession>();
  private byParticipant = new Map<string, Set<string>>();
  private joinsByKey = new Map<string, number[]>();
  private name: { map: number; index: number } | null = null;
  private dirty = false;
  private lastReport = { seq: 0, at: 0, empty: true };
  private metrics: ShardMetrics = { joins: 0, replays: 0, renewals: 0, ends: 0, expiries: 0, rejected: 0, writes: 0, peak: 0 };
  /** For development fault injection only. */
  private failing = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.name = (await ctx.storage.get<{ map: number; index: number }>('meta:name')) ?? null;
      // Operations counters survive the object being evicted and restarted.
      const saved = await ctx.storage.get<ShardMetrics>('meta:metrics');
      if (saved) this.metrics = { ...this.metrics, ...saved };
      const stored = await ctx.storage.list<StoredSession>({ prefix: 's:' });
      for (const s of stored.values()) this.index({ ...s, storedLease: s.leaseUntil });
    });
  }

  private index(s: StoredSession) {
    this.sessions.set(s.id, s);
    let set = this.byParticipant.get(s.p);
    if (!set) this.byParticipant.set(s.p, (set = new Set()));
    set.add(s.id);
  }

  private forget(s: StoredSession) {
    this.sessions.delete(s.id);
    const set = this.byParticipant.get(s.p);
    set?.delete(s.id);
    if (set && set.size === 0) this.byParticipant.delete(s.p);
  }

  private async save(s: StoredSession) {
    s.storedLease = s.leaseUntil;
    const plain: Partial<StoredSession> = { ...s };
    delete plain.storedLease;
    await this.ctx.storage.put(`s:${s.id}`, plain);
    this.metrics.writes++;
  }

  private async setName(map: number, index: number) {
    if (this.name?.map === map && this.name.index === index) return;
    this.name = { map, index };
    await this.ctx.storage.put('meta:name', this.name);
  }

  private activeCount(now: number) {
    let n = 0;
    for (const s of this.sessions.values()) if (s.state === 'active' && expiresAt(s) > now) n++;
    return n;
  }

  private ownActive(p: string, now: number): StoredSession[] {
    return [...(this.byParticipant.get(p) ?? [])].map((id) => this.sessions.get(id)!).filter((s) => s.state === 'active' && expiresAt(s) > now);
  }

  /** Marks counts as changed and makes sure an alarm will report them soon. */
  private async touch(config: PresenceConfig, now: number) {
    this.dirty = true;
    await this.plan(config, now);
  }

  private async plan(config: PresenceConfig, now: number) {
    let next = Infinity;
    for (const s of this.sessions.values()) {
      const at = s.state === 'active' ? expiresAt(s) : (s.endedAt ?? now) + TOMBSTONE_MS;
      if (at < next) next = at;
      // A foreground session drops to screen free when its grace passes; that changes the counts.
      if (s.state === 'active' && s.phase === 'foreground') next = Math.min(next, s.lastSeen + config.foregroundGraceMs + 1);
    }
    if (this.dirty) next = Math.min(next, now + config.shardFlushMs);
    else if (!this.lastReport.empty) next = Math.min(next, this.lastReport.at + config.keepaliveMs);
    if (next === Infinity) return;
    const current = await this.ctx.storage.getAlarm();
    if (current === null || current > next || current < now - 60_000) await this.ctx.storage.setAlarm(Math.max(next, now + 50));
  }

  async join(claims: ParticipationClaims, req: PresenceJoinRequest, map: number, index: number): Promise<ShardResult<PresenceSession>> {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    if (this.failing) return fail(503, 'presence_unavailable', 'Presence is unavailable');
    await this.setName(map, index);

    // The same request, retried: the same answer, counted once.
    for (const id of this.byParticipant.get(claims.p) ?? []) {
      const s = this.sessions.get(id)!;
      if (s.requestId === req.requestId) {
        this.metrics.replays++;
        return { ok: true, data: sessionView(s, config, now) };
      }
    }
    if (!isPublicWave(req.wave)) {
      this.metrics.rejected++;
      return fail(400, 'wave_not_public', 'This wave is always private');
    }
    if (req.durationMinutes !== null && req.durationMinutes > config.maxSessionMinutes) {
      this.metrics.rejected++;
      return fail(400, 'duration_too_long', 'That session is longer than allowed');
    }
    const recent = (this.joinsByKey.get(claims.k) ?? []).filter((t) => now - t < 10 * 60_000);
    if (recent.length >= config.limits.joinsPer10Min) {
      this.metrics.rejected++;
      return fail(429, 'too_many_joins', 'Please wait a little before joining again');
    }
    // Across an account's devices, a bounded number at once. They still count as one person.
    let others = 0;
    for (const s of this.sessions.values()) if (s.k === claims.k && s.p !== claims.p && s.state === 'active' && expiresAt(s) > now) others++;
    if (others >= config.limits.sessionsPerParticipant) {
      this.metrics.rejected++;
      return fail(409, 'too_many_sessions', 'Too many sessions are open on this account');
    }
    // One active session per install: a new join replaces the old one.
    for (const old of this.ownActive(claims.p, now)) {
      old.state = 'replaced';
      old.endedAt = now;
      old.version++;
      await this.save(old);
    }

    recent.push(now);
    this.joinsByKey.set(claims.k, recent);
    const maxEndAt = now + config.maxSessionMinutes * 60_000;
    const plannedEndAt = req.durationMinutes === null ? null : now + req.durationMinutes * 60_000;
    const s: StoredSession = {
      id: `ws${map}_${crypto.randomUUID().replaceAll('-', '')}`,
      p: claims.p,
      k: claims.k,
      requestId: req.requestId,
      wave: req.wave,
      mode: req.mode,
      region: req.mode === 'region' ? req.region : null,
      startedAt: now,
      plannedEndAt,
      leaseUntil: plannedEndAt ?? now + (req.phase === 'foreground' ? config.foregroundGraceMs : config.screenFreeLeaseMs),
      maxEndAt,
      phase: req.phase,
      lastSeen: now,
      version: 1,
      state: 'active',
      endedAt: null,
      synthetic: claims.s === 1,
    };
    this.index(s);
    await this.save(s);
    this.metrics.joins++;
    this.metrics.peak = Math.max(this.metrics.peak, this.activeCount(now));
    await this.touch(config, now);
    return { ok: true, data: sessionView(s, config, now) };
  }

  private owned(p: string, id: string): StoredSession | null {
    const s = this.sessions.get(id);
    // Someone else's session answers exactly like a missing one.
    return s && s.p === p ? s : null;
  }

  async renew(p: string, id: string, phase: PresencePhase): Promise<ShardResult<PresenceSession>> {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    if (this.failing) return fail(503, 'presence_unavailable', 'Presence is unavailable');
    const s = this.owned(p, id);
    if (!s) return fail(404, 'session_not_found', 'No such session');
    if (s.state !== 'active' || expiresAt(s) <= now) return { ok: true, data: sessionView(s, config, now) };
    if (now - s.lastSeen < config.limits.minRenewMs && phase === s.phase) {
      this.metrics.rejected++;
      return { ok: true, data: sessionView(s, config, now) };
    }
    const changed = phase !== s.phase || now - s.lastSeen > config.foregroundGraceMs;
    s.lastSeen = now;
    s.phase = phase;
    if (s.plannedEndAt === null) s.leaseUntil = Math.min(s.maxEndAt, now + (phase === 'foreground' ? config.foregroundGraceMs : config.screenFreeLeaseMs));
    if (changed) s.version++;
    this.metrics.renewals++;
    // Heartbeats stay in memory. Storage only follows phase changes and lease moves of more than a minute.
    if (changed || Math.abs(s.leaseUntil - (s.storedLease ?? 0)) > 60_000) await this.save(s);
    if (changed) await this.touch(config, now);
    else await this.plan(config, now);
    return { ok: true, data: sessionView(s, config, now) };
  }

  async end(p: string, id: string): Promise<ShardResult<PresenceSession>> {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    const s = this.owned(p, id);
    if (!s) return fail(404, 'session_not_found', 'No such session');
    if (s.state === 'active') {
      const live = expiresAt(s) > now;
      s.state = live ? 'ended' : 'expired';
      s.endedAt = live ? now : expiresAt(s);
      s.version++;
      await this.save(s);
      this.metrics.ends++;
      await this.touch(config, now);
    }
    return { ok: true, data: sessionView(s, config, now) };
  }

  /** The participant's newest session, active or recently ended. */
  async current(p: string): Promise<PresenceSession | null> {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    const mine = [...(this.byParticipant.get(p) ?? [])].map((id) => this.sessions.get(id)!);
    if (!mine.length) return null;
    mine.sort((a, b) => b.startedAt - a.startedAt);
    return sessionView(mine.find((s) => s.state === 'active' && expiresAt(s) > now) ?? mine[0]!, config, now);
  }

  /** Revokes every session of a participant, for identity revocation and account deletion. */
  async revoke(p: string): Promise<number> {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    let n = 0;
    for (const s of this.ownActive(p, now)) {
      s.state = 'ended';
      s.endedAt = now;
      s.version++;
      await this.save(s);
      n++;
    }
    if (n) await this.touch(config, now);
    return n;
  }

  async alarm() {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    const removals: string[] = [];
    let expired = 0;
    for (const s of this.sessions.values()) {
      if (s.state === 'active' && expiresAt(s) <= now) {
        s.state = 'expired';
        s.endedAt = expiresAt(s);
        s.version++;
        expired++;
        await this.save(s);
      } else if (s.state !== 'active' && (s.endedAt ?? 0) + TOMBSTONE_MS <= now) removals.push(s.id);
      // Grace passing changes foreground into screen free.
      else if (s.state === 'active' && s.phase === 'foreground' && now - s.lastSeen > config.foregroundGraceMs && now - s.lastSeen <= config.foregroundGraceMs + config.shardFlushMs * 2) this.dirty = true;
    }
    for (const id of removals) this.forget(this.sessions.get(id)!);
    if (removals.length) await this.ctx.storage.delete(removals.map((id) => `s:${id}`));
    if (expired) {
      this.metrics.expiries += expired;
      this.dirty = true;
    }
    for (const [k, times] of this.joinsByKey) if (times.every((t) => now - t >= 10 * 60_000)) this.joinsByKey.delete(k);

    const keepalive = !this.lastReport.empty && now - this.lastReport.at >= config.keepaliveMs;
    if ((this.dirty || keepalive) && this.name && !this.failing) {
      const counts = countSessions(this.sessions.values(), now, config.foregroundGraceMs, this.env.ENVIRONMENT !== 'production');
      const seq = Math.max(this.lastReport.seq + 1, now);
      try {
        const group = groupName(this.name.map, this.name.index);
        const parent = this.env.PRESENCE_AGGREGATOR.get(this.env.PRESENCE_AGGREGATOR.idFromName(group));
        await parent.report(shardName(this.name.map, this.name.index), { seq, at: now, counts, metrics: { ...this.metrics }, reporters: 1, degraded: 0 }, group);
        this.lastReport = { seq, at: now, empty: counts.sessions === 0 };
        this.dirty = false;
        // One small write per report (at most one per flush interval), never per join or heartbeat.
        await this.ctx.storage.put('meta:metrics', this.metrics);
      } catch (error) {
        // Try again on the next alarm. Counts are absolute, so a lost report is simply replaced.
        console.error(JSON.stringify({ event: 'wave_report_failed', shard: shardName(this.name.map, this.name.index), error: String(error) }));
      }
    }
    await this.plan(config, now);
  }

  /** Operational view, for the admin endpoint and tests. Aggregates only. */
  async inspect() {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    return { name: this.name, active: this.activeCount(now), held: this.sessions.size, counts: countSessions(this.sessions.values(), now, config.foregroundGraceMs, true), metrics: { ...this.metrics }, lastReport: this.lastReport };
  }

  /** Development fault injection. Refused in production by the route that calls it. */
  async simulateFailure(on: boolean) {
    this.failing = on;
    return on;
  }
}
