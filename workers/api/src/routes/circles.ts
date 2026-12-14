/**
 * Circles: a family or group of friends shares a khatam (the 30 juz split between them), or takes on a
 * Ramadan group challenge (the same, plus a daily check-in). Accountability without rankings: members see
 * who has which juz and who has checked in today, inside their own circle only. Nothing here is public,
 * nothing is compared across circles, and the API never sorts people by how much they did.
 *
 * Every route checks membership first and answers 404 to non-members, so a circle's existence is not
 * revealed to anyone without its invite code. Members are addressed by an opaque member ID; user IDs and
 * emails are never sent to other members.
 */
import { auditLogs, circleCheckins, circleJuz, circleMembers, circles } from '@noor/database';
import {
  CIRCLE_MEMBERSHIP_LIMIT,
  CIRCLE_MEMBER_LIMIT,
  INVITE_ALPHABET,
  INVITE_LENGTH,
  circleCheckinSchema,
  circleClaimSchema,
  circleCreateSchema,
  circleJoinSchema,
  circleMemberNameSchema,
  circleRenameSchema,
  juzParamSchema,
} from '@noor/validation';
import { and, asc, count, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { drizzle, type DrizzleD1Database } from 'drizzle-orm/d1';
import { Hono, type Context } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv } from '../env';
import { ApiError, notFound, rateLimit, readBody } from '../http';

export const circlesRoute = new Hono<AppEnv>();
circlesRoute.use('*', requireUser);

const JUZ = Array.from({ length: 30 }, (_, i) => i + 1);
const DAY_MS = 86_400_000;

/** Rejection sampling, so every character is equally likely. */
export function newInviteCode(): string {
  const out: string[] = [];
  const limit = 256 - (256 % INVITE_ALPHABET.length);
  while (out.length < INVITE_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(INVITE_LENGTH * 2))) {
      if (byte < limit && out.length < INVITE_LENGTH) out.push(INVITE_ALPHABET[byte % INVITE_ALPHABET.length]!);
    }
  }
  return out.join('');
}

const isUniqueFailure = (error: unknown, what: string) =>
  `${error} ${(error as Error).cause}`.includes(`UNIQUE constraint failed: ${what}`);

const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);

type Db = DrizzleD1Database;
type Member = typeof circleMembers.$inferSelect;
type Circle = typeof circles.$inferSelect;

/** The caller's membership and the circle, or 404 for anyone else. */
async function membership(c: Context<AppEnv>, circleId: string): Promise<{ db: Db; me: Member; circle: Circle }> {
  const db = drizzle(c.env.DB);
  const row = await db
    .select({ me: circleMembers, circle: circles })
    .from(circleMembers)
    .innerJoin(circles, eq(circles.id, circleMembers.circleId))
    .where(and(eq(circleMembers.circleId, circleId), eq(circleMembers.userId, c.get('userId'))))
    .get();
  if (!row) throw notFound();
  return { db, ...row };
}

function ownerOnly(me: Member) {
  if (me.role !== 'owner') throw new ApiError(403, 'owner_only', 'Only the circle owner can do that');
}

async function assertRoomFor(db: Db, userId: string) {
  const mine = await db.select({ n: count() }).from(circleMembers).where(eq(circleMembers.userId, userId)).get();
  if ((mine?.n ?? 0) >= CIRCLE_MEMBERSHIP_LIMIT) {
    throw new ApiError(409, 'circle_limit', `You can be in at most ${CIRCLE_MEMBERSHIP_LIMIT} circles`);
  }
}

const touch = (db: Db, circleId: string) => db.update(circles).set({ updatedAt: Date.now() }).where(eq(circles.id, circleId));

/** Everything a member sees on the circle's page. */
async function detail(db: Db, circle: Circle, me: Member) {
  const [members, juz, checkins] = await db.batch([
    db
      .select({ id: circleMembers.id, displayName: circleMembers.displayName, role: circleMembers.role, joinedAt: circleMembers.joinedAt })
      .from(circleMembers)
      .where(eq(circleMembers.circleId, circle.id))
      // Join order, never by how much someone has read.
      .orderBy(asc(circleMembers.joinedAt), asc(circleMembers.id)),
    db
      .select({ juz: circleJuz.juz, memberId: circleJuz.memberId, completedAt: circleJuz.completedAt })
      .from(circleJuz)
      .where(and(eq(circleJuz.circleId, circle.id), eq(circleJuz.round, circle.round)))
      .orderBy(asc(circleJuz.juz)),
    db
      .select({ memberId: circleCheckins.memberId, day: circleCheckins.day })
      .from(circleCheckins)
      .where(eq(circleCheckins.circleId, circle.id))
      .orderBy(asc(circleCheckins.day)),
  ]);
  const byDay: Record<string, string[]> = {};
  for (const row of checkins) (byDay[row.day] ??= []).push(row.memberId);
  return {
    circle: {
      id: circle.id,
      name: circle.name,
      kind: circle.kind,
      inviteCode: circle.inviteCode,
      hijriYear: circle.hijriYear,
      startDay: circle.startDay,
      endDay: circle.endDay,
      round: circle.round,
      roundsCompleted: circle.roundsCompleted,
      createdAt: circle.createdAt,
    },
    me: { memberId: me.id, role: me.role, displayName: me.displayName },
    members,
    juz: juz.map((j) => ({ juz: j.juz, memberId: j.memberId, completed: j.completedAt !== null, completedAt: j.completedAt })),
    checkins: byDay,
  };
}

async function respond(c: Context<AppEnv>, circleId: string) {
  const { db, me, circle } = await membership(c, circleId);
  return c.json(await detail(db, circle, me));
}

circlesRoute.get('/', async (c) => {
  const userId = c.get('userId');
  const day = c.req.query('day');
  const today = day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? day : utcDay(Date.now());
  // One query for all of the caller's circles: counts only, no names of other members.
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.name, c.kind, c.round, c.rounds_completed AS roundsCompleted, c.hijri_year AS hijriYear,
            c.start_day AS startDay, c.end_day AS endDay, c.updated_at AS updatedAt, m.role, m.id AS memberId,
            (SELECT count(*) FROM circle_members x WHERE x.circle_id = c.id) AS memberCount,
            (SELECT count(*) FROM circle_juz j WHERE j.circle_id = c.id AND j.round = c.round AND j.completed_at IS NOT NULL) AS juzDone,
            (SELECT group_concat(j.juz) FROM circle_juz j WHERE j.circle_id = c.id AND j.round = c.round AND j.member_id = m.id AND j.completed_at IS NULL) AS myOpen,
            (SELECT group_concat(j.juz) FROM circle_juz j WHERE j.circle_id = c.id AND j.round = c.round AND j.member_id = m.id AND j.completed_at IS NOT NULL) AS myDone,
            (SELECT count(*) FROM circle_checkins k WHERE k.circle_id = c.id AND k.day = ?2) AS checkedInToday,
            EXISTS (SELECT 1 FROM circle_checkins k WHERE k.circle_id = c.id AND k.member_id = m.id AND k.day = ?2) AS meCheckedIn
       FROM circle_members m JOIN circles c ON c.id = m.circle_id
      WHERE m.user_id = ?1
      ORDER BY c.updated_at DESC`,
  )
    .bind(userId, today)
    .all<Record<string, unknown>>();
  const list = (v: unknown) =>
    typeof v === 'string' && v
      ? v
          .split(',')
          .map(Number)
          .sort((a, b) => a - b)
      : [];
  return c.json({
    items: results.map((r) => ({
      ...r,
      myOpen: list(r.myOpen),
      myDone: list(r.myDone),
      meCheckedIn: Boolean(r.meCheckedIn),
    })),
  });
});

circlesRoute.post('/', async (c) => {
  const input = await readBody(c, circleCreateSchema);
  const db = drizzle(c.env.DB);
  const userId = c.get('userId');
  await assertRoomFor(db, userId);
  const now = Date.now();
  const id = crypto.randomUUID();
  const memberId = crypto.randomUUID();
  for (let attempt = 0; ; attempt++) {
    try {
      await db.batch([
        db.insert(circles).values({
          id,
          name: input.name,
          kind: input.kind,
          inviteCode: newInviteCode(),
          hijriYear: input.kind === 'ramadan' ? input.hijriYear : null,
          startDay: input.kind === 'ramadan' ? input.startDay : null,
          endDay: input.kind === 'ramadan' ? input.endDay : null,
          createdAt: now,
          updatedAt: now,
        }),
        db.insert(circleMembers).values({ id: memberId, circleId: id, userId, displayName: input.displayName, role: 'owner', joinedAt: now }),
        db.insert(circleJuz).values(JUZ.map((juz) => ({ circleId: id, round: 1, juz }))),
      ]);
      break;
    } catch (error) {
      // A clash of invite codes is vanishingly rare; try a new one.
      if (attempt < 3 && isUniqueFailure(error, 'circles.invite_code')) continue;
      throw error;
    }
  }
  const { me, circle } = await membership(c, id);
  return c.json(await detail(db, circle, me), 201);
});

circlesRoute.post(
  '/join',
  // Invite codes are long enough not to be guessed; this keeps it that way.
  rateLimit(
    (c) => c.env.AUTH_LIMITER,
    (c) => `circle-join:${c.get('userId')}`,
  ),
  async (c) => {
    const { code, displayName } = await readBody(c, circleJoinSchema);
    const db = drizzle(c.env.DB);
    const userId = c.get('userId');
    const circle = await db.select().from(circles).where(eq(circles.inviteCode, code)).get();
    if (!circle) throw new ApiError(404, 'invite_not_found', 'No circle has that invite code');
    const existing = await db
      .select({ id: circleMembers.id })
      .from(circleMembers)
      .where(and(eq(circleMembers.circleId, circle.id), eq(circleMembers.userId, userId)))
      .get();
    // Opening the same invite twice is fine.
    if (existing) return respond(c, circle.id);
    await assertRoomFor(db, userId);
    const members = await db.select({ n: count() }).from(circleMembers).where(eq(circleMembers.circleId, circle.id)).get();
    if ((members?.n ?? 0) >= CIRCLE_MEMBER_LIMIT) throw new ApiError(409, 'circle_full', 'This circle is full');
    await db
      .insert(circleMembers)
      .values({ id: crypto.randomUUID(), circleId: circle.id, userId, displayName, role: 'member', joinedAt: Date.now() })
      .onConflictDoNothing();
    await touch(db, circle.id);
    const { me } = await membership(c, circle.id);
    return c.json(await detail(db, circle, me), 201);
  },
);

circlesRoute.get('/:id', (c) => respond(c, c.req.param('id')));

circlesRoute.put('/:id', async (c) => {
  const { name } = await readBody(c, circleRenameSchema);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  ownerOnly(me);
  await db.update(circles).set({ name, updatedAt: Date.now() }).where(eq(circles.id, circle.id));
  return respond(c, circle.id);
});

circlesRoute.delete('/:id', async (c) => {
  const { db, me, circle } = await membership(c, c.req.param('id'));
  ownerOnly(me);
  await db.batch([
    db.delete(circles).where(eq(circles.id, circle.id)),
    db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      actorId: c.get('userId'),
      action: 'circle.deleted',
      resourceType: 'circle',
      resourceId: circle.id,
      createdAt: Date.now(),
    }),
  ]);
  return c.body(null, 204);
});

/** A new code; the old one, and any link with it, stops working. */
circlesRoute.post('/:id/invite', async (c) => {
  const { db, me, circle } = await membership(c, c.req.param('id'));
  ownerOnly(me);
  for (let attempt = 0; ; attempt++) {
    try {
      await db.update(circles).set({ inviteCode: newInviteCode(), updatedAt: Date.now() }).where(eq(circles.id, circle.id));
      break;
    } catch (error) {
      if (attempt < 3 && isUniqueFailure(error, 'circles.invite_code')) continue;
      throw error;
    }
  }
  return respond(c, circle.id);
});

circlesRoute.put('/:id/me', async (c) => {
  const { displayName } = await readBody(c, circleMemberNameSchema);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  await db.update(circleMembers).set({ displayName }).where(eq(circleMembers.id, me.id));
  return respond(c, circle.id);
});

/**
 * Removes a member. The owner's role passes to the longest standing member; a circle left with nobody is
 * deleted. Juz the member had taken but not read become free again; juz already read stay read.
 */
export async function removeMember(db: Db, member: Pick<Member, 'id' | 'circleId' | 'role'>): Promise<void> {
  if (member.role === 'owner') {
    const heir = await db
      .select({ id: circleMembers.id })
      .from(circleMembers)
      .where(and(eq(circleMembers.circleId, member.circleId), ne(circleMembers.id, member.id)))
      .orderBy(asc(circleMembers.joinedAt), asc(circleMembers.id))
      .get();
    if (!heir) {
      await db.delete(circles).where(eq(circles.id, member.circleId));
      return;
    }
    await db.batch([
      db.update(circleMembers).set({ role: 'owner' }).where(eq(circleMembers.id, heir.id)),
      db
        .update(circleJuz)
        .set({ memberId: null, claimedAt: null })
        .where(and(eq(circleJuz.memberId, member.id), isNull(circleJuz.completedAt))),
      db.delete(circleMembers).where(eq(circleMembers.id, member.id)),
      touch(db, member.circleId),
    ]);
    return;
  }
  await db.batch([
    db
      .update(circleJuz)
      .set({ memberId: null, claimedAt: null })
      .where(and(eq(circleJuz.memberId, member.id), isNull(circleJuz.completedAt))),
    db.delete(circleMembers).where(eq(circleMembers.id, member.id)),
    touch(db, member.circleId),
  ]);
}

/** Before an account is deleted: hand over or close every circle it owns. */
export async function leaveAllCircles(d1: D1Database, userId: string): Promise<void> {
  const db = drizzle(d1);
  const mine = await db
    .select({ id: circleMembers.id, circleId: circleMembers.circleId, role: circleMembers.role })
    .from(circleMembers)
    .where(eq(circleMembers.userId, userId));
  for (const member of mine) await removeMember(db, member);
}

circlesRoute.delete('/:id/members/:memberId', async (c) => {
  const { db, me, circle } = await membership(c, c.req.param('id'));
  const targetId = c.req.param('memberId');
  if (targetId === 'me' || targetId === me.id) {
    await removeMember(db, me);
    return c.body(null, 204);
  }
  ownerOnly(me);
  const target = await db
    .select()
    .from(circleMembers)
    .where(and(eq(circleMembers.id, targetId), eq(circleMembers.circleId, circle.id)))
    .get();
  if (!target) throw notFound();
  await removeMember(db, target);
  return respond(c, circle.id);
});

async function memberOf(db: Db, circleId: string, memberId: string): Promise<boolean> {
  const row = await db
    .select({ id: circleMembers.id })
    .from(circleMembers)
    .where(and(eq(circleMembers.id, memberId), eq(circleMembers.circleId, circleId)))
    .get();
  return Boolean(row);
}

const juzParam = (c: Context<AppEnv>) => {
  const parsed = juzParamSchema.safeParse(c.req.param('juz'));
  if (!parsed.success) throw new ApiError(400, 'validation_failed', 'Juz is 1 to 30');
  return parsed.data;
};

const juzRow = (db: Db, circle: Circle, juz: number) =>
  db
    .select()
    .from(circleJuz)
    .where(and(eq(circleJuz.circleId, circle.id), eq(circleJuz.round, circle.round), eq(circleJuz.juz, juz)))
    .get();

const juzWhere = (circle: Circle, juz: number) =>
  and(eq(circleJuz.circleId, circle.id), eq(circleJuz.round, circle.round), eq(circleJuz.juz, juz));

/** Take a juz. Members take free ones for themselves; the owner may also give one to any member. */
circlesRoute.post('/:id/juz/:juz/claim', async (c) => {
  const juz = juzParam(c);
  const { memberId } = c.req.header('content-type')?.includes('application/json') ? await readBody(c, circleClaimSchema) : {};
  const { db, me, circle } = await membership(c, c.req.param('id'));
  const target = memberId ?? me.id;
  if (target !== me.id) {
    ownerOnly(me);
    if (!(await memberOf(db, circle.id, target))) throw notFound();
  }
  const row = await juzRow(db, circle, juz);
  if (!row) throw notFound();
  if (row.memberId === target) return respond(c, circle.id);
  if (row.completedAt) throw new ApiError(409, 'juz_completed', 'That juz has already been read');
  // Only the owner may take a juz from someone else; a member can take only a free one.
  if (row.memberId && me.role !== 'owner') throw new ApiError(409, 'juz_taken', 'Someone has already taken that juz');
  const updated = await db
    .update(circleJuz)
    .set({ memberId: target, claimedAt: Date.now() })
    .where(
      and(
        juzWhere(circle, juz),
        isNull(circleJuz.completedAt),
        // Guards a race between two members taking the same juz.
        row.memberId ? eq(circleJuz.memberId, row.memberId) : isNull(circleJuz.memberId),
      ),
    )
    .returning({ juz: circleJuz.juz });
  if (!updated.length) throw new ApiError(409, 'juz_taken', 'Someone has already taken that juz');
  await touch(db, circle.id);
  return respond(c, circle.id);
});

/** Give a juz back, unread. Its holder or the owner. */
circlesRoute.delete('/:id/juz/:juz/claim', async (c) => {
  const juz = juzParam(c);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  const row = await juzRow(db, circle, juz);
  if (!row) throw notFound();
  if (!row.memberId) return respond(c, circle.id);
  if (row.memberId !== me.id) ownerOnly(me);
  if (row.completedAt) throw new ApiError(409, 'juz_completed', 'Mark it unread first');
  await db.update(circleJuz).set({ memberId: null, claimedAt: null }).where(and(juzWhere(circle, juz), isNull(circleJuz.completedAt)));
  await touch(db, circle.id);
  return respond(c, circle.id);
});

/** Mark a juz read. A free juz goes to the caller; someone else's can be marked only by the owner. */
circlesRoute.post('/:id/juz/:juz/complete', async (c) => {
  const juz = juzParam(c);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  const row = await juzRow(db, circle, juz);
  if (!row) throw notFound();
  if (row.completedAt) return respond(c, circle.id);
  if (row.memberId && row.memberId !== me.id) ownerOnly(me);
  const now = Date.now();
  const updated = await db
    .update(circleJuz)
    .set({ memberId: row.memberId ?? me.id, claimedAt: row.claimedAt ?? now, completedAt: now })
    .where(and(juzWhere(circle, juz), row.memberId ? eq(circleJuz.memberId, row.memberId) : isNull(circleJuz.memberId)))
    .returning({ juz: circleJuz.juz });
  if (!updated.length) throw new ApiError(409, 'juz_taken', 'Someone has already taken that juz');
  await touch(db, circle.id);
  return respond(c, circle.id);
});

circlesRoute.delete('/:id/juz/:juz/complete', async (c) => {
  const juz = juzParam(c);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  const row = await juzRow(db, circle, juz);
  if (!row) throw notFound();
  if (!row.completedAt) return respond(c, circle.id);
  if (row.memberId !== me.id) ownerOnly(me);
  await db.update(circleJuz).set({ completedAt: null }).where(juzWhere(circle, juz));
  await touch(db, circle.id);
  return respond(c, circle.id);
});

/** After all 30 juz are read, the owner can begin another reading with every juz free. */
circlesRoute.post('/:id/rounds', async (c) => {
  const { db, me, circle } = await membership(c, c.req.param('id'));
  ownerOnly(me);
  const done = await db
    .select({ n: count() })
    .from(circleJuz)
    .where(and(eq(circleJuz.circleId, circle.id), eq(circleJuz.round, circle.round), isNotNull(circleJuz.completedAt)))
    .get();
  if ((done?.n ?? 0) < 30) throw new ApiError(409, 'round_unfinished', 'Every juz must be read first');
  const next = circle.round + 1;
  // Guarded by the current round, so two taps start one new round.
  const moved = await db
    .update(circles)
    .set({ round: next, roundsCompleted: sql`${circles.roundsCompleted} + 1`, updatedAt: Date.now() })
    .where(and(eq(circles.id, circle.id), eq(circles.round, circle.round)))
    .returning({ id: circles.id });
  if (moved.length) {
    await db
      .insert(circleJuz)
      .values(JUZ.map((juz) => ({ circleId: circle.id, round: next, juz })))
      .onConflictDoNothing();
  }
  return respond(c, circle.id);
});

/**
 * A daily check-in for a Ramadan challenge. Only the fact is shared, not what was done. The day is the
 * member's own; it must fall in the circle's Ramadan and within a day of now anywhere on Earth.
 */
circlesRoute.post('/:id/checkins', async (c) => {
  const { day } = await readBody(c, circleCheckinSchema);
  const { db, me, circle } = await membership(c, c.req.param('id'));
  if (circle.kind !== 'ramadan') throw new ApiError(409, 'not_ramadan', 'Check-ins are for Ramadan challenges');
  const now = Date.now();
  if (day < utcDay(now - DAY_MS) || day > utcDay(now + DAY_MS)) {
    throw new ApiError(400, 'checkin_day', 'You can check in for today only');
  }
  if ((circle.startDay && day < circle.startDay) || (circle.endDay && day > circle.endDay)) {
    throw new ApiError(400, 'checkin_day', 'That day is outside this Ramadan');
  }
  await db.insert(circleCheckins).values({ circleId: circle.id, memberId: me.id, day, createdAt: now }).onConflictDoNothing();
  return respond(c, circle.id);
});

circlesRoute.delete('/:id/checkins/:day', async (c) => {
  const day = c.req.param('day');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new ApiError(400, 'validation_failed', 'Use YYYY-MM-DD');
  const { db, me, circle } = await membership(c, c.req.param('id'));
  await db
    .delete(circleCheckins)
    .where(and(eq(circleCheckins.circleId, circle.id), eq(circleCheckins.memberId, me.id), eq(circleCheckins.day, day)));
  return respond(c, circle.id);
});

/** The caller's own circle data, for the account export. */
export async function exportCircles(d1: D1Database, userId: string) {
  const db = drizzle(d1);
  const memberships = await db
    .select({
      memberId: circleMembers.id,
      circleId: circles.id,
      circleName: circles.name,
      kind: circles.kind,
      displayName: circleMembers.displayName,
      role: circleMembers.role,
      joinedAt: circleMembers.joinedAt,
    })
    .from(circleMembers)
    .innerJoin(circles, eq(circles.id, circleMembers.circleId))
    .where(eq(circleMembers.userId, userId));
  const ids = memberships.map((m) => m.memberId);
  if (!ids.length) return { memberships, juz: [], checkins: [] };
  const juz = [];
  const checkins = [];
  for (const memberId of ids) {
    juz.push(
      ...(await db
        .select({ circleId: circleJuz.circleId, round: circleJuz.round, juz: circleJuz.juz, claimedAt: circleJuz.claimedAt, completedAt: circleJuz.completedAt })
        .from(circleJuz)
        .where(eq(circleJuz.memberId, memberId))),
    );
    checkins.push(
      ...(await db
        .select({ circleId: circleCheckins.circleId, day: circleCheckins.day })
        .from(circleCheckins)
        .where(eq(circleCheckins.memberId, memberId))),
    );
  }
  return { memberships, juz, checkins };
}
