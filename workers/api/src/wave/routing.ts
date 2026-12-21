/** Finds the stateful object responsible for something. Names stay inside the server. */
import type { PresenceSnapshot } from '@noor/validation';
import type { Env } from '../env';
import { GLOBAL } from './aggregator';
import { CURRENT_SHARD_MAP, HUB_COUNT, SHARD_MAPS } from './config';
import { shardIndex, shardName } from './shard';

export function shardFor(env: Env, countingKey: string, map: number = CURRENT_SHARD_MAP) {
  const layout = SHARD_MAPS[map];
  if (!layout) return null;
  const index = shardIndex(countingKey, layout.shards);
  return { map, index, stub: env.PRESENCE_SHARD.get(env.PRESENCE_SHARD.idFromName(shardName(map, index))) };
}

export const globalAggregator = (env: Env) => env.PRESENCE_AGGREGATOR.get(env.PRESENCE_AGGREGATOR.idFromName(GLOBAL));

// RPC turns readonly tuples into plain ones in its types; the values are the same.
export const readSnapshot = async (env: Env) => (await globalAggregator(env).read()) as unknown as PresenceSnapshot;
export const registerHub = async (env: Env, name: string) => (await globalAggregator(env).registerHub(name)) as unknown as PresenceSnapshot | null;

/** A random hub. Spreads sockets evenly without any coordination. */
export function hubFor(env: Env, pick = Math.random()) {
  const name = `hub:${Math.min(HUB_COUNT - 1, Math.floor(pick * HUB_COUNT))}`;
  return { name, stub: env.PRESENCE_HUB.get(env.PRESENCE_HUB.idFromName(name)) };
}

/** Every shard object of every map still in use, for revocation and diagnostics. */
export function allShards(env: Env) {
  return Object.entries(SHARD_MAPS).flatMap(([map, { shards }]) =>
    Array.from({ length: shards }, (_, index) => ({ name: shardName(Number(map), index), stub: env.PRESENCE_SHARD.get(env.PRESENCE_SHARD.idFromName(shardName(Number(map), index))) })),
  );
}
