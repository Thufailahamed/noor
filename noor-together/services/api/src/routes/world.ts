import { notify } from '@noor-together/notifications';
import {
  companions,
  silks,
  type Silk,
  levelFor,
  flowers,
  activities,
  milestones,
  care,
  dayMs,
  economy,
  growth,
  personalities,
  type World,
} from '@noor-together/types';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { requireCouple, publish } from '../lib/couple';
import { all, first, stmt, uid } from '../lib/db';
import { ApiError, readBody, limit } from '../lib/http';
import { register } from '../lib/router';

const name = z.string().trim().min(1).max(32);
const schema = z.strictObject({
  revision: z.int().nonnegative(),
  requestId: z.uuid(),
  action: z.union([
    z.strictObject({ kind: z.literal('tailor'), silk: z.enum(Object.keys(silks) as Silk[]) }),
    z.strictObject({ kind: z.literal('displayGift'), id: z.uuid() }),
    z.strictObject({ kind: z.literal('position'), id: z.uuid(), tile: z.int().min(0).max(99) }),
    z.strictObject({
      kind: z.literal('gift'),
      flower: z.enum(['Rose', 'Lavender', 'Tulip', 'Sunflower']),
      message: z.string().trim().max(140),
    }),
    z.strictObject({ kind: z.enum(['openGift', 'feature']), id: z.uuid() }),
    z.strictObject({ kind: z.literal('portrait'), frame: z.int().min(8).max(11) }),
    z.strictObject({
      kind: z.literal('propose'),
      species: z.enum(['snow', 'maple', 'mist', 'honey']).default('snow'),
      name,
      nature: z.enum(personalitiesKeys()),
    }),
    z.strictObject({
      kind: z.literal('plant'),
      flower: z.enum(['Rose', 'Lavender', 'Sunflower', 'Tulip']).default('Rose'),
      name,
      note: z.string().trim().max(240),
      date: z.iso.date(),
    }),
    z.strictObject({ kind: z.enum(['visit', 'water', 'move', 'pot', 'harvest']), id: z.uuid() }),
    z.strictObject({ kind: z.enum([...care, 'confirm', 'cancel', 'buy', 'wear', 'restSpot']) }),
  ]),
});
function personalitiesKeys() {
  return Object.keys(personalities) as (keyof typeof personalities)[];
}
function conflict(): never {
  throw new ApiError(409, 'world_conflict', 'Please refresh your shared home and try again.');
}
async function snapshot(env: Env, id: string): Promise<World> {
  const row = await first<{ state: string }>(env, 'SELECT state FROM worlds WHERE couple_id=?', id);
  const now = Date.now(),
    day = Math.floor(now / dayMs);
  const w: World = row
    ? JSON.parse(row.state)
    : { revision: 0, plants: [], badges: {}, today: {}, owned: false, log: [] };
  if (day !== w.day) w.today = {};
  const events = await all<{ name: string }>(
    env,
    "SELECT name FROM garden_events WHERE status='published' AND date('now') BETWEEN starts AND ends",
  );
  return { ...w, now, day, events: events.map((e) => e.name) };
}
export function worldRoutes(app: Hono<AppEnv>) {
  register(
    app,
    { method: 'get', path: '/pets', summary: 'Starter companion and garden catalog', auth: 'couple' },
    requireUser,
    requireCouple(),
    async (c) =>
      c.json({
        pets: Object.entries(companions).map(([id, item]) => ({ id, ...item })),
        personalities,
        plants: flowers,
        economy,
      }),
  );
  register(
    app,
    { method: 'get', path: '/world', summary: 'Shared garden and companions', auth: 'couple' },
    requireUser,
    requireCouple(),
    async (c) => c.json(await snapshot(c.env, c.get('coupleId'))),
  );
  register(
    app,
    { method: 'post', path: '/world', summary: 'Commit shared activity', auth: 'couple', body: schema },
    requireUser,
    requireCouple(),
    async (c) => {
      const env = c.env,
        id = c.get('coupleId'),
        actor = c.get('userId');
      await limit(env.API_LIMITER, 'world:' + actor);
      const { revision, requestId, action: a } = await readBody(c, schema);
      const digest = Array.from(
        new Uint8Array(
          await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([actor, revision, a]))),
        ),
      ).join('-');
      const w = await snapshot(env, id);
      async function retry() {
        const prior = await first<{ digest: string }>(
          env,
          'SELECT digest FROM world_actions WHERE couple_id=? AND request_id=?',
          id,
          requestId,
        );
        if (prior?.digest !== digest) conflict();
        return c.json(await snapshot(env, id));
      }
      if (revision !== w.revision) return retry();
      const now = w.now,
        pet = w.pet,
        commit = uid();
      // Every side effect is conditional on this invocation winning the compare-and-swap.
      const guard = ' WHERE EXISTS(SELECT 1 FROM worlds WHERE couple_id=? AND commit_id=?)';
      const effects: ReturnType<typeof stmt>[] = [];
      function add(sql: string, ...args: unknown[]) {
        effects.push(stmt(env, sql + guard, ...args, id, commit));
      }
      function pay(reason: string, key: string, amount: number, currency = 'coins') {
        add(
          'INSERT INTO reward_transactions(id,couple_id,actor_id,currency,amount,reason,dedupe_key,created_at) SELECT ?,?,?,?,?,?,?,?',
          uid(),
          id,
          actor,
          currency,
          amount,
          reason,
          'world/' + key + '/' + currency,
          now,
        );
      }
      function badge(title: keyof typeof milestones, amount = economy.badge) {
        if (w.badges[title]) return;
        w.badges[title] = now;
        pay(title, title, amount);
        pay(title, title, economy.xp, 'xp');
      }
      const badgeCount = Object.keys(w.badges).length;
      badge('Welcome Home', economy.welcome);
      let cost = 0;
      switch (a.kind) {
        case 'tailor': {
          if (!pet || !w.owned) conflict();
          const owned = (w.silks ??= ['Rose']);
          if (!owned.includes(a.silk)) {
            const account = await first<{ xp: number }>(
              env,
              'SELECT xp FROM reward_accounts WHERE couple_id=?',
              id,
            );
            const design = silks[a.silk];
            if (levelFor(account?.xp ?? 0) < design.level) conflict();
            cost = design.price;
            pay(a.silk + ' silk', 'silk/' + a.silk, -cost);
            owned.push(a.silk);
          }
          pet.silk = a.silk;
          pet.ribbon = true;
          break;
        }
        case 'displayGift': {
          const gift = w.gifts?.find((g) => g.id === a.id);
          if (!gift?.opened) conflict();
          if (w.displayedGift === a.id) delete w.displayedGift;
          else w.displayedGift = a.id;
          break;
        }
        case 'gift': {
          const recipient = c.get('partnerId');
          if (!recipient) conflict();
          const gifts = (w.gifts ??= []);
          if (gifts.length >= 24) {
            const index = gifts.findLastIndex((g) => g.opened !== undefined && g.id !== w.displayedGift);
            if (index < 0) conflict();
            gifts.splice(index, 1);
          }
          gifts.unshift({ sender: actor, recipient, id: commit, flower: a.flower, message: a.message, at: now });
          pay('Flower card', 'gift/' + requestId, -economy.gift);
          break;
        }
        case 'openGift': {
          const gift = w.gifts?.find((g) => g.id === a.id);
          if (!gift || gift.recipient !== actor || gift.opened) conflict();
          gift.opened = now;
          break;
        }
        case 'position': {
          const plant = w.plants.find((p) => p.id === a.id);
          if (!plant) conflict();
          plant.inside = true;
          plant.tile = a.tile;
          if (w.featured === a.id) delete w.featured;
          break;
        }
        case 'feature': {
          const plant = w.plants.find((p) => p.id === a.id);
          if (!plant) conflict();
          plant.inside = true;
          w.featured = plant.id;
          break;
        }
        case 'portrait':
          if (!pet) conflict();
          pet.portraits = [
            { at: now, frame: a.frame, silk: pet.silk, ribbon: pet.ribbon },
            ...(pet.portraits ?? []).slice(0, 5),
          ];
          break;
        case 'visit': {
          const next = w.resting?.find((p) => p.id === a.id);
          if (!pet || !next) conflict();
          w.resting = w.resting!.filter((p) => p.id !== a.id).concat(pet);
          w.pet = next;
          break;
        }
        case 'propose':
          if (
            w.proposal ||
            !c.get('partnerId') ||
            pet?.species === a.species ||
            w.resting?.some((p) => p.species === a.species)
          )
            conflict();
          if (pet) {
            const account = await first<{ xp: number }>(
              env,
              'SELECT xp FROM reward_accounts WHERE couple_id=?',
              id,
            );
            if ((account?.xp ?? 0) < economy.level * (1 + (w.resting?.length ?? 0))) conflict();
          }
          w.proposal = { species: a.species, name: a.name, nature: a.nature, actor };
          break;
        case 'cancel':
          if (!w.proposal) conflict();
          delete w.proposal;
          break;
        case 'confirm':
          if (!w.proposal || w.proposal.actor !== c.get('partnerId')) conflict();
          if (pet) (w.resting ??= []).push(pet);
          w.pet = { ...w.proposal, id: uid(), born: now, spot: 'sofa', actions: {}, ribbon: false };
          add(
            'INSERT INTO couple_pets(id,couple_id,pet_id,name,created_at) SELECT ?,?,?,?,?',
            w.pet.id,
            id,
            w.pet.species,
            w.pet.name,
            now,
          );
          delete w.proposal;
          badge('First Pet');
          if (w.resting?.length === 3) badge('Full House');
          break;
        case 'plant':
          if (w.plants.length >= 8) conflict();
          w.plants.unshift({
            ...a,
            id: uid(),
            planted: now,
            water: 0,
            inside: w.plants.length === 0,
            jade: false,
            flowers: 0,
          });
          badge('Our First Garden');
          if (new Set(w.plants.map((p) => p.flower)).size === 4) badge('Four Seasons');
          if (a.note) badge('First Keepsake');
          break;
        case 'water':
        case 'move':
        case 'pot':
        case 'harvest': {
          const p = w.plants.find((p) => p.id === a.id);
          if (!p) conflict();
          if (a.kind === 'move') {
            p.inside = !p.inside;
            if (!p.inside && w.featured === p.id) delete w.featured;
          }
          if (a.kind === 'water') {
            const today = Math.floor((p.last ?? 0) / dayMs) === w.day;
            if (!today) p.wateredBy = [];
            if (p.wateredBy?.includes(actor)) conflict();
            (p.wateredBy ??= []).push(actor);
          }
          if (a.kind === 'pot') p.jade = !p.jade;
          if (a.kind === 'water' && Math.floor((p.last ?? 0) / dayMs) !== w.day) {
            p.last = now;
            p.water++;
          }
          if (a.kind === 'harvest') {
            if (growth(p, now) < 3) conflict();
            p.flowers++;
            p.planted = now - (dayMs * flowers[p.flower].days) / 2;
            p.water = 0;
            badge('Garden in Bloom');
          }
          break;
        }
        case 'buy':
          if (!pet || w.owned) conflict();
          w.owned = true;
          add(
            "INSERT INTO owned_items(id,couple_id,item_id,acquired_by,source) SELECT ?,?,'silk',?,'purchase'",
            uid(),
            id,
            actor,
          );
          pay('Rose ribbon', 'silk', -economy.ribbon);
          break;
        case 'wear':
          if (!pet || !w.owned) conflict();
          pet.ribbon = !pet.ribbon;
          break;
        case 'restSpot':
          if (!pet) conflict();
          pet.spot = pet.spot === 'chair' ? 'sofa' : 'chair';
          break;
        default:
          if (!pet) conflict();
          if (a.kind === 'sleep' && (pet.spot === 'chair' || pet.spot === 'sofa')) {
            const habits = (pet.habits ??= {});
            habits[pet.spot] = Math.min(20, (habits[pet.spot] ?? 0) + 1);
          }
          pet.actions[a.kind] = now;
      }
      if (activities.some((k) => k === a.kind)) {
        if (a.kind === 'water')
          for (const event of w.events ?? []) {
            w.seasons ??= {};
            w.seasons[event] ??= now;
          }
        const people = (w.today[a.kind] ??= []);
        if (!people.length) {
          const key = w.day + '/' + a.kind;
          pay(a.kind, key, economy.daily);
          pay(a.kind, key, economy.xp, 'xp');
        }
        if (!people.includes(actor)) people.push(actor);
      }
      w.log = [{ kind: a.kind, actor, at: now }, ...w.log.slice(0, 29)];
      w.revision++;
      add('INSERT INTO world_actions SELECT ?,?,?,?,?,?', id, requestId, w.revision, digest, a.kind, now);
      const result = await env.DB.batch([
        stmt(
          env,
          `INSERT INTO worlds(couple_id,revision,state,commit_id)
 SELECT ?1,?2,?3,?4 WHERE EXISTS(SELECT 1 FROM couple_members WHERE couple_id=?1 AND user_id=?5 AND status='active')
 AND NOT EXISTS(SELECT 1 FROM world_actions WHERE couple_id=?1 AND request_id=?6)
 AND (?7=0 OR EXISTS(SELECT 1 FROM worlds WHERE couple_id=?1 AND revision=?7))
 AND coalesce((SELECT coins FROM reward_accounts WHERE couple_id=?1),0)>=?8
 ON CONFLICT(couple_id) DO UPDATE SET revision=excluded.revision,state=excluded.state,commit_id=excluded.commit_id WHERE worlds.revision=?7`,
          id,
          w.revision,
          JSON.stringify(w),
          commit,
          actor,
          requestId,
          revision,
          a.kind === 'buy' ? economy.ribbon : a.kind === 'gift' ? economy.gift : cost,
        ),
        ...effects,
      ]);
      if (!result[0]!.meta.changes) return retry();
      const partner = c.get('partnerId');
      if (
        partner &&
        (a.kind === 'gift' ||
          a.kind === 'buy' ||
          a.kind === 'confirm' ||
          (Object.keys(w.badges).length > badgeCount && a.kind === 'plant') ||
          (a.kind === 'harvest' && Object.keys(w.badges).length > badgeCount))
      ) {
        c.executionCtx.waitUntil(
          notify(env, {
            userId: partner,
            coupleId: id,
            category: 'home',
            route: a.kind === 'gift' ? '/rewards/collections' : '/home/pets',
          }),
        );
      }
      c.executionCtx.waitUntil(publish(env, id, 'world.changed', actor, { revision: w.revision }));
      return c.json(w);
    },
  );
}
