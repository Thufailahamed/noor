/** Independent authorization for cross-module resource links. Never reveals unauthorized titles. */
import type { Env } from '../env';
import { first } from './db';
import { visibleEventsForUser } from './life-calendar';

export type LinkableResourceType =
  | 'calendar_event' | 'task' | 'project' | 'budget' | 'expense' | 'savings_goal' | 'dream_board' | 'trip'
  | 'meal_plan' | 'shopping_list' | 'inventory_item' | 'maintenance' | 'celebration' | 'decision' | 'memory'
  | 'document' | 'recipe' | 'goal' | 'anniversary' | 'gift' | 'note';

export interface AuthorizedResource { authorized: boolean; title: string | null; route: string | null; visibility: 'private' | 'shared' | null; sensitive?: boolean }

export async function authorizeResource(env: Env, coupleId: string, userId: string, partnerId: string | null, type: LinkableResourceType, id: string): Promise<AuthorizedResource> {
  const deny: AuthorizedResource = { authorized: false, title: null, route: null, visibility: null };
  switch (type) {
    case 'calendar_event': {
      const row = await first<{ starts_at: number }>(env, 'SELECT starts_at FROM calendar_events WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      const events = await visibleEventsForUser(env, coupleId, userId, partnerId, row.starts_at - 1, row.starts_at + 86_400_000);
      const event = events.find((e) => e.id === id);
      if (!event || event.masked) return deny;
      return { authorized: true, title: event.title, route: '/future/calendar', visibility: event.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'task': {
      const row = await first<{ title: string; visibility: string; scope: string; created_by: string | null; assignee_id: string | null }>(env, 'SELECT title,visibility,scope,created_by,assignee_id FROM shared_tasks WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      const ok = (row.visibility === 'shared' && row.scope === 'shared') || row.created_by === userId || row.assignee_id === userId || (!row.created_by && row.visibility === 'shared');
      if (!ok) return deny;
      return { authorized: true, title: row.title, route: '/future/tasks', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'project': {
      const row = await first<{ title: string; visibility: string; owner_id: string | null }>(env, 'SELECT title,visibility,owner_id FROM life_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/projects', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'budget': {
      const row = await first<{ name: string; visibility: string; owner_id: string | null }>(env, 'SELECT name,visibility,owner_id FROM budgets WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility !== 'shared' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.name, route: '/future/budgets', visibility: row.visibility === 'shared' ? 'shared' : 'private', sensitive: true };
    }
    case 'expense': {
      const row = await first<{ description: string; visibility: string; owner_id: string }>(env, 'SELECT description,visibility,owner_id FROM financial_transactions WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility !== 'shared' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.description, route: '/future/finances', visibility: row.visibility === 'shared' ? 'shared' : 'private', sensitive: true };
    }
    case 'savings_goal': {
      const row = await first<{ name: string | null; visibility: string; owner_id: string | null }>(env, 'SELECT name,visibility,owner_id FROM savings_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.name ?? 'Savings goal', route: '/future/savings', visibility: row.visibility === 'shared' ? 'shared' : 'private', sensitive: true };
    }
    case 'dream_board': {
      const row = await first<{ title: string; visibility: string; owner_id: string | null }>(env, 'SELECT title,visibility,owner_id FROM dream_boards WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/dreams', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'trip': {
      const row = await first<{ title: string; visibility: string; owner_id: string | null }>(env, 'SELECT title,visibility,owner_id FROM trips WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/travel', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'meal_plan': {
      const row = await first<{ title: string; visibility: string; created_by: string | null }>(env, 'SELECT title,visibility,created_by FROM meal_plan_entries WHERE id=? AND couple_id=?', id, coupleId);
      if (!row || (row.visibility === 'private' && row.created_by !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/meals', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'shopping_list': {
      const row = await first<{ name: string; kind: string; owner_id: string | null }>(env, 'SELECT name,kind,owner_id FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.kind === 'personal' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.name, route: '/future/shopping', visibility: row.kind === 'shared' ? 'shared' : 'private' };
    }
    case 'inventory_item': {
      const row = await first<{ name: string; visibility: string; owner_id: string | null }>(env, 'SELECT name,visibility,owner_id FROM household_inventory WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.name, route: '/future/inventory', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'maintenance': {
      const row = await first<{ title: string }>(env, 'SELECT title FROM household_maintenance WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      return { authorized: true, title: row.title, route: '/future/maintenance', visibility: 'shared' };
    }
    case 'celebration': {
      const row = await first<{ title: string; visibility: string; surprise: number; owner_id: string | null }>(env, 'SELECT title,visibility,surprise,owner_id FROM celebrations WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      if (row.surprise || row.visibility === 'private') {
        if (row.owner_id !== userId) return deny;
        return { authorized: true, title: row.title, route: '/future/celebrations', visibility: 'private' };
      }
      return { authorized: true, title: row.title, route: '/future/celebrations', visibility: 'shared' };
    }
    case 'decision': {
      const row = await first<{ title: string }>(env, 'SELECT title FROM shared_decisions WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      return { authorized: true, title: row.title, route: '/future/decisions', visibility: 'shared' };
    }
    case 'memory': {
      const row = await first<{ title: string; visibility: string; author_id: string }>(env, 'SELECT title,visibility,author_id FROM memories WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.author_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/memories/timeline', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'document': {
      const row = await first<{ title: string; visibility: string; owner_id: string }>(env, "SELECT title,visibility,owner_id FROM vault_documents WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status<>'deleted'", id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/documents', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'recipe': {
      const row = await first<{ title: string; visibility: string; couple_id: string | null; owner_id: string | null }>(env, 'SELECT title,visibility,couple_id,owner_id FROM recipes WHERE id=? AND deleted_at IS NULL', id);
      if (!row) return deny;
      const ok = row.visibility === 'system' || (row.visibility === 'couple' && row.couple_id === coupleId) || (row.owner_id === userId && (row.couple_id === coupleId || row.couple_id === null));
      if (!ok) return deny;
      return { authorized: true, title: row.title, route: '/future/recipes', visibility: row.visibility === 'system' || row.couple_id === coupleId ? 'shared' : 'private' };
    }
    case 'goal': {
      const row = await first<{ title: string; visibility: string; owner_id: string | null }>(env, 'SELECT title,visibility,owner_id FROM shared_goals WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/goals', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    case 'anniversary': {
      const row = await first<{ title: string; visibility: string; surprise: number; owner_id: string }>(env, 'SELECT title,visibility,surprise,owner_id FROM anniversary_plans WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      if (row.surprise || row.visibility === 'private') {
        if (row.owner_id !== userId) return deny;
        return { authorized: true, title: row.title, route: '/future/anniversaries', visibility: 'private' };
      }
      return { authorized: true, title: row.title, route: '/future/anniversaries', visibility: 'shared' };
    }
    case 'gift': {
      const row = await first<{ title: string; visibility: string; surprise: number; owner_id: string | null }>(env, 'SELECT title,visibility,surprise,owner_id FROM gift_ideas WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row) return deny;
      if (row.surprise || row.visibility === 'private') {
        if (row.owner_id !== userId) return deny;
        return { authorized: true, title: row.title, route: '/future/gifts', visibility: 'private' };
      }
      return { authorized: true, title: row.title, route: '/future/gifts', visibility: 'shared' };
    }
    case 'note': {
      const row = await first<{ title: string; visibility: string; owner_id: string }>(env, 'SELECT title,visibility,owner_id FROM quick_notes WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
      if (!row || (row.visibility === 'private' && row.owner_id !== userId)) return deny;
      return { authorized: true, title: row.title, route: '/future/notes', visibility: row.visibility === 'shared' ? 'shared' : 'private' };
    }
    default: return deny;
  }
}
