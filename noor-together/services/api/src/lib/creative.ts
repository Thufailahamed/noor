/**
 * Creative Studio API domain helpers.
 *
 * Authorization is enforced in SQL + these helpers: a project is visible only to its owner or, when shared,
 * to the other spouse in the same couple. Documents are normalised through the shared creative engine and
 * structured JSON stays the source of truth. Private media is referenced via `media_references` and access is
 * recomputed on every save, visibility change, archive/delete and restore.
 */
import {
  buildImagePdf, countLayers, createBlankCreativeDocument, defaultPrintSpec, documentFingerprint, extractMediaReferences, giftArchetype,
  giftVisibilityForRecipient, instantiateCreativeTemplateDef, jpegInfo, normalizeCreativeDocument, normalizePrintSpec, planCreativeDocumentExport, printGeometry,
  validateGiftAssembly, validatePrintProject, type CreativeDocument, type CreativePage, type CreativeTemplateDef, type GiftTemplateConfig, type PrintSpec,
} from '@noor-together/creative';
import type {
  CreativeAssetCollectionDto, CreativeAssetDto, CreativeCommentDto, CreativeEditSessionDto, CreativeExportDto, CreativeExportJobDto, CreativeFolderDto,
  CreativePageDto, CreativeProjectDetailDto, CreativeProjectMemberDto, CreativeProjectSummaryDto, CreativeTemplateDef as TemplateDefDto, CreativeTemplateDto,
  CreativeVersionDetailDto, CreativeVersionDto, DigitalGiftDto, GiftItemDto, PrintProjectDto, ScheduledGiftDeliveryDto,
} from '@noor-together/types';
import type { Env } from '../env';
import { publish } from './couple';
import { all, first, run, stmt, track, uid } from './db';
import { ApiError, notFound } from './http';
import { accountExportBytes, addMediaReference, assertAttachableMedia, getMediaRow, memoryRowForUser, recomputeMediaAccess, sha256Hex } from './memories';

export function parseJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

/* ------------------------------------------------------------------------------------------------------------
 * Row shapes
 * ---------------------------------------------------------------------------------------------------------- */

export interface CreativeFolderRow {
  id: string; couple_id: string; owner_id: string; name: string; color: string; visibility: 'private' | 'shared'; position: number;
  created_at: number; updated_at: number; deleted_at: number | null;
}

export interface CreativeProjectRow {
  id: string; couple_id: string; owner_id: string; folder_id: string | null; title: string; description: string | null; kind: CreativeProjectSummaryDto['kind'];
  category: string | null; status: CreativeProjectSummaryDto['status']; visibility: 'private' | 'shared'; is_favorite: number; template_key: string | null;
  template_version: number | null; source_type: CreativeProjectSummaryDto['sourceType']; source_id: string | null; cover_media_id: string | null; page_count: number;
  version: number; last_edited_by: string | null; client_id: string | null; created_at: number; updated_at: number; completed_at: number | null;
  archived_at: number | null; deleted_at: number | null;
  document_fingerprint?: string | null; latest_export_status?: CreativeExportJobDto['status'] | null;
}

export interface CreativeDocumentRow {
  id: string; project_id: string; couple_id: string; schema_version: number; kind: string; title: string; document: string; fingerprint: string;
  version: number; metadata: string; created_at: number; updated_at: number;
}

export interface CreativePageRow {
  id: string; document_id: string; project_id: string; couple_id: string; page_index: number; name: string; page_size: string; document: string;
  version: number; template_key: string | null; preview_media_id: string | null; updated_by: string | null; created_at: number; updated_at: number;
}

export interface CreativeVersionRow {
  id: string; document_id: string; project_id: string; couple_id: string; page_id: string | null; scope: 'document' | 'page'; version: number;
  version_key: string; document: string; fingerprint: string; stats: string; kind: CreativeVersionDto['kind']; note: string | null;
  created_by: string | null; created_at: number;
}

export interface CreativeTemplateRow {
  key: string; category: CreativeTemplateDto['category']; collection: string; version: number; title: string; description: string; tags: string;
  supported_dimensions: string; supported_media_types: string; editable_placeholders: string; required_assets: string; optional_assets: string;
  typography: string; color_palette: string; layout_constraints: string; animation: string; preview: string; licensing: string;
  publication_status: 'draft' | 'published' | 'archived'; entitlement: 'free' | 'plus_future'; engine: string; position: number; created_at: number; updated_at: number;
}

export interface CreativeExportJobRow {
  id: string; couple_id: string; project_id: string | null; requested_by: string | null; kind: CreativeExportJobDto['kind']; format: CreativeExportJobDto['format'];
  resolution: string | null; options: string; status: CreativeExportJobDto['status']; progress: number; stage: string | null; result_media_id: string | null;
  result_payload: string | null; error: string | null; idempotency_key: string | null; created_at: number; updated_at: number; started_at: number | null;
  completed_at: number | null;
}

export interface CreativeExportRow {
  id: string; job_id: string | null; film_job_id: string | null; couple_id: string; project_id: string | null; owner_id: string | null; title: string; format: CreativeExportDto['format'];
  mime: string | null; bytes: number; page_count: number; width: number | null; height: number | null; checksum: string | null; media_id: string | null;
  source_fingerprint: string | null; retention_until: number | null; created_at: number;
}

export interface PrintProjectRow {
  id: string; couple_id: string; owner_id: string; creative_project_id: string | null; title: string; page_size_key: string; width_mm: number; height_mm: number;
  orientation: 'portrait' | 'landscape'; margin_mm: number; bleed_mm: number; safe_area_mm: number; dpi: number; paper_type: 'matte' | 'gloss' | 'linen' | 'cotton';
  page_count: number; spec: string; validation: string; status: PrintProjectDto['status']; visibility: 'private' | 'shared'; version: number;
  last_export_id: string | null; created_at: number; updated_at: number; deleted_at: number | null;
}

export interface DigitalGiftRow {
  id: string; couple_id: string; sender_id: string; recipient_id: string | null; archetype_key: string; template_key: string | null; template_version: number | null;
  title: string; message: string | null; status: 'draft' | 'scheduled' | 'sent' | 'opened' | 'cancelled'; deliver_at: number | null; timezone: string;
  items: string; sealed_at: number | null; sent_at: number | null; opened_at: number | null; cancelled_at: number | null; client_id: string | null;
  created_at: number; updated_at: number; deleted_at: number | null;
}

export interface ScheduledGiftRow {
  id: string; gift_id: string; couple_id: string; recipient_id: string; deliver_at: number; timezone: string;
  status: ScheduledGiftDeliveryDto['status']; attempts: number; last_error: string | null; created_at: number; updated_at: number; delivered_at: number | null;
}

/* ------------------------------------------------------------------------------------------------------------
 * Access helpers
 * ---------------------------------------------------------------------------------------------------------- */

export function canViewCreativeProject(row: Pick<CreativeProjectRow, 'owner_id' | 'visibility' | 'status' | 'deleted_at'>, userId: string): boolean {
  const owner = row.owner_id === userId;
  if (row.deleted_at || row.status === 'deleted') return owner;
  if (row.status === 'archived') return owner;
  return owner || row.visibility === 'shared';
}

export function canEditCreativeProject(row: Pick<CreativeProjectRow, 'owner_id' | 'visibility' | 'status' | 'deleted_at'>, userId: string): boolean {
  if (row.deleted_at || row.status === 'deleted' || row.status === 'archived') return false;
  return row.owner_id === userId || row.visibility === 'shared';
}

export function canDeleteCreativeProject(row: Pick<CreativeProjectRow, 'owner_id'>, userId: string): boolean {
  return row.owner_id === userId;
}

export async function creativeProjectRowForUser(env: Env, id: string, coupleId: string, userId: string, options: { allowDeleted?: boolean } = {}): Promise<CreativeProjectRow> {
  const row = await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE id=? AND couple_id=?', id, coupleId);
  if (!row) throw notFound();
  if (!canViewCreativeProject(row, userId)) {
    // Shared project members can view private? no. Owner can view own deleted/archived via detail.
    throw notFound();
  }
  if (!options.allowDeleted && (row.deleted_at || row.status === 'deleted')) throw notFound();
  return row;
}

export async function folderRowForUser(env: Env, id: string, coupleId: string, userId: string, manage = false): Promise<CreativeFolderRow> {
  const row = await first<CreativeFolderRow>(env, 'SELECT * FROM creative_project_folders WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  if (row.owner_id !== userId) {
    if (row.visibility !== 'shared') throw notFound();
    if (manage) throw new ApiError(403, 'forbidden', 'Only the owner can change this folder');
  }
  return row;
}

export async function creativeFolderDto(env: Env, row: CreativeFolderRow, userId: string): Promise<CreativeFolderDto> {
  const count = await first<{ n: number }>(env,
    `SELECT COUNT(*) AS n FROM creative_projects p WHERE p.folder_id=? AND p.deleted_at IS NULL AND p.status<>'deleted' AND (p.owner_id=? OR (p.visibility='shared' AND p.status<>'archived'))`,
    row.id, userId);
  return {
    id: row.id, name: row.name, color: row.color, visibility: row.visibility, position: row.position, projectCount: count?.n ?? 0,
    createdAt: row.created_at, updatedAt: row.updated_at, mine: row.owner_id === userId, canEdit: row.owner_id === userId, canDelete: row.owner_id === userId,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Project & document DTO mapping
 * ---------------------------------------------------------------------------------------------------------- */

export function creativeProjectSummaryDto(row: CreativeProjectRow, userId: string): CreativeProjectSummaryDto {
  const mine = row.owner_id === userId;
  return {
    id: row.id, title: row.title, description: row.description, kind: row.kind, category: row.category, status: row.status, visibility: row.visibility,
    isFavorite: Boolean(row.is_favorite), folderId: row.folder_id, templateKey: row.template_key, templateVersion: row.template_version,
    sourceType: row.source_type, sourceId: row.source_id, coverMediaId: row.cover_media_id, pageCount: row.page_count, version: row.version,
    ownerId: row.owner_id, lastEditedBy: row.last_edited_by, createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
    archivedAt: row.archived_at, deletedAt: row.deleted_at, mine, canEdit: canEditCreativeProject(row, userId), canDelete: canDeleteCreativeProject(row, userId),
    exportStatus: (row.latest_export_status as CreativeProjectSummaryDto['exportStatus']) ?? null, latestExport: null,
    documentFingerprint: row.document_fingerprint ?? null,
  };
}

export function creativePageDto(row: CreativePageRow, lockedBy: string | null, lockExpiresAt: number | null): CreativePageDto {
  const page = parseJson<CreativePage | null>(row.document, null);
  const fallback: CreativePage = {
    id: row.id, name: row.name, index: row.page_index,
    background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-ivory', overlayOpacity: 0.2 },
    layers: [], transitionKey: null, bookmarked: false, interactive: false,
  };
  return {
    id: row.id, projectId: row.project_id, documentId: row.document_id, index: row.page_index, name: row.name, page: page ?? fallback,
    version: row.version, templateKey: row.template_key, previewMediaId: row.preview_media_id, updatedBy: row.updated_by, updatedAt: row.updated_at,
    lockedBy, lockExpiresAt,
  };
}

export function creativeCommentDto(row: Record<string, unknown>, userId: string): CreativeCommentDto {
  return {
    id: String(row.id), projectId: String(row.project_id), pageId: (row.page_id as string | null) ?? null, authorId: (row.author_id as string | null) ?? null,
    body: String(row.body), createdAt: Number(row.created_at), resolvedAt: (row.resolved_at as number | null) ?? null, mine: row.author_id === userId,
  };
}

export async function creativeDocumentForProject(env: Env, projectId: string): Promise<{ row: CreativeDocumentRow; document: CreativeDocument } | null> {
  const row = await first<CreativeDocumentRow>(env, 'SELECT * FROM creative_documents WHERE project_id=?', projectId);
  if (!row) return null;
  const raw = parseJson<Record<string, unknown>>(row.document, {});
  const normalized = normalizeCreativeDocument(raw, { id: row.id, title: row.title, kind: row.kind as CreativeDocument['kind'] }).document;
  return { row, document: normalized };
}

export async function creativeProjectDetailDto(env: Env, row: CreativeProjectRow, userId: string): Promise<CreativeProjectDetailDto> {
  const [doc, pageRows, locks, members, comments] = await Promise.all([
    creativeDocumentForProject(env, row.id),
    all<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE project_id=? ORDER BY page_index', row.id),
    all<{ page_id: string; user_id: string; expires_at: number }>(env, 'SELECT page_id,user_id,expires_at FROM creative_edit_sessions WHERE project_id=? AND released_at IS NULL AND expires_at>?', row.id, Date.now()),
    all<{ user_id: string; role: CreativeProjectMemberDto['role']; created_at: number }>(env, 'SELECT user_id,role,created_at FROM creative_project_members WHERE project_id=? ORDER BY created_at', row.id),
    all<Record<string, unknown>>(env, 'SELECT * FROM creative_project_comments WHERE project_id=? AND deleted_at IS NULL ORDER BY created_at', row.id),
  ]);
  const lockMap = new Map(locks.map((l) => [l.page_id, l]));
  const pages = pageRows.map((p) => {
    const lock = lockMap.get(p.id);
    return creativePageDto(p, lock?.user_id ?? null, lock?.expires_at ?? null);
  });
  const latestVersionRow = await first<CreativeVersionRow>(env, 'SELECT * FROM creative_document_versions WHERE project_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1', row.id);
  const latestExportRow = await first<CreativeExportRow>(env, 'SELECT * FROM creative_exports WHERE project_id=? ORDER BY created_at DESC LIMIT 1', row.id);
  const latestJob = await first<{ status: CreativeExportJobDto['status'] }>(env, 'SELECT status FROM creative_export_jobs WHERE project_id=? ORDER BY created_at DESC LIMIT 1', row.id);
  return {
    ...creativeProjectSummaryDto({ ...row, latest_export_status: latestJob?.status ?? row.latest_export_status ?? null, document_fingerprint: doc?.row.fingerprint ?? row.document_fingerprint ?? null }, userId),
    document: doc?.document ?? null, documentId: doc?.row.id ?? null, documentVersion: doc?.row.version ?? 0, documentFingerprint: doc?.row.fingerprint ?? null,
    pages, members: members.map((m) => ({ userId: m.user_id, role: m.role, createdAt: m.created_at })),
    comments: comments.map((c) => creativeCommentDto(c, userId)),
    latestVersion: latestVersionRow ? creativeVersionDto(latestVersionRow) : null,
    latestExport: latestExportRow ? creativeExportDto(latestExportRow) : null,
    exportStatus: (latestJob?.status as CreativeProjectSummaryDto['exportStatus']) ?? null,
  };
}

export function creativeVersionDto(row: CreativeVersionRow): CreativeVersionDto {
  return {
    id: row.id, projectId: row.project_id, documentId: row.document_id, pageId: row.page_id, scope: row.scope, version: row.version, fingerprint: row.fingerprint,
    kind: row.kind, note: row.note, createdBy: row.created_by, createdAt: row.created_at, stats: parseJson(row.stats, {}),
  };
}

export function creativeVersionDetailDto(row: CreativeVersionRow): CreativeVersionDetailDto {
  return {
    ...creativeVersionDto(row),
    document: parseJson<CreativeDocument | CreativePage>(row.document, {} as CreativeDocument),
  };
}

export function creativeEditSessionDto(row: { id: string; page_id: string; document_id: string; project_id: string; user_id: string; base_version: number; acquired_at: number; expires_at: number }): CreativeEditSessionDto {
  return { id: row.id, pageId: row.page_id, documentId: row.document_id, projectId: row.project_id, userId: row.user_id, baseVersion: row.base_version, acquiredAt: row.acquired_at, expiresAt: row.expires_at };
}

/* ------------------------------------------------------------------------------------------------------------
 * Project creation, page sync, documents and versions
 * ---------------------------------------------------------------------------------------------------------- */

export interface CreativeProjectCreateInput {
  title: string; kind: CreativeProjectSummaryDto['kind']; description?: string | null; category?: string | null; visibility: 'private' | 'shared';
  templateKey?: string | null; templateVersion?: number | null; sourceType?: CreativeProjectSummaryDto['sourceType']; sourceId?: string | null; folderId?: string | null;
  coverMediaId?: string | null; mediaIds?: string[]; text?: { title?: string; subtitle?: string; message?: string; date?: string; names?: string };
  width?: number; height?: number; document?: unknown; clientId?: string;
}

const PRESET_BY_KIND: Record<string, string> = {
  scrapbook: 'scrapbook', collage: 'portrait', card: 'portrait', invitation: 'invitation', poster: 'portrait', memory_book: 'scrapbook',
  wedding_book: 'scrapbook', travel_journal: 'scrapbook', printable: 'a4', social: 'square', gift: 'portrait', timeline_poster: 'landscape', film: 'film_landscape',
};

export async function creativeTemplateRow(env: Env, key: string): Promise<CreativeTemplateRow | null> {
  return (await first<CreativeTemplateRow>(env, 'SELECT * FROM creative_templates WHERE key=?', key)) ?? null;
}

export function templateDefFromRow(row: CreativeTemplateRow): CreativeTemplateDto {
  const def: CreativeTemplateDef = {
    key: row.key, version: row.version, title: row.title, description: row.description, category: row.category, collection: row.collection,
    tags: parseJson<string[]>(row.tags, []), supportedDimensions: parseJson(row.supported_dimensions, []), supportedMediaTypes: parseJson(row.supported_media_types, []),
    editablePlaceholders: parseJson<string[]>(row.editable_placeholders, []), requiredAssets: parseJson<string[]>(row.required_assets, []),
    optionalAssets: parseJson<string[]>(row.optional_assets, []), typography: parseJson(row.typography, { presets: [], fonts: [] }),
    colorPalette: parseJson<string[]>(row.color_palette, []), layoutConstraints: parseJson(row.layout_constraints, {}) as CreativeTemplateDef['layoutConstraints'], animation: parseJson(row.animation, { presets: [], defaultKey: 'soft-fade', reducedMotion: 'static' }),
    preview: parseJson(row.preview, { kind: 'procedural', motifKey: 'heart', backgroundKey: 'paper-ivory', palette: [], sampleText: row.title }),
    licensing: parseJson(row.licensing, { provenance: 'Original NOOR Together procedural design', license: 'NOOR Together original work', commercialUse: true, entitlement: row.entitlement }),
    publication: { status: row.publication_status }, entitlement: row.entitlement, engine: parseJson(row.engine, {}) as CreativeTemplateDef['engine'], position: row.position,
  };
  return { ...(def as TemplateDefDto), favorited: false } as CreativeTemplateDto;
}

export async function validateDocumentReferences(env: Env, coupleId: string, userId: string, document: CreativeDocument) {
  const refs = extractMediaReferences(document);
  for (const mediaId of refs.mediaIds) await assertAttachableMedia(env, mediaId, coupleId, userId);
  for (const memoryId of refs.memoryIds) {
    const memory = await memoryRowForUser(env, memoryId, coupleId, userId);
    if (!memory) throw new ApiError(400, 'invalid_memory', 'A selected memory is not available to you');
  }
  const checkedCapsules = new Set<string>();
  for (const ref of refs.interactiveRefs) {
    const r = ref.refs;
    if (r.capsuleId && !checkedCapsules.has(`c:${r.capsuleId}`)) {
      checkedCapsules.add(`c:${r.capsuleId}`);
      const capsule = await first<{ id: string; created_by: string | null; status: string }>(env, 'SELECT id,created_by,status FROM time_capsules WHERE id=? AND couple_id=?', r.capsuleId, coupleId);
      if (!capsule || (capsule.status === 'draft' && capsule.created_by !== userId)) throw new ApiError(400, 'invalid_interactive_reference', 'A linked sealed capsule is not available');
    }
    if (r.milestoneId && !checkedCapsules.has(`m:${r.milestoneId}`)) {
      checkedCapsules.add(`m:${r.milestoneId}`);
      const milestone = await first<{ id: string; created_by: string | null; is_visible: number }>(env, 'SELECT id,created_by,is_visible FROM relationship_milestones WHERE id=? AND couple_id=? AND deleted_at IS NULL', r.milestoneId, coupleId);
      if (!milestone || (!milestone.is_visible && milestone.created_by !== userId)) throw new ApiError(400, 'invalid_interactive_reference', 'A linked milestone is not available');
    }
    if (r.letterId && !checkedCapsules.has(`l:${r.letterId}`)) {
      checkedCapsules.add(`l:${r.letterId}`);
      const letter = await first<{ id: string }>(env, 'SELECT id FROM future_letters WHERE id=? AND couple_id=?', r.letterId, coupleId);
      if (!letter) throw new ApiError(400, 'invalid_interactive_reference', 'A linked letter is not available');
    }
  }
  return refs;
}

export async function syncCreativeMediaReferences(env: Env, projectId: string, coupleId: string, userId: string, document: CreativeDocument): Promise<void> {
  const refs = extractMediaReferences(document);
  const existing = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='creative' AND ref_id=?", projectId);
  const next = new Set(refs.mediaIds);
  for (const old of existing) {
    if (!next.has(old.media_id)) {
      await run(env, "DELETE FROM media_references WHERE media_id=? AND ref_type='creative' AND ref_id=?", old.media_id, projectId);
      await recomputeMediaAccess(env, old.media_id);
    }
  }
  for (const mediaId of refs.mediaIds) await addMediaReference(env, { mediaId, coupleId, refType: 'creative', refId: projectId, ownerId: userId });
}

async function syncCreativePages(env: Env, documentId: string, projectId: string, coupleId: string, document: CreativeDocument, userId: string): Promise<void> {
  const existing = await all<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE document_id=?', documentId);
  const existingMap = new Map(existing.map((p) => [p.id, p]));
  if (existing.length) await run(env, 'UPDATE creative_pages SET page_index=page_index+100000 WHERE document_id=?', documentId);
  const now = Date.now();
  const keep = new Set<string>();
  for (let index = 0; index < document.pages.length; index++) {
    const page = document.pages[index]!;
    keep.add(page.id);
    const docJson = JSON.stringify(page);
    const pageSize = JSON.stringify({ width: document.canvas.width, height: document.canvas.height, aspect: document.canvas.aspect });
    const prev = existingMap.get(page.id);
    if (prev) {
      const changed = prev.document !== docJson;
      await run(env, 'UPDATE creative_pages SET page_index=?, name=?, page_size=?, document=?, version=?, updated_by=?, updated_at=? WHERE id=? AND document_id=?',
        index, page.name, pageSize, docJson, prev.version + (changed ? 1 : 0), userId, now, page.id, documentId);
    } else {
      await run(env, `INSERT INTO creative_pages (id,document_id,project_id,couple_id,page_index,name,page_size,document,version,template_key,preview_media_id,updated_by,created_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,1,?,NULL,?,?,?)`, page.id, documentId, projectId, coupleId, index, page.name, pageSize, docJson, null, userId, now, now);
    }
  }
  for (const old of existing) if (!keep.has(old.id)) await run(env, 'DELETE FROM creative_pages WHERE id=? AND document_id=?', old.id, documentId);
}

function documentStats(document: CreativeDocument) {
  return { pages: document.pages.length, layers: countLayers(document.pages.flatMap((p) => p.layers)), bytes: JSON.stringify(document).length };
}

export async function recordCreativeVersion(env: Env, input: {
  documentId: string; projectId: string; coupleId: string; pageId?: string | null; scope: 'document' | 'page'; version: number; document: unknown;
  fingerprint: string; kind: CreativeVersionDto['kind']; note?: string | null; createdBy: string; stats: Record<string, number>;
}): Promise<void> {
  const now = Date.now();
  const versionKey = input.scope === 'page' ? `page:${input.pageId}:${input.version}` : `doc:${input.version}`;
  const pageId = input.pageId ?? null;
  await run(env, `INSERT OR IGNORE INTO creative_document_versions (id,document_id,project_id,couple_id,page_id,scope,version,version_key,document,fingerprint,stats,kind,note,created_by,created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`, uid(), input.documentId, input.projectId, input.coupleId, pageId, input.scope, input.version, versionKey,
    JSON.stringify(input.document), input.fingerprint, JSON.stringify(input.stats), input.kind, input.note ?? null, input.createdBy, now);
  // Retention: newest 60 autosaves within 30 days, newest 200 manual/restore snapshots. Snapshots never contain hidden content.
  await run(env, `DELETE FROM creative_document_versions WHERE id IN (
      SELECT id FROM creative_document_versions WHERE document_id=? AND kind='autosave' ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET 60)`, input.documentId);
  await run(env, "DELETE FROM creative_document_versions WHERE document_id=? AND kind='autosave' AND created_at<?", input.documentId, now - 30 * 86_400_000);
  await run(env, `DELETE FROM creative_document_versions WHERE id IN (
      SELECT id FROM creative_document_versions WHERE document_id=? AND kind<>'autosave' ORDER BY created_at DESC, rowid DESC LIMIT -1 OFFSET 200)`, input.documentId);
}

export function prepareDocument(raw: unknown, existing: { id?: string; title?: string; kind?: CreativeDocument['kind']; document?: CreativeDocument | null }): { document: CreativeDocument; issues: string[] } {
  const normalized = normalizeCreativeDocument(raw, { id: existing.id, title: existing.title, kind: existing.kind });
  const document = normalized.document;
  const previous = existing.document;
  if (previous) {
    document.id = previous.id;
    document.version = previous.version;
    document.metadata.createdAt = previous.metadata.createdAt;
    if (!document.metadata.template && previous.metadata.template) document.metadata.template = previous.metadata.template;
    if (!document.metadata.rtl) document.metadata.rtl = previous.metadata.rtl;
  }
  document.metadata.updatedAt = Math.max(Date.now(), previous?.metadata.updatedAt ?? 0);
  return { document, issues: normalized.issues };
}

export async function createCreativeProject(env: Env, coupleId: string, userId: string, partnerId: string | null, input: CreativeProjectCreateInput): Promise<CreativeProjectDetailDto> {
  if (input.kind === 'film') throw new ApiError(400, 'invalid_kind', 'Create memory films through the Film Studio endpoint.');
  if (input.folderId) await folderRowForUser(env, input.folderId, coupleId, userId);
  if (input.coverMediaId) await assertAttachableMedia(env, input.coverMediaId, coupleId, userId);
  if (input.clientId) {
    const existing = await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE owner_id=? AND client_id=?', userId, input.clientId);
    if (existing) return creativeProjectDetailDto(env, existing, userId);
  }
  let template: CreativeTemplateRow | null = null;
  if (input.templateKey) {
    template = await creativeTemplateRow(env, input.templateKey);
    if (!template || template.publication_status !== 'published') throw new ApiError(400, 'template_unavailable', 'That template is not available');
    if (template.category === 'film') throw new ApiError(400, 'use_film_endpoint', 'Create films through the Film Studio endpoint.');
    if (input.templateVersion && input.templateVersion !== template.version) throw new ApiError(409, 'template_version_mismatch', 'This template was updated. Reload the template before using it.');
  }
  const now = Date.now();
  const id = uid();
  let document: CreativeDocument;
  const blankTitle = input.text?.title?.trim() || input.title;
  if (input.document !== undefined) {
    const prepared = prepareDocument(input.document, { kind: input.kind, title: blankTitle });
    document = prepared.document;
    if (template) document.metadata.template = { key: template.key, version: template.version, category: template.category };
  } else if (template) {
    const def = templateDefFromRow(template);
    const instantiated = instantiateCreativeTemplateDef(def, {
      title: blankTitle, mediaIds: input.mediaIds ?? [],
      text: { title: input.text?.title ?? blankTitle, subtitle: input.text?.subtitle, message: input.text?.message, date: input.text?.date, names: input.text?.names },
      width: input.width, height: input.height, rtl: Boolean(input.text?.names && /[\u0600-\u06FF]/.test(input.text.names)),
    });
    if (instantiated.filmTemplateKey) throw new ApiError(400, 'use_film_endpoint', 'Create films through the Film Studio endpoint.');
    if (!instantiated.document) throw new ApiError(400, 'template_unavailable', 'This template cannot be instantiated as a document');
    document = instantiated.document;
    document.kind = input.kind;
    document.title = blankTitle;
    document.metadata.template = { key: template.key, version: template.version, category: template.category };
  } else {
    document = createBlankCreativeDocument({ kind: input.kind, title: blankTitle, presetKey: PRESET_BY_KIND[input.kind] ?? 'portrait', width: input.width, height: input.height });
  }
  document.id = uid();
  document = { ...document, pages: document.pages.map((page, index) => ({ ...page, id: uid(), index })) };
  document.title = blankTitle.slice(0, 160);
  document.metadata.createdAt = now; document.metadata.updatedAt = now;
  document.metadata.source = input.sourceType ? { type: input.sourceType, id: input.sourceId ?? null } : template ? { type: 'template', id: template.key } : { type: 'blank', id: null };
  document.metadata.description = input.description ?? document.metadata.description;
  const normalized = normalizeCreativeDocument(document, { id: document.id, kind: input.kind, title: document.title }).document;
  document = normalized;
  await validateDocumentReferences(env, coupleId, userId, document);
  const fingerprint = documentFingerprint(document);
  await run(env, `INSERT INTO creative_projects (id,couple_id,owner_id,folder_id,title,description,kind,category,status,visibility,is_favorite,template_key,template_version,source_type,source_id,cover_media_id,page_count,version,last_edited_by,client_id,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?, 'draft', ?,0,?,?,?,?,?,?,1,?,?,?,?)`,
    id, coupleId, userId, input.folderId ?? null, document.title, input.description ?? null, input.kind, input.category ?? null, input.visibility,
    template?.key ?? null, template?.version ?? null, document.metadata.source?.type ?? null, document.metadata.source?.id ?? null, input.coverMediaId ?? null,
    document.pages.length, userId, input.clientId ?? null, now, now);
  const documentId = uid();
  await run(env, `INSERT INTO creative_documents (id,project_id,couple_id,schema_version,kind,title,document,fingerprint,version,metadata,created_at,updated_at)
    VALUES (?,?,?,?,?,?,?,?,1,?,?,?)`, documentId, id, coupleId, document.schemaVersion, document.kind, document.title, JSON.stringify(document), fingerprint, JSON.stringify(document.metadata), now, now);
  await syncCreativePages(env, documentId, id, coupleId, document, userId);
  await recordCreativeVersion(env, { documentId, projectId: id, coupleId, scope: 'document', version: 1, document, fingerprint, kind: 'manual', note: 'Initial version', createdBy: userId, stats: documentStats(document) });
  await syncCreativeMediaReferences(env, id, coupleId, userId, document);
  await run(env, 'INSERT INTO creative_project_members (project_id,user_id,role,invited_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(project_id,user_id) DO NOTHING', id, userId, 'owner', userId, now);
  if (input.visibility === 'shared' && partnerId) {
    await run(env, 'INSERT INTO creative_project_members (project_id,user_id,role,invited_by,created_at) VALUES (?,?,?,?,?) ON CONFLICT(project_id,user_id) DO NOTHING', id, partnerId, 'editor', userId, now);
  }
  await track(env, 'creative_project_created', userId, coupleId);
  if (template) await track(env, 'creative_template_selected', userId, coupleId);
  await publish(env, coupleId, 'creative.project.updated', userId, { projectId: id, kind: input.kind, status: 'draft', version: 1 });
  const row = (await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE id=?', id))!;
  return creativeProjectDetailDto(env, row, userId);
}

/** Persists a full creative document save with optimistic project/document versioning. */
export async function saveCreativeProjectDocument(env: Env, project: CreativeProjectRow, userId: string, input: { document: unknown; baseVersion: number; kind?: CreativeProjectRow['kind']; title?: string; note?: string; snapshotKind?: 'autosave' | 'manual' }): Promise<CreativeProjectDetailDto & { issues: string[] }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  if (input.baseVersion !== project.version) throw new ApiError(409, 'version_conflict', 'This project changed on another device. Reload or merge before saving.');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  const prepared = prepareDocument(input.document, { id: current.row.id, title: input.title ?? project.title, kind: project.kind as CreativeDocument['kind'], document: current.document });
  let document = prepared.document;
  if (project.template_key && project.template_version) document.metadata.template = { key: project.template_key, version: project.template_version, category: document.metadata.template?.category ?? null };
  if (input.kind) document.kind = input.kind;
  if (input.title) document.title = input.title;
  const fingerprint = documentFingerprint(document);
  if (fingerprint === current.row.fingerprint && document.title === current.row.title) {
    return { ...(await creativeProjectDetailDto(env, project, userId)), issues: prepared.issues };
  }
  const normalized = normalizeCreativeDocument(document, { id: current.row.id, kind: project.kind, title: document.title }).document;
  document = normalized;
  await validateDocumentReferences(env, project.couple_id, userId, document);
  const now = Date.now();
  const nextDocVersion = current.row.version + 1;
  const projectVersion = project.version + 1;
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, title=?, kind=?, metadata=?, updated_at=? WHERE id=?',
    JSON.stringify(document), fingerprint, nextDocVersion, document.title, document.kind, JSON.stringify(document.metadata), now, current.row.id);
  await syncCreativePages(env, current.row.id, project.id, project.couple_id, document, userId);
  await recordCreativeVersion(env, {
    documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, scope: 'document', version: nextDocVersion, document, fingerprint,
    kind: input.snapshotKind === 'manual' ? 'manual' : 'autosave', note: input.note ?? (input.snapshotKind === 'manual' ? 'Manual save point' : null),
    createdBy: userId, stats: documentStats(document),
  });
  await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, document);
  await run(env, 'UPDATE creative_projects SET title=?, page_count=?, version=?, last_edited_by=?, updated_at=? WHERE id=?', document.title, document.pages.length, projectVersion, userId, now, project.id);
  const saved = (await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE id=?', project.id))!;
  await track(env, input.snapshotKind === 'manual' ? 'creative_editor_saved_manual' : 'creative_editor_autosaved', userId, project.couple_id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, documentId: current.row.id, version: projectVersion });
  return { ...(await creativeProjectDetailDto(env, saved, userId)), issues: prepared.issues };
}

export async function saveCreativeProjectPage(env: Env, project: CreativeProjectRow, pageId: string, userId: string, input: { page: unknown; baseVersion: number; editSessionId?: string; note?: string }): Promise<CreativePageDto & { issues: string[]; projectVersion: number }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  const pageRow = await first<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE id=? AND project_id=? AND document_id=?', pageId, project.id, current.row.id);
  if (!pageRow) throw notFound();
  const now = Date.now();
  const active = await first<{ id: string; user_id: string; expires_at: number }>(env, 'SELECT id,user_id,expires_at FROM creative_edit_sessions WHERE page_id=? AND released_at IS NULL AND expires_at>?', pageId, now);
  if (input.editSessionId) {
    const session = await first<{ id: string; user_id: string; expires_at: number; released_at: number | null }>(env, 'SELECT id,user_id,expires_at,released_at FROM creative_edit_sessions WHERE id=? AND page_id=?', input.editSessionId, pageId);
    if (!session || session.user_id !== userId || session.released_at !== null || session.expires_at <= now) throw new ApiError(409, 'edit_session_invalid', 'Your edit reservation expired. Acquire a new one or save as a local draft.');
  } else if (active && active.user_id !== userId && active.expires_at > now) {
    throw new ApiError(409, 'page_locked', 'Your spouse is editing this page. Try again shortly or save a local draft.');
  }
  if (input.baseVersion !== pageRow.version) throw new ApiError(409, 'version_conflict', 'This page changed since you loaded it. Reload or compare versions before saving.');
  // Normalise the submitted page by replacing only this page inside the full document.
  const rawPage = input.page && typeof input.page === 'object' ? { ...(input.page as Record<string, unknown>), id: pageId } : {};
  const wrapper = { ...current.document, id: current.row.id, title: current.document.title, kind: current.document.kind, pages: current.document.pages.map((p) => (p.id === pageId ? rawPage : p)) };
  const normalized = normalizeCreativeDocument(wrapper, { id: current.row.id, title: current.document.title, kind: current.document.kind });
  const document = normalized.document;
  const page = document.pages.find((p) => p.id === pageId)!;
  // Ensure page.index matches its array position after normalisation.
  const index = document.pages.findIndex((p) => p.id === pageId);
  page.index = index;
  await validateDocumentReferences(env, project.couple_id, userId, document);
  const nextPageVersion = pageRow.version + 1;
  const nextDocVersion = current.row.version + 1;
  const projectVersion = project.version + 1;
  const fingerprint = documentFingerprint(document);
  await run(env, 'UPDATE creative_pages SET document=?, name=?, version=?, updated_by=?, updated_at=? WHERE id=?', JSON.stringify(page), page.name, nextPageVersion, userId, now, pageId);
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, metadata=?, updated_at=? WHERE id=?', JSON.stringify(document), fingerprint, nextDocVersion, JSON.stringify(document.metadata), now, current.row.id);
  await recordCreativeVersion(env, {
    documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, pageId, scope: 'page', version: nextPageVersion, document: page,
    fingerprint: documentFingerprint({ ...document, pages: [page] }), kind: 'autosave', note: input.note ?? null, createdBy: userId,
    stats: { pages: 1, layers: countLayers(page.layers), bytes: JSON.stringify(page).length },
  });
  await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, document);
  await run(env, 'UPDATE creative_projects SET version=?, page_count=?, last_edited_by=?, updated_at=? WHERE id=?', projectVersion, document.pages.length, userId, now, project.id);
  await track(env, 'creative_page_saved', userId, project.couple_id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, pageId, version: projectVersion });
  const updatedPage = (await first<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE id=?', pageId))!;
  return { ...creativePageDto(updatedPage, null, null), issues: normalized.issues, projectVersion };
}

export async function addCreativeProjectPage(env: Env, project: CreativeProjectRow, userId: string, input: { name?: string; page?: unknown; afterPageId?: string; templateKey?: string }): Promise<CreativePageDto & { projectVersion: number }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  if (project.status === 'archived' || project.status === 'deleted') throw new ApiError(409, 'project_archived', 'Restore this project before adding pages');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  const doc = current.document;
  if (doc.pages.length >= 200) throw new ApiError(400, 'validation_failed', 'A project can hold at most 200 pages');
  let pageRaw = input.page;
  if (pageRaw === undefined) {
    const template = input.templateKey ? await creativeTemplateRow(env, input.templateKey) : null;
    if (input.templateKey && (!template || template.publication_status !== 'published')) throw new ApiError(400, 'template_unavailable', 'That page template is not available');
    if (template) {
      const tempDoc = createBlankCreativeDocument({ kind: doc.kind, title: doc.title, presetKey: doc.canvas.presetKey, width: doc.canvas.width, height: doc.canvas.height });
      const inst = instantiateCreativeTemplateDef(templateDefFromRow(template), { title: doc.title, mediaIds: [], text: { title: input.name } });
      if (inst.document) { tempDoc.pages = [{ ...inst.document.pages[0]!, id: uid(), name: input.name ?? `Page ${doc.pages.length + 1}`, index: 0 }]; }
      pageRaw = tempDoc.pages[0];
    } else {
      pageRaw = {
        id: uid(), name: input.name ?? `Page ${doc.pages.length + 1}`, index: doc.pages.length,
        background: { type: 'paper', color: '#FAF3EA', paperKey: 'paper-ivory', overlayOpacity: 0.2 }, layers: [], transitionKey: null, bookmarked: false, interactive: false,
      };
    }
  } else {
    pageRaw = { ...(typeof pageRaw === 'object' && pageRaw ? pageRaw as Record<string, unknown> : {}), id: (pageRaw && typeof pageRaw === 'object' && typeof (pageRaw as Record<string, unknown>).id === 'string' && /^[a-zA-Z0-9._:-]{1,100}$/.test(String((pageRaw as Record<string, unknown>).id))) ? (pageRaw as Record<string, unknown>).id : uid() };
  }
  const pages = [...doc.pages];
  const afterIndex = input.afterPageId ? pages.findIndex((p) => p.id === input.afterPageId) : -1;
  pages.splice(afterIndex >= 0 ? afterIndex + 1 : pages.length, 0, pageRaw as CreativePage);
  const wrapper = { ...doc, pages: pages.map((p, i) => ({ ...p, index: i })) };
  const normalized = normalizeCreativeDocument(wrapper, { id: current.row.id, title: doc.title, kind: doc.kind });
  const document = normalized.document;
  document.pages.forEach((p, i) => { p.index = i; });
  await validateDocumentReferences(env, project.couple_id, userId, document);
  const now = Date.now();
  const projectVersion = project.version + 1;
  const fingerprint = documentFingerprint(document);
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, updated_at=? WHERE id=?', JSON.stringify(document), fingerprint, current.row.version + 1, now, current.row.id);
  await syncCreativePages(env, current.row.id, project.id, project.couple_id, document, userId);
  await recordCreativeVersion(env, { documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, scope: 'document', version: current.row.version + 1, document, fingerprint, kind: 'autosave', note: 'Page added', createdBy: userId, stats: documentStats(document) });
  await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, document);
  await run(env, 'UPDATE creative_projects SET version=?, page_count=?, last_edited_by=?, updated_at=? WHERE id=?', projectVersion, document.pages.length, userId, now, project.id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, version: projectVersion });
  const inserted = document.pages[afterIndex >= 0 ? afterIndex + 1 : document.pages.length - 1]!;
  const row = (await first<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE id=? AND document_id=?', inserted.id, current.row.id))!;
  return { ...creativePageDto(row, null, null), projectVersion };
}

export async function removeCreativeProjectPage(env: Env, project: CreativeProjectRow, pageId: string, userId: string): Promise<{ projectVersion: number }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  if (current.document.pages.length <= 1) throw new ApiError(409, 'last_page', 'A project needs at least one page');
  if (!current.document.pages.some((p) => p.id === pageId)) throw notFound();
  const document = { ...current.document, pages: current.document.pages.filter((p) => p.id !== pageId).map((p, i) => ({ ...p, index: i })) };
  await validateDocumentReferences(env, project.couple_id, userId, document);
  const now = Date.now();
  const fingerprint = documentFingerprint(document);
  const projectVersion = project.version + 1;
  await run(env, 'DELETE FROM creative_pages WHERE id=? AND project_id=?', pageId, project.id);
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, updated_at=? WHERE id=?', JSON.stringify(document), fingerprint, current.row.version + 1, now, current.row.id);
  await syncCreativePages(env, current.row.id, project.id, project.couple_id, document, userId);
  await recordCreativeVersion(env, { documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, scope: 'document', version: current.row.version + 1, document, fingerprint, kind: 'autosave', note: 'Page removed', createdBy: userId, stats: documentStats(document) });
  await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, document);
  await run(env, 'UPDATE creative_projects SET version=?, page_count=?, last_edited_by=?, updated_at=? WHERE id=?', projectVersion, document.pages.length, userId, now, project.id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, version: projectVersion });
  return { projectVersion };
}

export async function reorderCreativeProjectPages(env: Env, project: CreativeProjectRow, pageIds: string[], userId: string): Promise<{ projectVersion: number }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  const map = new Map(current.document.pages.map((p) => [p.id, p]));
  const ordered = pageIds.map((id) => map.get(id)).filter((p): p is CreativePage => Boolean(p));
  for (const p of current.document.pages) if (!ordered.includes(p)) ordered.push(p);
  const document = { ...current.document, pages: ordered.map((p, i) => ({ ...p, index: i })) };
  const now = Date.now();
  const projectVersion = project.version + 1;
  const fingerprint = documentFingerprint(document);
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, updated_at=? WHERE id=?', JSON.stringify(document), fingerprint, current.row.version + 1, now, current.row.id);
  await syncCreativePages(env, current.row.id, project.id, project.couple_id, document, userId);
  await recordCreativeVersion(env, { documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, scope: 'document', version: current.row.version + 1, document, fingerprint, kind: 'autosave', note: 'Pages reordered', createdBy: userId, stats: documentStats(document) });
  await run(env, 'UPDATE creative_projects SET version=?, last_edited_by=?, updated_at=? WHERE id=?', projectVersion, userId, now, project.id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, version: projectVersion });
  return { projectVersion };
}

export async function restoreCreativeVersion(env: Env, project: CreativeProjectRow, versionRow: CreativeVersionRow, userId: string, baseVersion?: number): Promise<CreativeProjectDetailDto | CreativePageDto & { projectVersion: number }> {
  if (!canEditCreativeProject(project, userId)) throw new ApiError(403, 'forbidden', 'You cannot edit this project');
  if (baseVersion !== undefined && baseVersion !== project.version) throw new ApiError(409, 'version_conflict', 'The project changed before this restore. Reload and try again.');
  const current = await creativeDocumentForProject(env, project.id);
  if (!current) throw notFound();
  const now = Date.now();
  if (versionRow.scope === 'page') {
    const snapshot = parseJson<CreativePage | null>(versionRow.document, null);
    const pageRow = await first<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE id=? AND project_id=?', versionRow.page_id ?? '', project.id);
    if (!snapshot || !pageRow) throw new ApiError(400, 'invalid_version', 'This page version can no longer be restored');
    const restoredPage = { ...snapshot, id: pageRow.id, index: pageRow.page_index };
    const document = normalizeCreativeDocument({ ...current.document, pages: current.document.pages.map((p) => (p.id === pageRow.id ? restoredPage : p)) }, { id: current.row.id, kind: project.kind, title: project.title }).document;
    const page = document.pages.find((p) => p.id === pageRow.id)!;
    await validateDocumentReferences(env, project.couple_id, userId, document);
    const nextPageVersion = pageRow.version + 1;
    const projectVersion = project.version + 1;
    await run(env, 'UPDATE creative_pages SET document=?, name=?, version=?, updated_by=?, updated_at=? WHERE id=?', JSON.stringify(page), page.name, nextPageVersion, userId, now, pageRow.id);
    await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, updated_at=? WHERE id=?', JSON.stringify(document), documentFingerprint(document), current.row.version + 1, now, current.row.id);
    await recordCreativeVersion(env, { documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, pageId: pageRow.id, scope: 'page', version: nextPageVersion, document: page, fingerprint: documentFingerprint({ ...document, pages: [page] }), kind: 'restore', note: `Restored page from v${versionRow.version}`, createdBy: userId, stats: { pages: 1, layers: countLayers(page.layers), bytes: JSON.stringify(page).length } });
    await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, document);
    await run(env, 'UPDATE creative_projects SET version=?, page_count=?, last_edited_by=?, updated_at=? WHERE id=?', projectVersion, document.pages.length, userId, now, project.id);
    await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, pageId: pageRow.id, version: projectVersion });
    const updated = (await first<CreativePageRow>(env, 'SELECT * FROM creative_pages WHERE id=?', pageRow.id))!;
    return { ...creativePageDto(updated, null, null), projectVersion };
  }
  const snapshot = parseJson<CreativeDocument | null>(versionRow.document, null);
  if (!snapshot) throw new ApiError(400, 'invalid_version', 'This version cannot be restored');
  const restored = normalizeCreativeDocument(snapshot, { id: current.row.id, kind: project.kind, title: project.title }).document;
  restored.id = current.row.id; restored.metadata.createdAt = current.document.metadata.createdAt;
  restored.metadata.template = current.document.metadata.template; restored.metadata.updatedAt = now;
  await validateDocumentReferences(env, project.couple_id, userId, restored);
  const projectVersion = project.version + 1;
  const nextDocVersion = current.row.version + 1;
  const fingerprint = documentFingerprint(restored);
  await run(env, 'UPDATE creative_documents SET document=?, fingerprint=?, version=?, title=?, metadata=?, updated_at=? WHERE id=?', JSON.stringify(restored), fingerprint, nextDocVersion, restored.title, JSON.stringify(restored.metadata), now, current.row.id);
  await syncCreativePages(env, current.row.id, project.id, project.couple_id, restored, userId);
  await recordCreativeVersion(env, { documentId: current.row.id, projectId: project.id, coupleId: project.couple_id, scope: 'document', version: nextDocVersion, document: restored, fingerprint, kind: 'restore', note: `Restored from v${versionRow.version}`, createdBy: userId, stats: documentStats(restored) });
  await syncCreativeMediaReferences(env, project.id, project.couple_id, userId, restored);
  await run(env, 'UPDATE creative_projects SET title=?, version=?, page_count=?, last_edited_by=?, updated_at=? WHERE id=?', restored.title, projectVersion, restored.pages.length, userId, now, project.id);
  await publish(env, project.couple_id, 'creative.document.updated', userId, { projectId: project.id, version: projectVersion });
  const saved = (await first<CreativeProjectRow>(env, 'SELECT * FROM creative_projects WHERE id=?', project.id))!;
  return creativeProjectDetailDto(env, saved, userId);
}

/* ------------------------------------------------------------------------------------------------------------
 * Templates, assets and collections DTOs
 * ---------------------------------------------------------------------------------------------------------- */

export function creativeAssetDto(row: Record<string, unknown>, favorited: boolean, collectionKeys: string[] = []): CreativeAssetDto {
  const data = parseJson<Record<string, unknown>>(row.data, {});
  const kind = String(row.kind); const key = String(row.key); const name = String(row.name); const collection = String(row.collection);
  const tags = [...new Set([
    ...(Array.isArray((data as { tags?: unknown }).tags) ? ((data as { tags?: unknown[] }).tags ?? []).map(String) : []),
    kind, collection, ...key.split('-').slice(0, 3), ...name.toLowerCase().split(/\s+/).slice(0, 3),
  ])].filter((t) => t.length > 0).slice(0, 16);
  return {
    id: String(row.id), kind, key, name, collection, description: String(row.description ?? ''), data, tags,
    premium: Boolean(row.premium), status: String(row.status), position: Number(row.position ?? 0), version: Number(row.version ?? 1),
    provenance: String(row.provenance ?? ''), license: String(row.license ?? ''), favorited, collectionKeys,
  };
}

export function creativeAssetCollectionDto(row: Record<string, unknown>, assetCount: number): CreativeAssetCollectionDto {
  return {
    id: String(row.id), key: String(row.key), name: String(row.name), description: String(row.description ?? ''), coverAssetId: (row.cover_asset_id as string | null) ?? null,
    seasonal: Boolean(row.seasonal), status: String(row.status ?? 'published'), position: Number(row.position ?? 0), assetCount,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Print projects
 * ---------------------------------------------------------------------------------------------------------- */

export function printSpecFromInput(input: Record<string, unknown>, existing?: PrintSpec | null): PrintSpec {
  const merged = { ...(existing ?? {}), ...input };
  return normalizePrintSpec(merged);
}

export function printProjectDto(row: PrintProjectRow, userId: string): PrintProjectDto {
  const spec = normalizePrintSpec(parseJson<Record<string, unknown>>(row.spec, {
    pageSizeKey: row.page_size_key, widthMm: row.width_mm, heightMm: row.height_mm, orientation: row.orientation, marginMm: row.margin_mm,
    bleedMm: row.bleed_mm, safeAreaMm: row.safe_area_mm, dpi: row.dpi, paperType: row.paper_type,
  }));
  const geometry = printGeometry(spec);
  return {
    id: row.id, title: row.title, creativeProjectId: row.creative_project_id, pageSizeKey: row.page_size_key, widthMm: row.width_mm, heightMm: row.height_mm,
    orientation: row.orientation, marginMm: row.margin_mm, bleedMm: row.bleed_mm, safeAreaMm: row.safe_area_mm, dpi: row.dpi, paperType: row.paper_type,
    pageCount: row.page_count, spec, geometry, validation: parseJson(row.validation, null), status: row.status, visibility: row.visibility, version: row.version,
    lastExportId: row.last_export_id, createdAt: row.created_at, updatedAt: row.updated_at, deletedAt: row.deleted_at,
    mine: row.owner_id === userId, canEdit: row.owner_id === userId || (row.visibility === 'shared' && row.status !== 'archived'),
    canDelete: row.owner_id === userId,
  };
}

export async function printProjectRowForUser(env: Env, id: string, coupleId: string, userId: string): Promise<PrintProjectRow> {
  const row = await first<PrintProjectRow>(env, 'SELECT * FROM print_projects WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
  if (!row) throw notFound();
  if (row.owner_id !== userId && !(row.visibility === 'shared' && row.status !== 'archived')) throw notFound();
  return row;
}

/* ------------------------------------------------------------------------------------------------------------
 * Digital gifts and scheduled delivery
 * ---------------------------------------------------------------------------------------------------------- */

export function giftItemList(row: DigitalGiftRow): GiftItemDto[] {
  return parseJson<GiftItemDto[]>(row.items, []).map((item) => ({
    id: item.id, kind: item.kind, mediaId: item.mediaId ?? null, voiceMediaId: item.voiceMediaId ?? null, memoryId: item.memoryId ?? null,
    title: item.title ?? null, note: item.note ?? null,
  }));
}

export function scheduledGiftDto(row: ScheduledGiftRow): ScheduledGiftDeliveryDto {
  return {
    id: row.id, giftId: row.gift_id, deliverAt: row.deliver_at, timezone: row.timezone, status: row.status, attempts: row.attempts,
    lastError: row.last_error, createdAt: row.created_at, updatedAt: row.updated_at, deliveredAt: row.delivered_at,
  };
}

export async function digitalGiftDto(env: Env, row: DigitalGiftRow, userId: string, partnerId: string | null): Promise<DigitalGiftDto> {
  const isSender = row.sender_id === userId;
  const isRecipient = row.recipient_id === userId || (!row.recipient_id && partnerId !== null && row.sender_id !== userId);
  const scheduled = await first<ScheduledGiftRow>(env, 'SELECT * FROM scheduled_gift_deliveries WHERE gift_id=? ORDER BY created_at DESC LIMIT 1', row.id);
  const visibility = giftVisibilityForRecipient({ status: row.status, deliverAt: row.deliver_at, title: row.title, message: row.message, itemCount: parseJson<unknown[]>(row.items, []).length }, isSender, Date.now());
  // Recipient only sees contents after server-side delivery. Sender always sees own gift content; unrelated accounts cannot read it at all.
  const canSeeContent = isSender ? row.status !== 'cancelled' || true : (isRecipient && visibility.canViewContents);
  const items = canSeeContent ? giftItemList(row) : null;
  return {
    id: row.id, archetypeKey: row.archetype_key, templateKey: row.template_key, templateVersion: row.template_version, status: row.status,
    senderId: row.sender_id, recipientId: row.recipient_id, deliverAt: row.deliver_at, timezone: row.timezone, createdAt: row.created_at, updatedAt: row.updated_at,
    mine: isSender, isSender, canEdit: isSender && (row.status === 'draft' || row.status === 'scheduled'), sealed: Boolean(scheduled && scheduled.status === 'queued') && !visibility.canViewContents,
    title: canSeeContent ? row.title : null, message: canSeeContent ? row.message : null, items, itemCount: canSeeContent ? items?.length ?? 0 : null,
    sentAt: row.sent_at, openedAt: row.opened_at, cancelledAt: row.cancelled_at, scheduledDelivery: scheduled ? scheduledGiftDto(scheduled) : null,
  };
}

/** Validates and normalises item references for a gift. Media must be attachable by the sender. */
export async function validateGiftItems(env: Env, coupleId: string, senderId: string, rawItems: Array<Record<string, unknown>>): Promise<GiftItemDto[]> {
  const out: GiftItemDto[] = [];
  for (const raw of rawItems) {
    const mediaId = typeof raw.mediaId === 'string' ? raw.mediaId : null;
    const voiceMediaId = typeof raw.voiceMediaId === 'string' ? raw.voiceMediaId : null;
    const memoryId = typeof raw.memoryId === 'string' ? raw.memoryId : null;
    if (mediaId) {
      const asset = await assertAttachableMedia(env, mediaId, coupleId, senderId);
      if (asset.kind !== 'image' && asset.kind !== 'video') throw new ApiError(400, 'invalid_media', 'Gift photos must be images or videos');
    }
    if (voiceMediaId) {
      const asset = await assertAttachableMedia(env, voiceMediaId, coupleId, senderId);
      if (asset.kind !== 'audio') throw new ApiError(400, 'invalid_media', 'Gift voice notes must be audio recordings');
    }
    if (memoryId) {
      const memory = await memoryRowForUser(env, memoryId, coupleId, senderId);
      if (!memory) throw new ApiError(400, 'invalid_memory', 'A selected memory is not available to you');
    }
    const kind = String(raw.kind ?? 'memory') as GiftItemDto['kind'];
    if (!['photo', 'letter', 'voice', 'memory', 'dua_letter', 'postcard'].includes(kind)) throw new ApiError(400, 'validation_failed', 'Unsupported gift item kind');
    if ((kind === 'photo' || kind === 'postcard') && !mediaId) throw new ApiError(400, 'validation_failed', 'A photo item needs a photograph');
    if (kind === 'voice' && !voiceMediaId && !mediaId) throw new ApiError(400, 'validation_failed', 'A voice item needs an audio recording');
    if ((kind === 'letter' || kind === 'dua_letter') && !String(raw.note ?? raw.title ?? '').trim() && !voiceMediaId) throw new ApiError(400, 'validation_failed', 'Write a short note or record a voice message');
    out.push({
      id: typeof raw.id === 'string' && raw.id.length <= 64 ? raw.id : uid(), kind, mediaId, voiceMediaId, memoryId,
      title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 160) || null : null,
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, 2000) || null : null,
    });
  }
  return out;
}

export async function syncGiftMediaReferences(env: Env, giftId: string, coupleId: string, senderId: string, items: GiftItemDto[]): Promise<void> {
  const mediaIds = new Set<string>();
  for (const item of items) {
    if (item.mediaId) mediaIds.add(item.mediaId);
    if (item.voiceMediaId) mediaIds.add(item.voiceMediaId);
  }
  const existing = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='gift' AND ref_id=?", giftId);
  for (const old of existing) if (!mediaIds.has(old.media_id)) {
    await run(env, "DELETE FROM media_references WHERE media_id=? AND ref_type='gift' AND ref_id=?", old.media_id, giftId);
    await recomputeMediaAccess(env, old.media_id);
  }
  for (const mediaId of mediaIds) await addMediaReference(env, { mediaId, coupleId, refType: 'gift', refId: giftId, ownerId: senderId });
}

/** Delivers due scheduled gifts (idempotent, metadata only). Called hourly and lazily on gift reads. */
export async function deliverDueGifts(env: Env, now = Date.now(), coupleId?: string): Promise<{ delivered: number; cancelled: number }> {
  const due = await all<ScheduledGiftRow & { gift_status: string; couple_status: string }>(env,
    `SELECT s.*, g.status AS gift_status, c.status AS couple_status FROM scheduled_gift_deliveries s
     JOIN digital_gifts g ON g.id=s.gift_id JOIN couples c ON c.id=s.couple_id
     WHERE s.status IN ('queued','processing') AND s.deliver_at<=? ${coupleId ? 'AND s.couple_id=?' : ''} ORDER BY s.deliver_at LIMIT 100`,
    ...(coupleId ? [now, coupleId] : [now]));
  let delivered = 0; let cancelled = 0;
  for (const item of due) {
    if (item.couple_status !== 'active' || item.gift_status === 'cancelled' || item.gift_status === 'draft') {
      await env.DB.batch([
        stmt(env, "UPDATE scheduled_gift_deliveries SET status='cancelled', last_error=?, updated_at=? WHERE id=?", item.couple_status !== 'active' ? 'couple_inactive' : 'gift_not_scheduled', now, item.id),
        stmt(env, "UPDATE digital_gifts SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=? AND status='scheduled'", now, now, item.gift_id),
      ]);
      cancelled++;
      continue;
    }
    await run(env, "UPDATE scheduled_gift_deliveries SET status='delivered', attempts=attempts+1, delivered_at=?, updated_at=? WHERE id=?", now, now, item.id);
    await run(env, "UPDATE digital_gifts SET status='sent', sent_at=COALESCE(sent_at,?), updated_at=? WHERE id=? AND status='scheduled'", now, now, item.gift_id);
    const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='gift' AND ref_id=?", item.gift_id);
    for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
    await publish(env, item.couple_id, 'creative.gift.updated', null, { giftId: item.gift_id, status: 'sent' });
    delivered++;
  }
  return { delivered, cancelled };
}

/* ------------------------------------------------------------------------------------------------------------
 * Exports: jobs, finalize, server-side printable PDF assembly, JSON manifests, filters and storage
 * ---------------------------------------------------------------------------------------------------------- */

export function creativeExportJobDto(row: CreativeExportJobRow): CreativeExportJobDto {
  const payload = parseJson<Record<string, unknown> | null>(row.result_payload, null);
  return {
    id: row.id, projectId: row.project_id, requestedBy: row.requested_by, kind: row.kind, format: row.format, resolution: row.resolution,
    options: parseJson(row.options, {}), status: row.status, progress: row.progress, stage: row.stage, resultMediaId: row.result_media_id,
    resultPayload: payload, error: row.error, createdAt: row.created_at, updatedAt: row.updated_at, startedAt: row.started_at, completedAt: row.completed_at,
  };
}

export function creativeExportDto(row: CreativeExportRow): CreativeExportDto {
  return {
    id: row.id, jobId: row.job_id, filmJobId: row.film_job_id, projectId: row.project_id, title: row.title, format: row.format, mime: row.mime, bytes: row.bytes,
    pageCount: row.page_count, width: row.width, height: row.height, checksum: row.checksum, mediaId: row.media_id,
    sourceFingerprint: row.source_fingerprint, retentionUntil: row.retention_until, createdAt: row.created_at,
  };
}

/** Stores a generated export (PDF/JSON/MP4 from server) in R2 and returns the media asset id. Visibility is explicit. */
export async function storeCreativeExport(env: Env, input: { coupleId: string; userId: string; jobId: string; bytes: Uint8Array; mime: string; extension: string; filename: string; visibility: 'private' | 'couple'; kind: string }): Promise<{ mediaId: string; checksum: string }> {
  if (!(await accountExportBytes(env, input.coupleId, input.userId, input.bytes.byteLength, `Creative ${input.kind} export`))) {
    throw new ApiError(402, 'storage_full', 'Not enough storage for this export');
  }
  const now = Date.now();
  const mediaId = uid();
  const key = `couples/${input.coupleId}/creative-exports/${mediaId}.${input.extension}`;
  const checksum = await sha256Hex(input.bytes);
  await env.MEDIA.put(key, input.bytes, { httpMetadata: { contentType: input.mime } });
  await env.DB.batch([
    stmt(env, `INSERT INTO media_assets (id,couple_id,owner_id,r2_key,mime,bytes,created_at,kind,status,visibility,original_name,checksum,metadata_removed)
      VALUES (?,?,?,?,?,?,?,'export','available',?,?,?,1)`, mediaId, input.coupleId, input.userId, key, input.mime, input.bytes.byteLength, now, input.visibility, input.filename, checksum),
    stmt(env, "INSERT INTO media_variants (id,media_id,kind,r2_key,mime,bytes,created_at) VALUES (?,?,'original',?,?,?,?)", uid(), mediaId, key, input.mime, input.bytes.byteLength, now),
  ]);
  return { mediaId, checksum };
}

export function exportVisibilityForShared(shared: boolean): 'private' | 'couple' {
  return shared ? 'couple' : 'private';
}

/** Server-side printable PDF assembly from uploaded JPEG page media (owned/authorized). */
export async function assembleCreativePdfFromMedia(env: Env, input: { coupleId: string; userId: string; pageMediaIds: string[]; spec: PrintSpec; title: string }): Promise<{ bytes: Uint8Array; widthPx: number; heightPx: number; pageCount: number }> {
  if (!input.pageMediaIds.length) throw new ApiError(400, 'validation_failed', 'Upload rendered page images before finalizing the print PDF');
  if (input.pageMediaIds.length > 100) throw new ApiError(400, 'validation_failed', 'A print PDF can hold at most 100 pages');
  const geo = printGeometry(input.spec);
  const pages: Array<{ jpeg: Uint8Array; widthPt: number; heightPt: number; trimBoxPt?: { x: number; y: number; width: number; height: number } }> = [];
  for (const mediaId of input.pageMediaIds) {
    const asset = await getMediaRow(env, mediaId);
    if (!asset || asset.couple_id !== input.coupleId || asset.status !== 'available' || asset.owner_id !== input.userId) throw new ApiError(400, 'invalid_media', 'A rendered page is not available to you');
    if (asset.mime !== 'image/jpeg') throw new ApiError(400, 'unsupported_print_page', 'Printable page images must be JPEG');
    const object = await env.MEDIA.get(asset.r2_key);
    if (!object) throw new ApiError(404, 'not_found', 'A rendered page file is missing');
    const bytes = new Uint8Array(await object.arrayBuffer());
    try { jpegInfo(bytes); } catch { throw new ApiError(400, 'invalid_print_page', 'A rendered page is not a readable JPEG'); }
    const mmToPt = 72 / 25.4;
    pages.push({
      jpeg: bytes, widthPt: geo.mediaBoxMm.width * mmToPt, heightPt: geo.mediaBoxMm.height * mmToPt,
      trimBoxPt: input.spec.bleedMm > 0 ? { x: geo.trimBoxMm.x, y: geo.trimBoxMm.y, width: geo.trimBoxMm.width, height: geo.trimBoxMm.height } : undefined,
    });
  }
  const bytes = buildImagePdf(pages, { title: input.title, author: 'NOOR Together Print Studio' });
  return { bytes, widthPx: geo.pixelWidth, heightPx: geo.pixelHeight, pageCount: pages.length };
}

/** Builds a compact JSON export manifest for a creative project document. */
export function buildCreativeManifest(project: CreativeProjectRow, document: CreativeDocument): Record<string, unknown> {
  return {
    kind: 'creative_document_manifest', projectId: project.id, title: project.title, documentKind: project.kind, template: { key: project.template_key, version: project.template_version },
    canvas: document.canvas, pageCount: document.pages.length, fingerprint: documentFingerprint(document), version: project.version,
    exportSettings: document.exportSettings, document,
  };
}

/** Determines a project's shared visibility safely (for export visibility and media access). */
export function projectIsShared(project: Pick<CreativeProjectRow, 'visibility' | 'deleted_at' | 'status'>): boolean {
  return project.visibility === 'shared' && !project.deleted_at && project.status !== 'deleted' && project.status !== 'archived';
}

/** Public helper for parsing stored export plan/options safely. */
export function exportOptions(row: Pick<CreativeExportJobRow, 'options'>): Record<string, unknown> {
  return parseJson(row.options, {});
}

/** Removes a project's private media references and recomputes access (used on hard delete). */
export async function removeCreativeProjectReferences(env: Env, projectId: string): Promise<void> {
  const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='creative' AND ref_id=?", projectId);
  for (const ref of refs) {
    await run(env, "DELETE FROM media_references WHERE media_id=? AND ref_type='creative' AND ref_id=?", ref.media_id, projectId);
    await recomputeMediaAccess(env, ref.media_id);
  }
}

export async function removeGiftMediaReferences(env: Env, giftId: string): Promise<void> {
  const refs = await all<{ media_id: string }>(env, "SELECT media_id FROM media_references WHERE ref_type='gift' AND ref_id=?", giftId);
  for (const ref of refs) await recomputeMediaAccess(env, ref.media_id);
}
