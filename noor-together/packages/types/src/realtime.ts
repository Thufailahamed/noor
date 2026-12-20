export const REALTIME_VERSION = 1;

export const serverEventTypes = [
  'presence.changed', 'question.answered', 'question.revealed', 'question.skipped', 'question.replaced', 'note.created', 'mood.updated',
  'game.updated', 'world.changed', 'home.changed', 'inventory.changed', 'goal.updated', 'activity.created',
  'couple.updated', 'couple.dissolved',
  'answer.updated', 'answer.withdrawn', 'question.reaction', 'mood.reaction', 'interaction.received', 'appreciation.received',
  'letter.opened', 'letter.reaction', 'future_letter.delivered', 'journey.updated', 'ritual.completed', 'preference.updated',
  'message.received', 'message.updated', 'message.reaction', 'message.deleted', 'home.gift',
  'together.updated', 'long_distance.updated', 'inbox.updated', 'recap.updated', 'date_idea.updated', 'drawing.created',
  'voice_letter.created', 'postcard.created', 'open_when.created', 'studio.updated', 'ritual.updated', 'journey.keepsake',
  // Our Deen shared activity events. Identifiers and neutral state only; never private worship content.
  'deen.goal.created', 'deen.goal.invited', 'deen.goal.accepted', 'deen.goal.updated', 'deen.shared.progress.updated',
  'deen.session.started', 'deen.session.paused', 'deen.session.resumed', 'deen.session.completed', 'deen.session.left', 'deen.session.updated',
  'deen.dua.shared', 'deen.reflection.shared', 'deen.ramadan.plan.updated', 'deen.pilgrimage.plan.updated', 'deen.charity.goal.updated',
  'deen.meal.updated', 'deen.sharing.revoked', 'deen.eid.greeting', 'deen.learning.progress', 'deen.home.season', 'deen.activity.updated',
  'deen.letter.sent', 'deen.letter.opened', 'deen.journey.updated', 'deen.garden.updated',
  // Our Memories (Phase 7). Identifiers and flags only; never media, private text or sealed capsule contents.
  'memory.created', 'memory.updated', 'memory.deleted', 'album.created', 'album.updated', 'album.media.added', 'album.media.removed',
  'scrapbook.created', 'scrapbook.updated', 'scrapbook.page.updated', 'scrapbook.page.reordered', 'milestone.created', 'capsule.scheduled', 'capsule.opened',
  'memory.frame.updated', 'memory.garden.updated', 'memory.sharing.revoked', 'memory.export.updated', 'film.updated', 'anniversary.updated', 'memory.storage.updated',
  // Creative Studio (Phase 7.1). Identifiers/status flags only; never documents, media, letters or sealed gifts.
  'creative.project.updated', 'creative.document.updated', 'creative.comment.created', 'creative.export.updated', 'creative.film.updated',
  'creative.cinema.updated', 'creative.gift.updated', 'creative.template.updated',
  // Our Life (Phase 8). IDs and neutral statuses only; private financial, calendar and document data is never broadcast.
  'calendar.event.created', 'calendar.event.updated', 'calendar.event.deleted', 'calendar.invitation', 'calendar.sharing.updated',
  'task.created', 'task.updated', 'task.completed', 'task.assignment.requested', 'task.assignment.responded',
  'shopping.item.added', 'shopping.item.updated', 'shopping.item.completed', 'shopping.list.updated',
  'meal.plan.updated', 'meal.recipe.updated',
  'expense.shared.created', 'budget.updated', 'savings.goal.updated', 'recurring.expense.updated', 'financial.preferences.updated',
  'dream.board.updated', 'life.goal.updated', 'life.roadmap.updated',
  'travel.plan.updated', 'travel.itinerary.updated', 'travel.packing.updated',
  'date.plan.updated', 'household.task.updated', 'household.inventory.updated', 'household.maintenance.updated',
  'document.shared', 'family.updated', 'decision.created', 'decision.responded', 'review.session.updated',
  'life.reminder.updated', 'life.inbox.updated', 'life.dashboard.updated',
  // Intelligent Life (Phase 8.1). IDs and neutral statuses only; no private amounts, surprise plans or calendar titles.
  'automation.rule.created', 'automation.rule.updated', 'automation.execution.completed', 'automation.execution.failed',
  'automation.execution.confirmation', 'planner.updated', 'availability.suggestion.created', 'project.created', 'project.updated',
  'project.milestone.completed', 'celebration.updated', 'meal.suggestion.accepted', 'grocery.list.generated',
  'financial.summary.updated', 'planning.template.applied', 'planning.session.updated', 'inbox.updated',
  // NOOR Academy (Phase 10). Session ids, lesson ids, block index and revision only; never reflections or answers.
  'academy.session.updated', 'academy.invitation.created', 'academy.journal.shared', 'academy.program.updated',
  'academy.workshop.updated',
] as const;
export type ServerEventType = (typeof serverEventTypes)[number];

/**
 * Events are hints to refetch. They carry ids and flags only, never message bodies or answers,
 * so authorization is always applied by the REST read that follows.
 */
export interface RealtimeEvent {
  v: typeof REALTIME_VERSION;
  id: string;
  type: ServerEventType;
  at: number;
  actorId: string | null;
  data: Record<string, string | number | boolean>;
}

export function parseRealtimeEvent(raw: string): RealtimeEvent | null {
  try {
    const e = JSON.parse(raw) as Partial<RealtimeEvent>;
    if (e.v !== REALTIME_VERSION || typeof e.id !== 'string' || typeof e.at !== 'number') return null;
    if (!serverEventTypes.includes(e.type as ServerEventType)) return null;
    return e as RealtimeEvent;
  } catch {
    return null;
  }
}
