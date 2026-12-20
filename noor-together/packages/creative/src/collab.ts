/**
 * Creative collaboration, version history, optimistic updates, conflict resolution and offline sync planning.
 *
 * The server remains authoritative (conditional version updates + unique constraints). These pure helpers define
 * revision identifiers, idempotent mutation envelopes, snapshot policies, three-way page merge and offline queues
 * so the mobile and API layers never silently overwrite concurrent edits.
 */
import { adaptDocumentToAspect, allLayers, countLayers, diffSummary, documentFingerprint, normalizeCreativeDocument, type CreativeDocument, type CreativePage } from './document';

export const CREATIVE_AUTOSAVE_INTERVAL_MS = 12_000;
export const CREATIVE_SAVE_DEBOUNCE_MS = 900;
export const CREATIVE_MAX_VERSIONS_PER_DOCUMENT = 60;
export const CREATIVE_MAX_OFFLINE_MUTATIONS = 300;
export const CREATIVE_EDIT_RESERVATION_MS = 2 * 60 * 1000;

export interface RevisionSnapshot {
  id: string;
  projectId: string;
  documentId: string | null;
  pageId: string | null;
  version: number;
  fingerprint: string;
  createdAt: number;
  createdBy: string | null;
  note: string | null;
  kind: 'autosave' | 'manual' | 'restore' | 'duplicate' | 'pre_restore';
  important: boolean;
  document: CreativeDocument;
  stats: { pages: number; layers: number; bytes: number };
}

export type SnapshotReason = 'autosave' | 'manual' | 'restore' | 'duplicate' | 'pre_restore';

/** Decides whether a change is worth a full snapshot; small drag/typing saves are coalesced. */
export function shouldCreateSnapshot(previous: CreativeDocument | null, next: CreativeDocument, options: { reason: SnapshotReason; lastSnapshotAt: number; now: number; intervalMs?: number }): { create: boolean; reason: string } {
  if (!previous) return { create: true, reason: 'initial' };
  if (options.reason !== 'autosave') return { create: true, reason: options.reason };
  if (documentFingerprint(previous) === documentFingerprint(next)) return { create: false, reason: 'unchanged' };
  const interval = options.intervalMs ?? CREATIVE_AUTOSAVE_INTERVAL_MS;
  const diff = diffSummary(previous, next);
  const structuralChange = diff.pagesAdded > 0 || diff.pagesRemoved > 0 || diff.layersAdded > 0 || diff.layersRemoved > 0 || diff.titleChanged || diff.canvasChanged;
  if (structuralChange) return { create: true, reason: 'structural_change' };
  if (options.now - options.lastSnapshotAt >= interval) return { create: true, reason: 'autosave_interval' };
  return { create: false, reason: 'coalesced' };
}

export function makeSnapshot(input: { id: string; projectId: string; document: CreativeDocument; version: number; createdBy: string | null; createdAt: number; kind: SnapshotReason; note?: string | null; pageId?: string | null; documentId?: string | null }): RevisionSnapshot {
  const fingerprint = documentFingerprint(input.document);
  const diff = input.kind === 'manual' || input.kind === 'restore' || input.kind === 'pre_restore';
  return {
    id: input.id, projectId: input.projectId, documentId: input.documentId ?? null, pageId: input.pageId ?? null, version: input.version,
    fingerprint, createdAt: input.createdAt, createdBy: input.createdBy, note: input.note ?? null, kind: input.kind, important: diff,
    document: normalizeCreativeDocument(input.document, { id: input.document.id, title: input.document.title, kind: input.document.kind }).document,
    stats: { pages: input.document.pages.length, layers: countLayers(input.document.pages.flatMap((p) => p.layers)), bytes: JSON.stringify(input.document).length },
  };
}

/** Retention plan: keeps manual/restore snapshots, hour/day anchors and the newest versions within a cap. */
export function planVersionRetention(versions: Array<{ id: string; createdAt: number; kind: SnapshotReason; important?: boolean; version: number }>, options: { maxVersions?: number; now?: number; keepImportant?: boolean } = {}): { keepIds: string[]; pruneIds: string[] } {
  const max = options.maxVersions ?? CREATIVE_MAX_VERSIONS_PER_DOCUMENT;
  const sorted = [...versions].sort((a, b) => b.createdAt - a.createdAt);
  const keep = new Map<string, true>();
  for (const v of sorted) {
    if ((options.keepImportant ?? true) && (v.important || v.kind === 'manual' || v.kind === 'restore' || v.kind === 'pre_restore')) keep.set(v.id, true);
  }
  // Keep hour anchors for recent activity and newest versions.
  const seenBuckets = new Set<string>();
  for (const v of sorted) {
    const bucket = `${Math.floor(v.createdAt / 3_600_000)}`;
    if (!seenBuckets.has(bucket) && keep.size < max) { seenBuckets.add(bucket); keep.set(v.id, true); }
  }
  for (const v of sorted) {
    if (keep.size >= max) break;
    keep.set(v.id, true);
  }
  return { keepIds: sorted.filter((v) => keep.has(v.id)).map((v) => v.id), pruneIds: sorted.filter((v) => !keep.has(v.id)).map((v) => v.id) };
}

/** Restore creates a new version (never rewrites history) with restored content. */
export function restoreFromSnapshot(current: CreativeDocument, snapshot: Pick<RevisionSnapshot, 'document' | 'version'>, restoredByNote = 'Restored earlier version'): { document: CreativeDocument; previous: CreativeDocument; note: string } {
  const normalized = normalizeCreativeDocument(snapshot.document, { id: current.id, title: snapshot.document.title, kind: snapshot.document.kind }).document;
  return {
    document: { ...normalized, id: current.id, version: current.version + 1, metadata: { ...normalized.metadata, updatedAt: Date.now() } },
    previous: current, note: `${restoredByNote} (source v${snapshot.version})`,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Optimistic revisions and idempotent mutations
 * ---------------------------------------------------------------------------------------------------------- */

export interface RevisionInfo { documentId: string; version: number; fingerprint: string }

export function revisionInfo(document: CreativeDocument, versionOverride?: number): RevisionInfo {
  return { documentId: document.id, version: versionOverride ?? document.version, fingerprint: documentFingerprint(document) };
}

export function checkOptimisticSave(baseVersion: number, current: CreativeDocument, incoming: CreativeDocument): { ok: boolean; code: 'ok' | 'version_conflict' | 'no_change'; currentVersion: number; currentFingerprint: string } {
  if (baseVersion !== current.version) {
    return { ok: false, code: 'version_conflict', currentVersion: current.version, currentFingerprint: documentFingerprint(current) };
  }
  if (documentFingerprint(incoming) === documentFingerprint(current)) return { ok: false, code: 'no_change', currentVersion: current.version, currentFingerprint: documentFingerprint(current) };
  return { ok: true, code: 'ok', currentVersion: current.version, currentFingerprint: documentFingerprint(current) };
}

export interface CreativeMutationEnvelope {
  mutationId: string;
  documentId: string;
  kind: 'save_document' | 'save_page' | 'add_page' | 'remove_page' | 'reorder_pages' | 'update_project' | 'restore_version';
  baseVersion: number;
  clientId: string;
  userId: string;
  createdAt: number;
  pageId?: string | null;
  payloadHash?: string;
}

/** Coalesces and deduplicates pending offline mutations for idempotent replay. */
export function normalizeMutationQueue(queue: CreativeMutationEnvelope[]): CreativeMutationEnvelope[] {
  const byId = new Map<string, CreativeMutationEnvelope>();
  for (const m of queue.slice(-CREATIVE_MAX_OFFLINE_MUTATIONS)) {
    if (!byId.has(m.mutationId)) byId.set(m.mutationId, m);
  }
  const list = [...byId.values()].sort((a, b) => a.createdAt - b.createdAt || a.mutationId.localeCompare(b.mutationId));
  // Coalesce repeated save_page/save_document for the same page: keep latest mutation id but earliest baseVersion.
  const out: CreativeMutationEnvelope[] = [];
  const indexByKey = new Map<string, number>();
  for (const m of list) {
    const key = `${m.kind}:${m.pageId ?? m.documentId}`;
    if (m.kind === 'save_page' || m.kind === 'save_document') {
      const existingIdx = indexByKey.get(key);
      if (existingIdx !== undefined) {
        const existing = out[existingIdx]!;
        out[existingIdx] = { ...m, baseVersion: Math.min(existing.baseVersion, m.baseVersion), createdAt: m.createdAt };
        continue;
      }
      indexByKey.set(key, out.length);
    }
    out.push(m);
  }
  return out;
}

export function nextMutationId(prefix = 'mut'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

/* ------------------------------------------------------------------------------------------------------------
 * Page-level three-way merge & offline drafts
 * ---------------------------------------------------------------------------------------------------------- */

export interface MergeResult {
  document: CreativeDocument;
  conflicts: Array<{ pageId: string; field: 'page' | 'metadata' | 'canvas' }>;
  requiresConfirmation: boolean;
  localChangedPages: string[];
  remoteChangedPages: string[];
  summary: string;
}

function pageFingerprint(page: CreativePage): string {
  return JSON.stringify({ name: page.name, layers: page.layers, background: page.background, interactive: page.interactive });
}

/**
 * Three-way merges local offline edits with remote edits. Non-conflicting page changes are combined;
 * any page changed on both sides is reported in `conflicts` and never silently discarded.
 * When `prefer` is supplied for isolated unit callers, conflict pages are chosen explicitly and still listed.
 */
export function mergeOfflineChanges(base: CreativeDocument, local: CreativeDocument, remote: CreativeDocument): MergeResult {
  const conflicts: MergeResult['conflicts'] = [];
  const localChangedPages: string[] = []; const remoteChangedPages: string[] = [];
  const basePages = new Map(base.pages.map((p) => [p.id, p]));
  const localPages = new Map(local.pages.map((p) => [p.id, p]));
  const remotePages = new Map(remote.pages.map((p) => [p.id, p]));
  const allIds = [...new Set([...basePages.keys(), ...localPages.keys(), ...remotePages.keys()])];
  const mergedPages: CreativePage[] = [];
  for (const id of allIds) {
    const b = basePages.get(id); const l = localPages.get(id); const r = remotePages.get(id);
    const fp = (p: CreativePage | undefined) => (p ? pageFingerprint(p) : 'missing');
    const localChanged = fp(l) !== fp(b); const remoteChanged = fp(r) !== fp(b);
    if (localChanged) localChangedPages.push(id);
    if (remoteChanged) remoteChangedPages.push(id);
    if (localChanged && !remoteChanged) { if (l) mergedPages.push(l); continue; }
    if (!localChanged && remoteChanged) { if (r) mergedPages.push(r); continue; }
    if (localChanged && remoteChanged && fp(l) !== fp(r)) {
      conflicts.push({ pageId: id, field: 'page' });
      // Keep local content in the candidate and mark for explicit resolution; remote remains available separately.
      if (l) mergedPages.push(l);
      else if (r) mergedPages.push(r);
      continue;
    }
    if (r) mergedPages.push(r);
    else if (l) mergedPages.push(l);
  }
  // Canvas metadata conflict detection.
  if (documentFingerprint({ ...base, pages: [] }) !== documentFingerprint({ ...local, pages: [] }) && documentFingerprint({ ...base, pages: [] }) !== documentFingerprint({ ...remote, pages: [] }) && documentFingerprint({ ...local, pages: [] }) !== documentFingerprint({ ...remote, pages: [] })) {
    conflicts.push({ pageId: '__document__', field: 'metadata' });
  }
  const candidate: CreativeDocument = {
    ...remote, pages: mergedPages.map((p, i) => ({ ...p, index: i })), metadata: { ...remote.metadata, updatedAt: Date.now() },
  };
  const normalized = normalizeCreativeDocument(candidate, { id: remote.id, title: remote.title, kind: remote.kind }).document;
  return {
    document: normalized, conflicts, requiresConfirmation: conflicts.length > 0,
    localChangedPages, remoteChangedPages,
    summary: conflicts.length === 0 ? 'Offline changes merged cleanly.' : `${conflicts.length} page${conflicts.length === 1 ? '' : 's'} changed on both devices. Review the highlighted pages before saving.`,
  };
}

export function resolveMergeConflict(merged: MergeResult, choices: Array<{ conflictIndex: number; choice: 'local' | 'remote' }>, local: CreativeDocument, remote: CreativeDocument): { document: CreativeDocument; remainingConflicts: number } {
  let document = merged.document;
  let remaining = merged.conflicts.length;
  for (const choice of choices) {
    const conflict = merged.conflicts[choice.conflictIndex];
    if (!conflict) continue;
    if (conflict.pageId === '__document__') {
      const source = choice.choice === 'local' ? local : remote;
      document = { ...document, canvas: source.canvas, title: source.title, exportSettings: source.exportSettings, metadata: { ...document.metadata, template: source.metadata.template, description: source.metadata.description } };
    } else {
      const sourcePages = (choice.choice === 'local' ? local : remote).pages;
      const chosen = sourcePages.find((p) => p.id === conflict.pageId);
      const index = document.pages.findIndex((p) => p.id === conflict.pageId);
      if (chosen && index >= 0) document = { ...document, pages: document.pages.map((p, i) => (i === index ? chosen : p)) };
      else if (!chosen && index >= 0) document = { ...document, pages: document.pages.filter((p, i) => i !== index).map((p, idx) => ({ ...p, index: idx })) };
    }
    remaining--;
  }
  return { document: { ...document, version: Math.max(local.version, remote.version) + 1 }, remainingConflicts: Math.max(0, remaining) };
}

/* ------------------------------------------------------------------------------------------------------------
 * Edit reservations
 * ---------------------------------------------------------------------------------------------------------- */

export interface EditReservationCheck {
  canEdit: boolean;
  lockedByOther: boolean;
  lockedByMe: boolean;
  expired: boolean;
  expiresAt: number | null;
  message: string;
}

export function checkEditReservation(input: { lockedBy: string | null; expiresAt: number | null; userId: string; now: number; graceMs?: number }): EditReservationCheck {
  if (!input.lockedBy || input.expiresAt === null) return { canEdit: true, lockedByOther: false, lockedByMe: false, expired: false, expiresAt: null, message: 'Free to edit.' };
  const expired = input.expiresAt + (input.graceMs ?? 15_000) < input.now;
  if (expired) return { canEdit: true, lockedByOther: false, lockedByMe: input.lockedBy === input.userId, expired: true, expiresAt: input.expiresAt, message: 'The previous edit reservation expired; you can save now.' };
  if (input.lockedBy === input.userId) return { canEdit: true, lockedByOther: false, lockedByMe: true, expired: false, expiresAt: input.expiresAt, message: 'You are editing this page.' };
  return { canEdit: false, lockedByOther: true, lockedByMe: false, expired: false, expiresAt: input.expiresAt, message: 'Your spouse is editing this page right now. You can still read, or save a local draft and try again shortly.' };
}

/* ------------------------------------------------------------------------------------------------------------
 * Autosave state
 * ---------------------------------------------------------------------------------------------------------- */

export interface AutosaveState {
  dirty: boolean;
  lastLocalChangeAt: number;
  lastSavedAt: number | null;
  lastSavedFingerprint: string | null;
  saving: boolean;
  status: 'saved' | 'unsaved' | 'saving' | 'offline' | 'conflict' | 'error';
  error: string | null;
}

export function createAutosaveState(document: CreativeDocument | null = null, savedAt: number | null = null): AutosaveState {
  return { dirty: false, lastLocalChangeAt: 0, lastSavedAt: savedAt, lastSavedFingerprint: document ? documentFingerprint(document) : null, saving: false, status: 'saved', error: null };
}

export function noteLocalChange(state: AutosaveState, document: CreativeDocument, now: number): AutosaveState {
  const fp = documentFingerprint(document);
  if (state.lastSavedFingerprint === fp) return { ...state, dirty: false, status: state.status === 'conflict' ? 'conflict' : 'saved' };
  return { ...state, dirty: true, lastLocalChangeAt: now, status: state.status === 'offline' ? 'offline' : state.status === 'conflict' ? 'conflict' : 'unsaved', error: null };
}

export function shouldAutosave(state: AutosaveState, now: number, options: { debounceMs?: number; maxIntervalMs?: number } = {}): boolean {
  if (!state.dirty || state.saving) return false;
  return now - state.lastLocalChangeAt >= (options.debounceMs ?? CREATIVE_SAVE_DEBOUNCE_MS);
}

export function noteSaveStart(state: AutosaveState): AutosaveState {
  return { ...state, saving: true, status: 'saving', error: null };
}

export function noteSaveSuccess(state: AutosaveState, document: CreativeDocument, savedAt: number): AutosaveState {
  return { ...state, saving: false, dirty: false, status: 'saved', lastSavedAt: savedAt, lastSavedFingerprint: documentFingerprint(document), error: null };
}

export function noteSaveFailure(state: AutosaveState, error: string, offline = false): AutosaveState {
  return { ...state, saving: false, status: offline ? 'offline' : state.status === 'conflict' ? 'conflict' : 'error', error: error.slice(0, 240), dirty: true };
}

export function noteSaveConflict(state: AutosaveState): AutosaveState {
  return { ...state, saving: false, status: 'conflict', dirty: true, error: 'Another device saved a newer version. Reload or compare before saving.' };
}

/* ------------------------------------------------------------------------------------------------------------
 * Version preview & duplication
 * ---------------------------------------------------------------------------------------------------------- */

export function previewSnapshot(snapshot: Pick<RevisionSnapshot, 'document'>): { title: string; pages: number; layers: number; fingerprint: string } {
  return { title: snapshot.document.title, pages: snapshot.document.pages.length, layers: countLayers(snapshot.document.pages.flatMap((p) => p.layers)), fingerprint: documentFingerprint(snapshot.document) };
}

export function duplicateSnapshotAsProjectDocument(snapshot: Pick<RevisionSnapshot, 'document'>, newTitle?: string): CreativeDocument {
  const doc = normalizeCreativeDocument(snapshot.document).document;
  return { ...doc, id: `cd_${Math.random().toString(36).slice(2, 14)}`, title: (newTitle ?? `${doc.title} copy`).slice(0, 160), version: 1, metadata: { ...doc.metadata, createdAt: Date.now(), updatedAt: Date.now(), template: doc.metadata.template, source: { type: 'project', id: doc.id } } };
}

export function pageLayerCount(document: CreativeDocument, pageId: string): number {
  const page = document.pages.find((p) => p.id === pageId);
  return page ? countLayers(allLayers(page.layers)) : 0;
}

export function createPageForkForConflict(document: CreativeDocument, pageId: string, newPageId: string): { document: CreativeDocument; pageId: string | null } {
  const page = document.pages.find((p) => p.id === pageId);
  if (!page) return { document, pageId: null };
  const copy: CreativePage = { ...JSON.parse(JSON.stringify(page)) as CreativePage, id: newPageId, name: `${page.name} (conflict copy)` };
  return { document: { ...document, pages: [...document.pages, copy].map((p, i) => ({ ...p, index: i })) }, pageId: newPageId };
}

export { adaptDocumentToAspect };
