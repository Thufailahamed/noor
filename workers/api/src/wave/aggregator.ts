/**
 * Layers 3 and 4: aggregation.
 *
 * One class plays two parts, chosen by its name:
 * - a *group* ("g:<map>:<n>") merges the reports of a fixed set of shards and forwards one report upward;
 * - the *global* aggregator ("global") merges the groups, applies the privacy policy, versions the public snapshot
 *   and pushes it to the realtime hubs.
 *
 * Reports carry absolute counts with a sequence number, never increments. A repeated, late or out-of-order report
 * is simply ignored, a lost one is replaced by the next, and counts can neither drift nor go negative. A reporter
 * silent past `staleAfterMs` is dropped and the snapshot says "degraded" until it is back.
 *
 * Fan-in is bounded: 32 shards report to 4 groups every few seconds at most, and the global object hears from 4
 * groups. Individual joins and heartbeats never reach this layer.
 */
import { PRESENCE_PROTOCOL, type PresenceSnapshot } from '@noor/validation';
import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';
import { loadConfig, type PresenceConfig } from './config';
import { emptyCounts, mergeCounts, publish, type Counts } from './policy';
import type { ChildReport, ShardMetrics } from './shard';

export const GLOBAL = 'global';
/** Hubs hear from the global aggregator at least this often, so clients can tell live from stale. */
const PUSH_KEEPALIVE_MS = 30_000;

const sumMetrics = (list: readonly ShardMetrics[]): ShardMetrics =>
  list.reduce(
    (a, m) => ({
      joins: a.joins + m.joins,
      replays: a.replays + m.replays,
      renewals: a.renewals + m.renewals,
      ends: a.ends + m.ends,
      expiries: a.expiries + m.expiries,
      rejected: a.rejected + m.rejected,
      writes: a.writes + m.writes,
      peak: a.peak + m.peak,
    }),
    { joins: 0, replays: 0, renewals: 0, ends: 0, expiries: 0, rejected: 0, writes: 0, peak: 0 },
  );

export const emptySnapshot = (version: number, now: number, status: PresenceSnapshot['status'] = 'ok'): PresenceSnapshot => ({
  protocol: PRESENCE_PROTOCOL,
  version,
  asOf: now,
  status,
  global: { anyone: false, participants: null, sessions: null, foreground: null, screenFree: null },
  waves: [],
  regions: [],
});

export class PresenceAggregator extends DurableObject<Env> {
  private role: { name: string } | null = null;
  private children = new Map<string, ChildReport>();
  /** Reporters dropped for silence, and when. */
  private lost = new Map<string, number>();
  private dirty = false;
  private lastForward = { seq: 0, at: 0, empty: true };
  // Global only.
  private snapshot: PresenceSnapshot | null = null;
  private shown = new Set<string>();
  private content = '';
  private hubs = new Set<string>();
  private lastPush = 0;
  private updateLatency: number[] = [];

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      this.role = (await ctx.storage.get<{ name: string }>('meta:role')) ?? null;
      for (const [key, value] of await ctx.storage.list<ChildReport>({ prefix: 'c:' })) this.children.set(key.slice(2), value);
      this.snapshot = (await ctx.storage.get<PresenceSnapshot>('snapshot')) ?? null;
      this.shown = new Set((await ctx.storage.get<string[]>('shown')) ?? []);
      this.hubs = new Set((await ctx.storage.get<string[]>('hubs')) ?? []);
      this.content = this.snapshot ? JSON.stringify([this.snapshot.status, this.snapshot.global, this.snapshot.waves, this.snapshot.regions]) : '';
    });
  }

  private async setRole(name: string) {
    if (this.role?.name === name) return;
    this.role = { name };
    await this.ctx.storage.put('meta:role', this.role);
  }

  private get isGlobal() {
    return this.role?.name === GLOBAL;
  }

  /** Accepts a child's absolute counts. Older or repeated sequence numbers change nothing. */
  async report(child: string, report: ChildReport, self: string): Promise<boolean> {
    await this.setRole(self);
    const known = this.children.get(child);
    if (known && known.seq >= report.seq) return false;
    this.children.set(child, report);
    this.lost.delete(child);
    await this.ctx.storage.put(`c:${child}`, report);
    this.dirty = true;
    const config = await loadConfig(this.env.CACHE);
    await this.plan(config, Date.now());
    return true;
  }

  private async plan(config: PresenceConfig, now: number) {
    let next = Infinity;
    const flush = this.isGlobal ? config.globalUpdateMs : config.groupFlushMs;
    if (this.dirty) next = now + flush;
    for (const r of this.children.values()) next = Math.min(next, r.at + config.staleAfterMs + 1);
    if (this.isGlobal) {
      if (this.hubs.size) next = Math.min(next, this.lastPush + PUSH_KEEPALIVE_MS);
    } else if (!this.lastForward.empty) next = Math.min(next, this.lastForward.at + config.keepaliveMs);
    if (next === Infinity) return;
    const current = await this.ctx.storage.getAlarm();
    // Never pull an alarm earlier than the flush interval: that is what batches many reports into one update.
    if (current === null || current > next || current < now - 60_000) await this.ctx.storage.setAlarm(Math.max(next, now + 50));
  }

  /** Drops reporters that went silent, so a failed shard's last counts do not linger as live. */
  private prune(config: PresenceConfig, now: number) {
    for (const [name, r] of this.children) {
      if (now - r.at <= config.staleAfterMs) continue;
      this.children.delete(name);
      void this.ctx.storage.delete(`c:${name}`);
      // A reporter whose last word was "nothing here" went quiet on purpose.
      if (r.counts.sessions > 0) this.lost.set(name, now);
      this.dirty = true;
    }
    for (const [name, at] of this.lost) if (now - at > config.staleAfterMs * 2) this.lost.delete(name);
  }

  private merged(): { counts: Counts; metrics: ShardMetrics; reporters: number; oldest: number; degraded: number } {
    const list = [...this.children.values()];
    return {
      degraded: this.lost.size + list.reduce((n, r) => n + (r.degraded ?? 0), 0),
      counts: list.length ? mergeCounts(list.map((r) => r.counts)) : emptyCounts(),
      metrics: sumMetrics(list.map((r) => r.metrics)),
      reporters: list.reduce((n, r) => n + r.reporters, 0),
      oldest: list.reduce((a, r) => Math.min(a, r.at), Infinity),
    };
  }

  async alarm() {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    this.prune(config, now);
    if (this.isGlobal) await this.rebuild(config, now, false);
    else await this.forward(config, now);
    await this.plan(config, now);
  }

  private async forward(config: PresenceConfig, now: number) {
    const keepalive = !this.lastForward.empty && now - this.lastForward.at >= config.keepaliveMs;
    if (!this.dirty && !keepalive) return;
    const { counts, metrics, reporters, degraded } = this.merged();
    const seq = Math.max(this.lastForward.seq + 1, now);
    try {
      const global = this.env.PRESENCE_AGGREGATOR.get(this.env.PRESENCE_AGGREGATOR.idFromName(GLOBAL));
      await global.report(this.role!.name, { seq, at: now, counts, metrics, reporters, degraded }, GLOBAL);
      this.lastForward = { seq, at: now, empty: counts.sessions === 0 && this.children.size === 0 };
      this.dirty = false;
    } catch (error) {
      console.error(JSON.stringify({ event: 'wave_forward_failed', group: this.role?.name, error: String(error) }));
    }
  }

  /** Builds the public snapshot. Pushes it to hubs when its content changed, or as a keepalive. */
  private async rebuild(config: PresenceConfig, now: number, force: boolean): Promise<PresenceSnapshot> {
    const enabled = config.enabled && this.env.WAVE_PRESENCE !== 'off';
    const { counts, oldest, degraded } = this.merged();
    const published = publish(counts, config, this.shown);
    const status: PresenceSnapshot['status'] = !enabled ? 'unavailable' : degraded ? 'degraded' : 'ok';
    const body = enabled ? published : { global: emptySnapshot(0, now).global, waves: [], regions: [], shown: new Set<string>() };
    const content = JSON.stringify([status, body.global, body.waves, body.regions]);
    const changed = content !== this.content;
    const keepalive = this.hubs.size > 0 && now - this.lastPush >= PUSH_KEEPALIVE_MS;
    if (!changed && !keepalive && !force && this.snapshot) {
      this.dirty = false;
      return this.snapshot;
    }
    const version = (this.snapshot?.version ?? 0) + 1;
    const next: PresenceSnapshot = { protocol: PRESENCE_PROTOCOL, version, asOf: now, status, global: body.global, waves: body.waves, regions: body.regions };
    this.snapshot = next;
    this.content = content;
    this.shown = body.shown;
    this.dirty = false;
    if (oldest !== Infinity && changed) {
      this.updateLatency.push(now - oldest);
      if (this.updateLatency.length > 50) this.updateLatency.shift();
    }
    await this.ctx.storage.put({ snapshot: next, shown: [...this.shown] });
    if (this.hubs.size) {
      this.lastPush = now;
      const results = await Promise.allSettled(
        [...this.hubs].map((hub) => this.env.PRESENCE_HUB.get(this.env.PRESENCE_HUB.idFromName(hub)).publish(next)),
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      if (failed) console.error(JSON.stringify({ event: 'wave_push_failed', hubs: failed }));
    }
    return next;
  }

  /** The current public snapshot. Rebuilt on read when older than the update interval, so a quiet world still reads as live. */
  async read(): Promise<PresenceSnapshot> {
    await this.setRole(GLOBAL);
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    if (this.snapshot && now - this.snapshot.asOf < config.globalUpdateMs) return this.snapshot;
    this.prune(config, now);
    const snapshot = await this.rebuild(config, now, true);
    await this.plan(config, now);
    return snapshot;
  }

  async registerHub(name: string) {
    await this.setRole(GLOBAL);
    if (this.hubs.has(name)) return this.snapshot;
    this.hubs.add(name);
    await this.ctx.storage.put('hubs', [...this.hubs]);
    const config = await loadConfig(this.env.CACHE);
    await this.plan(config, Date.now());
    return this.read();
  }

  async unregisterHub(name: string) {
    if (!this.hubs.delete(name)) return;
    await this.ctx.storage.put('hubs', [...this.hubs]);
  }

  /** Operational view for the admin endpoint. Raw counts are internal; individual sessions are not here at all. */
  async inspect() {
    const config = await loadConfig(this.env.CACHE);
    const now = Date.now();
    const { counts, metrics, reporters, oldest } = this.merged();
    const latency = [...this.updateLatency].sort((a, b) => a - b);
    return {
      role: this.role?.name ?? null,
      reporters,
      children: this.children.size,
      lost: [...this.lost.keys()],
      degraded: this.merged().degraded,
      oldestReportAgeMs: oldest === Infinity ? null : now - oldest,
      counts,
      metrics,
      hubs: [...this.hubs],
      snapshot: this.snapshot ? { version: this.snapshot.version, ageMs: now - this.snapshot.asOf, status: this.snapshot.status } : null,
      updateLatencyMs: latency.length ? { p50: latency[Math.floor(latency.length / 2)], p95: latency[Math.floor(latency.length * 0.95)] } : null,
      config: { globalUpdateMs: config.globalUpdateMs, staleAfterMs: config.staleAfterMs },
    };
  }
}
