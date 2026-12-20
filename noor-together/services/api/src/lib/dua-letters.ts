/** Scheduled Dua Letter delivery. Runs from the hourly scheduled job; private until delivery. */
import type { Env } from '../env';
import { all, run } from './db';
import { notifyDeen, publishDeen } from './deen';

interface DueLetterRow { id: string; sender_id: string; recipient_id: string | null; couple_id: string | null; couple_status: string | null }

export async function deliverScheduledDuaLetters(env: Env, now = Date.now()): Promise<number> {
  const due = await all<DueLetterRow>(env,
    `SELECT l.id,l.sender_id,l.recipient_id,l.couple_id,c.status AS couple_status
     FROM deen_dua_letters l LEFT JOIN couples c ON c.id=l.couple_id
     WHERE l.status='scheduled' AND l.deleted_at IS NULL AND l.scheduled_for IS NOT NULL AND l.scheduled_for<=? LIMIT 200`, now);
  let delivered = 0;
  for (const row of due) {
    if (row.couple_status !== 'active' || !row.recipient_id) {
      // Unlinked couple or missing recipient: cancel quietly, never deliver.
      await run(env, "UPDATE deen_dua_letters SET status='cancelled', scheduled_for=NULL, updated_at=? WHERE id=? AND status='scheduled'", now, row.id);
      continue;
    }
    const res = await run(env, "UPDATE deen_dua_letters SET status='sent', sent_at=?, updated_at=? WHERE id=? AND status='scheduled'", now, now, row.id);
    if (!res.meta.changes) continue;
    delivered++;
    await notifyDeen(env, { userId: row.recipient_id, coupleId: row.couple_id, category: 'dua', route: '/deen/dua-letters' });
    if (row.couple_id) await publishDeen(env, row.couple_id, 'deen.letter.sent', row.sender_id, { letterId: row.id });
  }
  return delivered;
}
