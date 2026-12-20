import { describe, expect, it } from 'vitest';
import {
  composeFilm, createBlankCreativeDocument, createBlankLayer, createPhotoElement, createTextElement, createAudioTrack, normalizeCreativeDocument, normalizeFilmTimeline,
} from '@noor-together/creative';
import { call, newUser, pair, testEnv } from './helpers';
import { deliverDueGifts } from '../src/lib/creative';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4, 5, 6, 7, 8]);
const PNG2 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9, 9, 9, 9, 8, 7, 6, 5]);
// Minimal JPEG with SOF0 dimensions 3 x 2 (valid for export PDF assembly).
const JPEG_PAGE = new Uint8Array([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
const JPEG_PAGE_2 = new Uint8Array([0xff, 0xd8, 0xff, 0xfe, 0x00, 0x02, 0xff, 0xc0, 0x00, 0x0b, 0x08, 0x00, 0x02, 0x00, 0x03, 0x01, 0x01, 0x11, 0x00, 0xff, 0xd9]);
const M4A = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20, 0, 0, 0, 0]);
const MP4 = new Uint8Array([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0, 0, 0]);
const todayUtc = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function upload(token: string, bytes: Uint8Array, mime = 'image/png', extra: Record<string, unknown> = {}) {
  const session = await call('POST', '/memories/media/upload-sessions', { token, body: { mime, bytes: bytes.byteLength, ...extra } });
  if (session.status !== 201) return { session, media: null as null | { id: string; bytes: number; kind: string; mime: string } };
  const put = await call('PUT', `/memories/media/upload-sessions/${session.body.id}/content`, { token, body: bytes, headers: { 'content-type': mime } });
  if (put.status !== 200) return { session, put, media: null };
  const fin = await call('POST', `/memories/media/upload-sessions/${session.body.id}/finalize`, { token, body: { width: 1200, height: 1600, ...extra } });
  return { session, put, fin, media: (fin.body?.media ?? null) as { id: string; bytes: number; kind: string; mime: string } | null };
}

async function makeAdmin(userId: string, role: string) {
  await testEnv.DB.prepare('INSERT OR IGNORE INTO admin_roles (key) VALUES (?)').bind(role).run();
  await testEnv.DB.prepare('INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?,?,1)').bind(userId, role).run();
}

function sampleDoc(mediaId: string | null = null, title = 'Our Book') {
  const doc = createBlankCreativeDocument({ kind: 'scrapbook', title, presetKey: 'scrapbook' });
  doc.id = 'cd_doc';
  const photo = createPhotoElement(mediaId, { transform: { x: 0.08, y: 0.08, width: 0.84, height: 0.6, rotation: 0 }, maskKey: 'arch', frameKey: 'frame-arch' });
  const text = createTextElement('Our story', { transform: { x: 0.1, y: 0.74, width: 0.8, height: 0.14, rotation: 0 }, style: { fontSize: 24 } });
  doc.pages[0]!.layers = [createBlankLayer(photo, 'Photograph'), createBlankLayer(text, 'Story text')];
  return normalizeCreativeDocument(doc).document;
}

describe('Phase 7.1 Creative Studio templates, assets and projects', () => {
  it('discovers 635 published templates, assets/collections and supports favourites', async () => {
    const { a } = await pair();
    const list = await call('GET', '/creative/templates?limit=10', { token: a.token });
    expect(list.status).toBe(200);
    expect(list.body.total).toBe(635);
    expect(list.body.items.length).toBe(10);
    expect(list.body.categories.scrapbook_page).toBe(150);
    expect(list.body.categories.collage).toBe(100);
    expect(list.body.categories.film).toBe(25);
    expect(list.body.items.every((t: { publication: { status: string }; licensing: { provenance: string } }) => t.publication.status === 'published' && t.licensing.provenance.length > 0)).toBe(true);
    const search = await call('GET', '/creative/templates?category=love_card&limit=60', { token: a.token });
    expect(search.body.total).toBe(50);
    const key = search.body.items[0].key as string;
    expect((await call('POST', `/creative/templates/${key}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', `/creative/templates/${key}`, { token: a.token })).body.favorited).toBe(true);
    const favs = await call('GET', '/creative/templates?favorite=1', { token: a.token });
    expect(favs.body.items.some((t: { key: string }) => t.key === key)).toBe(true);
    expect((await call('DELETE', `/creative/templates/${key}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/creative/templates/not-a-template', { token: a.token })).status).toBe(404);

    const inst = await call('POST', `/creative/templates/${key}/instantiate`, { token: a.token, body: { title: 'A card', mediaIds: [], text: { message: 'Thinking of you' } } });
    expect(inst.status).toBe(200);
    expect(inst.body.document.pages.length).toBeGreaterThan(0);
    expect(inst.body.template.key).toBe(key);
    const filmTpl = await call('GET', '/creative/templates?category=film&limit=5', { token: a.token });
    const filmInst = await call('POST', `/creative/templates/${filmTpl.body.items[0].key}/instantiate`, { token: a.token, body: { title: 'Film' } });
    expect(filmInst.body.filmTemplateKey).toBeTruthy();

    const cols = await call('GET', '/creative/assets/collections', { token: a.token });
    expect(cols.body.items.length).toBe(10);
    const assets = await call('GET', '/creative/assets?limit=60', { token: a.token });
    expect(assets.status).toBe(200);
    expect(assets.body.total).toBeGreaterThanOrEqual(380);
    const botanical = await call('GET', '/creative/assets?kind=botanical', { token: a.token });
    expect(botanical.body.total).toBeGreaterThanOrEqual(12);
    const assetId = botanical.body.items[0].id as string;
    expect((await call('POST', `/creative/assets/${encodeURIComponent(assetId)}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/creative/assets?favorite=1', { token: a.token })).body.items.some((x: { id: string }) => x.id === assetId)).toBe(true);
    expect((await call('DELETE', `/creative/assets/${encodeURIComponent(assetId)}/favorite`, { token: a.token })).status).toBe(204);
  });

  it('creates from templates, saves documents/pages collaboratively, keeps private drafts private and versions/restores safely', async () => {
    const { a, b, coupleId } = await pair();
    const outsider = await newUser('Outsider');
    await call('POST', '/couples', { token: outsider.token, body: { weddingDate: '2021-01-01' } });
    const up = await upload(a.token, PNG, 'image/png', { originalName: 'nikah.png' });
    expect(up.fin?.status).toBe(201);
    const mediaId = up.media!.id;
    // Private media is inaccessible to spouse before sharing.
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);

    // Folder CRUD + private visibility.
    const folder = await call('POST', '/creative/folders', { token: a.token, body: { name: 'Wedding', color: '#C4A16D' } });
    expect(folder.status).toBe(201);
    const folderId = folder.body.id as string;
    expect((await call('PATCH', `/creative/folders/${folderId}`, { token: b.token, body: { name: 'Stolen' } })).status).toBe(404);
    expect((await call('GET', '/creative/folders', { token: b.token })).body.items.length).toBe(0);

    // Create from template with idempotency key and selected photo.
    const idem = `test-${crypto.randomUUID().slice(0, 12)}`;
    const createTemplate = await call('POST', '/creative/projects', { token: a.token, headers: { 'idempotency-key': idem }, body: { title: 'Nikah Book', kind: 'scrapbook', templateKey: 'tpl-wedding-elegance-01', visibility: 'private', folderId, mediaIds: [mediaId] } });
    expect(createTemplate.status).toBe(201);
    const projectId = createTemplate.body.id as string;
    expect(createTemplate.body.templateKey).toBe('tpl-wedding-elegance-01');
    expect(createTemplate.body.templateVersion).toBe(1);
    expect(createTemplate.body.document.metadata.template.key).toBe('tpl-wedding-elegance-01');
    const replay = await call('POST', '/creative/projects', { token: a.token, headers: { 'idempotency-key': idem }, body: { title: 'Nikah Book', kind: 'scrapbook', templateKey: 'tpl-wedding-elegance-01', visibility: 'private', folderId, mediaIds: [mediaId] } });
    expect(replay.status).toBe(201);
    expect(replay.body.id).toBe(projectId);
    expect(createTemplate.body.folderId).toBe(folderId);

    // Save full document with photo/text as private project.
    const doc = sampleDoc(mediaId, 'Nikah Book');
    const saved = await call('PUT', `/creative/projects/${projectId}/document`, { token: a.token, body: { document: doc, baseVersion: 1, snapshotKind: 'manual', note: 'First layout' } });
    expect(saved.status).toBe(200);
    expect(saved.body.version).toBe(2);
    expect(saved.body.documentVersion).toBe(2);
    expect(saved.body.issues).toEqual([]);
    expect(saved.body.document.pages[0].layers.length).toBe(2);
    // Stale optimistic save rejected.
    expect((await call('PUT', `/creative/projects/${projectId}/document`, { token: a.token, body: { document: doc, baseVersion: 1 } })).status).toBe(409);
    // Spouse and outsider cannot read a private project or its media.
    expect((await call('GET', `/creative/projects/${projectId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: outsider.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: outsider.token })).status).toBe(404);

    // List, filters and favourite.
    const listed = await call('GET', `/creative/projects?folderId=${folderId}&favorite=0`, { token: a.token });
    expect(listed.body.items.some((p: { id: string }) => p.id === projectId)).toBe(true);
    expect((await call('GET', '/creative/projects', { token: b.token })).body.items.length).toBe(0);
    expect((await call('POST', `/creative/projects/${projectId}/favorite`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/creative/projects?favorite=1', { token: a.token })).body.items[0].isFavorite).toBe(true);

    // Share: spouse gains access to project and referenced media; non-owner cannot change visibility.
    expect((await call('PATCH', `/creative/projects/${projectId}`, { token: b.token, body: { visibility: 'shared' } })).status).toBe(404);
    const shared = await call('PATCH', `/creative/projects/${projectId}`, { token: a.token, body: { visibility: 'shared' } });
    expect(shared.body.visibility).toBe('shared');
    expect(shared.body.version).toBe(3);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: b.token })).status).toBe(200);
    expect((await call('PUT', `/creative/projects/${projectId}/document`, { token: outsider.token, body: { document: doc, baseVersion: 3 } })).status).toBe(404);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: outsider.token })).status).toBe(404);

    // Spouse (shared editor) saves a new document version.
    const bDoc = sampleDoc(mediaId, 'Our Nikah Book');
    if (bDoc.pages[0]!.layers[1]!.element?.type === 'text') bDoc.pages[0]!.layers[1]!.element.text = 'Edited by spouse';
    const bSaved = await call('PUT', `/creative/projects/${projectId}/document`, { token: b.token, body: { document: bDoc, baseVersion: 3, snapshotKind: 'manual' } });
    expect(bSaved.status).toBe(200);
    expect(bSaved.body.version).toBe(4);
    expect(bSaved.body.documentVersion).toBe(3);

    // Page-level edit reservation and page version history.
    const page = bSaved.body.pages[0];
    const session = await call('POST', `/creative/projects/${projectId}/pages/${page.id}/edit-session`, { token: a.token, body: { baseVersion: page.version } });
    expect(session.status).toBe(201);
    const pagePatch = { ...page.page, name: 'Page 1' };
    pagePatch.layers[1] = { ...pagePatch.layers[1], element: { ...pagePatch.layers[1].element, text: 'A keepsake page' } };
    // Spouse blocked while reservation active.
    const locked = await call('PATCH', `/creative/projects/${projectId}/pages/${page.id}`, { token: b.token, body: { page: pagePatch, baseVersion: page.version } });
    expect(locked.status).toBe(409);
    expect(locked.body.error.code).toBe('page_locked');
    const pageSaved = await call('PATCH', `/creative/projects/${projectId}/pages/${page.id}`, { token: a.token, body: { page: pagePatch, baseVersion: page.version, editSessionId: session.body.id } });
    expect(pageSaved.status).toBe(200);
    expect(pageSaved.body.version).toBe(page.version + 1);
    expect(pageSaved.body.issues).toEqual([]);
    // Stale page version conflict (with and without session).
    expect((await call('PATCH', `/creative/projects/${projectId}/pages/${page.id}`, { token: a.token, body: { page: pagePatch, baseVersion: page.version } })).status).toBe(409);
    expect((await call('DELETE', `/creative/projects/${projectId}/pages/${page.id}/edit-session`, { token: a.token })).status).toBe(204);

    const pageVersions = await call('GET', `/creative/projects/${projectId}/pages/${page.id}/versions`, { token: a.token });
    expect(pageVersions.status).toBe(200);
    expect(pageVersions.body.items.length).toBeGreaterThanOrEqual(1);
    const versionId = pageVersions.body.items[0].id as string;
    // Detail included page-scoped versions once we list via project versions scope=page.
    const scopedVersions = await call('GET', `/creative/projects/${projectId}/versions?scope=page&pageId=${page.id}`, { token: a.token });
    expect(scopedVersions.body.items.length).toBeGreaterThanOrEqual(1);
    const versionDetail = await call('GET', `/creative/projects/${projectId}/versions/${versionId}`, { token: a.token });
    expect(versionDetail.status).toBe(200);
    expect(versionDetail.body.scope).toBe('page');
    expect(versionDetail.body.document.layers).toBeTruthy();
    // Spouse can read shared version history, outsider cannot.
    expect((await call('GET', `/creative/projects/${projectId}/versions/${versionId}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/creative/projects/${projectId}/versions/${versionId}`, { token: outsider.token })).status).toBe(404);
    // Restore page version creates a new version (never rewrites).
    const restoredPage = await call('POST', `/creative/projects/${projectId}/versions/${versionId}/restore`, { token: a.token, body: { baseVersion: pageSaved.body.projectVersion } });
    expect(restoredPage.status).toBe(200);
    expect(restoredPage.body.version).toBe(pageSaved.body.version + 1);

    // Document-level manual version restore.
    const allVersions = await call('GET', `/creative/projects/${projectId}/versions?scope=document`, { token: a.token });
    expect(allVersions.body.items.length).toBeGreaterThanOrEqual(3);
    const targetDocVersion = allVersions.body.items[allVersions.body.items.length - 1];
    expect(targetDocVersion.kind).toBe('manual');
    const restoredDoc = await call('POST', `/creative/projects/${projectId}/versions/${targetDocVersion.id}/restore`, { token: a.token, body: {} });
    expect(restoredDoc.status).toBe(200);
    expect(restoredDoc.body.document).toBeTruthy();
    expect(restoredDoc.body.version).toBeGreaterThan(pageSaved.body.projectVersion);
    // Duplicate an old version into a new private project.
    const dup = await call('POST', `/creative/projects/${projectId}/versions/${targetDocVersion.id}/duplicate`, { token: a.token });
    expect(dup.status).toBe(201);
    expect(dup.body.id).not.toBe(projectId);
    expect(dup.body.visibility).toBe('private');
    expect(dup.body.title).toContain('copy');

    // Collaboration comments on the current page (a document restore can legitimately restore older page ids).
    const currentPageId = restoredDoc.body.pages[0].id as string;
    const comment = await call('POST', `/creative/projects/${projectId}/comments`, { token: b.token, body: { pageId: currentPageId, body: 'Beautiful layout — maybe move the caption up?' } });
    expect(comment.status).toBe(201);
    expect(comment.body.pageId).toBe(currentPageId);
    expect((await call('GET', `/creative/projects/${projectId}/comments`, { token: a.token })).body.items.length).toBe(1);
    expect((await call('POST', `/creative/projects/${projectId}/comments/${comment.body.id}/resolve`, { token: a.token })).status).toBe(204);
    expect((await call('DELETE', `/creative/projects/${projectId}/comments/${comment.body.id}`, { token: b.token })).status).toBe(204);

    // Page add, reorder, delete.
    const added = await call('POST', `/creative/projects/${projectId}/pages`, { token: a.token, body: { name: 'Page 2' } });
    expect(added.status).toBe(201);
    const afterAdd = await call('GET', `/creative/projects/${projectId}`, { token: a.token });
    expect(afterAdd.body.pages.length).toBe(2);
    const reorder = await call('POST', `/creative/projects/${projectId}/pages/reorder`, { token: a.token, body: { pageIds: [added.body.id, afterAdd.body.pages[0].id] } });
    expect(reorder.status).toBe(200);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: a.token })).body.pages[0].id).toBe(added.body.id);
    expect((await call('DELETE', `/creative/projects/${projectId}/pages/${added.body.id}`, { token: a.token })).status).toBe(200);

    // Archive hides from spouse and revokes media access; restore then delete/restore recovers.
    const currentVersion = (await call('GET', `/creative/projects/${projectId}`, { token: a.token })).body.version;
    expect((await call('PATCH', `/creative/projects/${projectId}`, { token: b.token, body: { status: 'archived' } })).status).toBe(403);
    expect((await call('PATCH', `/creative/projects/${projectId}`, { token: a.token, body: { status: 'archived', baseVersion: currentVersion } })).status).toBe(200);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);
    const unarchived = await call('PATCH', `/creative/projects/${projectId}`, { token: a.token, body: { status: 'active' } });
    expect(unarchived.status).toBe(200);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(200);
    // Only owner can delete; soft delete removes spouse access then owner restores.
    expect((await call('DELETE', `/creative/projects/${projectId}`, { token: b.token, body: { confirm: 'DELETE' } })).status).toBe(403);
    expect((await call('DELETE', `/creative/projects/${projectId}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: a.token })).status).toBe(404);
    const deletedList = await call('GET', '/creative/projects/deleted', { token: a.token });
    expect(deletedList.body.items.some((p: { id: string }) => p.id === projectId)).toBe(true);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);
    const restored = await call('POST', `/creative/projects/${projectId}/restore`, { token: a.token });
    expect(restored.status).toBe(200);
    expect((await call('GET', `/creative/projects/${projectId}`, { token: b.token })).status).toBe(200);
    // Invalid interactive sealed capsule reference rejected without exposing existence.
    const badDoc = sampleDoc(mediaId);
    badDoc.pages[0]!.layers.push(createBlankLayer({ type: 'interactive', transform: { x: 0.4, y: 0.4, width: 0.2, height: 0.2, rotation: 0, flipX: false, flipY: false }, interactiveType: 'sealed_capsule', title: 'Sealed', accessibilityLabel: 'Sealed capsule', artworkKey: 'interactive-sealed-capsule', refs: { capsuleId: 'not-a-capsule', mediaId: null, voiceMediaId: null, memoryId: null, milestoneId: null, letterId: null }, revealText: null, animation: null }, 'Capsule'));
    const badSave = await call('PUT', `/creative/projects/${projectId}/document`, { token: a.token, body: { document: badDoc, baseVersion: restored.body.version } });
    expect(badSave.status).toBe(400);
    expect(badSave.body.error.code).toBe('invalid_interactive_reference');
    expect(JSON.stringify(badSave.body)).not.toContain('secret');
    void coupleId; void PNG2;
  });
});

describe('Phase 7.1 Print Studio and export artifacts', () => {
  it('builds print specs, printable PDFs from uploaded JPEG pages, JSON manifests and device export jobs with security', async () => {
    const { a, b } = await pair();
    const outsider = await newUser('Outsider');
    await call('POST', '/couples', { token: outsider.token, body: { weddingDate: '2021-01-01' } });
    const jpeg = await upload(a.token, JPEG_PAGE, 'image/jpeg', { originalName: 'page-1.jpg' });
    expect(jpeg.fin?.status).toBe(201);
    const png = await upload(a.token, PNG, 'image/png', { originalName: 'cover.png' });
    const pageId = jpeg.media!.id;

    // Print project with bleed and A4 defaults, validation and ownership.
    const created = await call('POST', '/creative/print-projects', { token: a.token, body: { title: 'Our Wedding Book', pageSizeKey: 'a4', pageCount: 1, bleedMm: 3, marginMm: 10, safeAreaMm: 5, dpi: 300 } });
    expect(created.status).toBe(201);
    expect(created.body.widthMm).toBeCloseTo(210, 0);
    expect(created.body.heightMm).toBeCloseTo(297, 0);
    expect(created.body.spec.bleedMm).toBe(3);
    expect(created.body.geometry.pixelWidth).toBeGreaterThan(2400);
    expect(created.body.validation.valid).toBe(true);
    const printId = created.body.id as string;
    expect((await call('GET', `/creative/print-projects/${printId}`, { token: b.token })).status).toBe(404);
    const patched = await call('PATCH', `/creative/print-projects/${printId}`, { token: a.token, body: { pageSizeKey: 'letter', paperType: 'linen', visibility: 'shared', dpi: 300 } });
    expect(patched.status).toBe(200);
    expect(patched.body.widthMm).toBeCloseTo(215.9, 0);
    expect(patched.body.paperType).toBe('linen');
    expect((await call('GET', `/creative/print-projects/${printId}`, { token: b.token })).status).toBe(200);
    expect((await call('PATCH', `/creative/print-projects/${printId}`, { token: b.token, body: { title: 'Hijack' } })).status).toBe(200);
    // Creation with invalid dimensions / dpi is validated before insert.
    expect((await call('POST', '/creative/print-projects', { token: a.token, body: { title: 'Bad', widthMm: 20, heightMm: 20 } })).status).toBe(400);

    // Server-side printable PDF job from authorized JPEG page media completes immediately with a real PDF artifact.
    const job = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'print_project', printProjectId: printId, format: 'pdf', pageMediaIds: [pageId], dpi: 300 } });
    expect(job.status).toBe(201);
    expect(job.body.status).toBe('completed');
    expect(job.body.resultMediaId).toBeTruthy();
    const pdfRes = await call('GET', `/memories/media/${job.body.resultMediaId}`, { token: a.token });
    expect(pdfRes.status).toBe(200);
    expect(String(pdfRes.body).startsWith('%PDF-1.4')).toBe(true);
    expect(String(pdfRes.body)).toContain('%%EOF');
    // PDF artifact visibility: shared print project -> spouse can read; outsider never.
    expect((await call('GET', `/memories/media/${job.body.resultMediaId}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${job.body.resultMediaId}`, { token: outsider.token })).status).toBe(404);
    expect((await call('GET', `/creative/exports/${job.body.id}`, { token: outsider.token })).status).toBe(404);
    const artifacts = await call('GET', '/creative/exports/artifacts', { token: a.token });
    expect(artifacts.body.items.some((x: { jobId: string | null; mediaId: string | null }) => x.jobId === job.body.id && x.mediaId === job.body.resultMediaId)).toBe(true);

    // Non-JPEG pages rejected for PDF assembly; unauthorized page media rejected.
    const badPage = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'print_project', printProjectId: printId, format: 'pdf', pageMediaIds: [png.media!.id] } });
    expect(badPage.status).toBe(400);
    const jpegB = await upload(b.token, JPEG_PAGE_2, 'image/jpeg');
    const stolen = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'print_project', printProjectId: printId, format: 'pdf', pageMediaIds: [jpegB.media!.id] } });
    expect(stolen.status).toBe(400);
    expect(stolen.body.error.code).toBe('invalid_media');

    // Project JSON manifest completes server-side and is downloadable.
    const doc = sampleDoc(png.media!.id, 'Manifest Book');
    const project = await call('POST', '/creative/projects', { token: a.token, body: { title: 'Manifest Book', kind: 'scrapbook', visibility: 'private', document: doc } });
    expect(project.status).toBe(201);
    const manifest = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'manifest', projectId: project.body.id, format: 'json' } });
    expect(manifest.body.status).toBe('completed');
    const manifestFile = await call('GET', `/memories/media/${manifest.body.resultMediaId}`, { token: a.token });
    expect(manifestFile.status).toBe(200);
    const parsed = typeof manifestFile.body === 'string' ? JSON.parse(manifestFile.body) : manifestFile.body;
    expect(parsed.kind).toBe('creative_document_manifest');
    expect(parsed.projectId).toBe(project.body.id);
    // Private project manifest artifact remains private to its owner.
    expect((await call('GET', `/memories/media/${manifest.body.resultMediaId}`, { token: b.token })).status).toBe(404);

    // Device-rendered raster export lifecycle: processing -> complete; cancel/retry; owner-only finalize.
    const pngJob = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'collage', projectId: project.body.id, format: 'png', resolution: '1080p' } });
    expect(pngJob.status).toBe(201);
    expect(pngJob.body.status).toBe('processing');
    expect(pngJob.body.stage).toBe('awaiting_device_render');
    expect(pngJob.body.resultPayload.exportPlan.requiresDeviceRendering).toBe(true);
    expect((await call('POST', `/creative/exports/${pngJob.body.id}/complete`, { token: b.token, body: { mediaId: png.media!.id } })).status).toBe(404);
    const completed = await call('POST', `/creative/exports/${pngJob.body.id}/complete`, { token: a.token, body: { mediaId: png.media!.id, width: 1080, height: 1350 } });
    expect(completed.status).toBe(200);
    expect(completed.body.status).toBe('completed');
    expect(completed.body.resultMediaId).toBe(png.media!.id);
    const cancelJob = await call('POST', '/creative/exports', { token: a.token, body: { kind: 'collage', projectId: project.body.id, format: 'jpeg', resolution: '1080p' } });
    expect(cancelJob.body.status).toBe('processing');
    const cancelled = await call('POST', `/creative/exports/${cancelJob.body.id}/cancel`, { token: a.token });
    expect(cancelled.body.status).toBe('cancelled');
    const retried = await call('POST', `/creative/exports/${cancelJob.body.id}/retry`, { token: a.token });
    expect(retried.body.status).toBe('queued');
    expect((await call('GET', '/creative/exports?limit=10', { token: a.token })).body.items.length).toBeGreaterThanOrEqual(3);

    // Print project soft delete.
    expect((await call('DELETE', `/creative/print-projects/${printId}`, { token: b.token })).status).toBe(403);
    expect((await call('DELETE', `/creative/print-projects/${printId}`, { token: a.token })).status).toBe(204);
    expect((await call('GET', `/creative/print-projects/${printId}`, { token: a.token })).status).toBe(404);
    void PNG2;
  });
});

describe('Phase 7.1 Memory Film Studio, audio, export jobs and Virtual Cinema', () => {
  it('saves normalized timelines with media authorization, edits scenes, runs honest MP4/JSON exports and syncs cinema metadata', async () => {
    const { a, b } = await pair();
    const outsider = await newUser('Outsider');
    await call('POST', '/couples', { token: outsider.token, body: { weddingDate: '2021-01-01' } });
    const photo = await upload(a.token, PNG, 'image/png');
    const video = await upload(a.token, MP4, 'video/mp4');
    const audio = await upload(a.token, M4A, 'audio/mp4');
    expect(photo.media && video.media && audio.media).toBeTruthy();
    const photoId = photo.media!.id; const videoId = video.media!.id; const audioId = audio.media!.id;

    const film = await call('POST', '/creative/films', { token: a.token, body: { title: 'Our Anniversary Film', templateKey: 'film-story', visibility: 'shared', aspectRatio: '16:9' } });
    expect(film.status).toBe(201);
    expect(film.body.version).toBe(1);
    expect(film.body.templateKey).toBe('film-story');
    expect(film.body.timeline.scenes.length).toBe(0);
    const filmId = film.body.id as string;
    expect((await call('GET', `/creative/films/${filmId}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/creative/films/${filmId}`, { token: outsider.token })).status).toBe(404);
    // Unknown template rejected.
    expect((await call('POST', '/creative/films', { token: a.token, body: { title: 'Bad', templateKey: 'no-such-template' } })).status).toBe(400);

    const composed = composeFilm({
      title: 'Our Anniversary Film', coupleNames: 'Aisha & Bilal', templateKey: 'film-story', targetDurationMs: 30_000, aspectRatio: '16:9',
      media: [
        { id: 'p1', kind: 'photo', mediaId: photoId, title: 'Morning light', caption: 'Our first trip', chapter: 'beginnings' },
        { id: 'v1', kind: 'video', mediaId: videoId, durationMs: 4000, chapter: 'life' },
        { id: 'q1', kind: 'quote', title: 'Our vow', body: 'We choose each other, every day.', chapter: 'life' },
      ],
    });
    expect(composed.timeline.durationMs).toBe(30_000);
    const saveTimeline = await call('PUT', `/creative/films/${filmId}/timeline`, { token: a.token, body: { timeline: composed.timeline, baseVersion: 1, note: 'First cut' } });
    expect(saveTimeline.status).toBe(200);
    expect(saveTimeline.body.version).toBe(2);
    expect(saveTimeline.body.timeline.scenes.length).toBe(composed.timeline.scenes.length);
    expect(saveTimeline.body.timeline.tracks.length).toBe(8);
    expect(saveTimeline.body.timeline.durationMs).toBe(30_000);
    // Media referenced by the shared film becomes accessible to the spouse, not to outsiders.
    expect((await call('GET', `/memories/media/${photoId}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/memories/media/${photoId}`, { token: outsider.token })).status).toBe(404);
    // Row tables were normalized (scenes/tracks/items persisted, not in D1 as video bytes).
    const sceneCount = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM film_scenes WHERE film_id=?').bind(filmId).first<{ n: number }>();
    expect(sceneCount!.n).toBe(composed.timeline.scenes.length);
    const timelineDb = await testEnv.DB.prepare('SELECT timeline_json FROM film_projects WHERE id=?').bind(filmId).first<{ timeline_json: string }>();
    expect(timelineDb!.timeline_json).not.toContain('data:video');

    // Stale timeline version conflicts; spouse can edit shared film; scene patch + reorder.
    expect((await call('PUT', `/creative/films/${filmId}/timeline`, { token: a.token, body: { timeline: composed.timeline, baseVersion: 1 } })).status).toBe(409);
    const scene = saveTimeline.body.timeline.scenes[1];
    const scenePatch = await call('PATCH', `/creative/films/${filmId}/scenes/${scene.id}`, { token: b.token, body: { baseVersion: 2, patch: { durationMs: 3000, title: 'Edited scene' } } });
    expect(scenePatch.status).toBe(200);
    expect(scenePatch.body.version).toBe(3);
    expect(scenePatch.body.timeline.scenes[1].durationMs).toBe(3000);
    const current = scenePatch.body;
    const reversed = [...current.timeline.scenes].reverse().map((s: { id: string }) => s.id);
    const reordered = await call('POST', `/creative/films/${filmId}/scenes/reorder`, { token: a.token, body: { baseVersion: current.version, sceneIds: reversed } });
    expect(reordered.status).toBe(200);
    expect(reordered.body.timeline.scenes[0].id).toBe(reversed[0]);

    // Reject music under Quran recitation; reject unauthorized media; reject unsupported export sizes.
    const quranMusicTimeline = normalizeFilmTimeline({
      title: 'Quran film', templateKey: 'film-first-ramadan', aspectRatio: '16:9', resolution: '1080p', fps: 30, scenes: [],
      audioTracks: [
        createAudioTrack({ kind: 'quran_recitation', mediaId: audioId, durationMs: 1000, isMusic: false }),
        createAudioTrack({ kind: 'licensed', mediaId: audioId, durationMs: 1000, license: 'LIC', isMusic: true }),
      ],
    }).timeline;
    const badAudio = await call('PUT', `/creative/films/${filmId}/timeline`, { token: a.token, body: { timeline: quranMusicTimeline, baseVersion: reordered.body.version } });
    expect(badAudio.status).toBe(400);
    const outsiderUpload = await upload(outsider.token, PNG, 'image/png');
    const badMediaTimeline = composeFilm({ title: 'Bad', templateKey: 'film-story', targetDurationMs: 12_000, media: [{ id: 'x', kind: 'photo', mediaId: outsiderUpload.media!.id }] }).timeline;
    const badMedia = await call('PUT', `/creative/films/${filmId}/timeline`, { token: a.token, body: { timeline: badMediaTimeline, baseVersion: reordered.body.version } });
    expect(badMedia.status).toBe(400);
    expect(badMedia.body.error.code).toBe('invalid_media');

    // Privacy change: owner can make film private; spouse loses film and referenced media.
    expect((await call('PATCH', `/creative/films/${filmId}`, { token: b.token, body: { visibility: 'private' } })).status).toBe(403);
    expect((await call('PATCH', `/creative/films/${filmId}`, { token: a.token, body: { visibility: 'private', baseVersion: reordered.body.version } })).status).toBe(200);
    expect((await call('GET', `/creative/films/${filmId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/memories/media/${photoId}`, { token: b.token })).status).toBe(404);
    const reShared = await call('PATCH', `/creative/films/${filmId}`, { token: a.token, body: { visibility: 'shared' } });
    expect(reShared.status).toBe(200);
    expect((await call('GET', `/memories/media/${photoId}`, { token: b.token })).status).toBe(200);

    // JSON manifest export completes server-side with downloadable manifest artifact.
    const jsonExport = await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'json', resolution: '1080p', deviceTier: 'high', nativeModuleAvailable: true, platform: 'ios' } });
    expect(jsonExport.status).toBe(201);
    expect(jsonExport.body.status).toBe('completed');
    expect(jsonExport.body.resultMediaId).toBeTruthy();
    const manifestRes = await call('GET', `/memories/media/${jsonExport.body.resultMediaId}`, { token: a.token });
    expect(manifestRes.status).toBe(200);
    const manifest = typeof manifestRes.body === 'string' ? JSON.parse(manifestRes.body) : manifestRes.body;
    expect(manifest.kind).toBe('film_export_manifest');
    expect(manifest.timeline.scenes.length).toBe(reordered.body.timeline.scenes.length);
    expect(manifest.notice).toContain('not a playable video');

    // MP4 export planning: unsupported 4k / low-tier 1080p / missing native module fail clearly.
    expect((await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'mp4', resolution: '4k', deviceTier: 'high', nativeModuleAvailable: true } })).status).toBe(400);
    expect((await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'mp4', resolution: '1080p', deviceTier: 'low', nativeModuleAvailable: true } })).status).toBe(400);
    expect((await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'mp4', resolution: '1080p', deviceTier: 'high', nativeModuleAvailable: false } })).status).toBe(400);
    const mp4Job = await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'mp4', resolution: '1080p', deviceTier: 'high', nativeModuleAvailable: true, platform: 'ios', fps: 30 } });
    expect(mp4Job.status).toBe(201);
    expect(mp4Job.body.status).toBe('queued');
    expect(mp4Job.body.plan.supported).toBe(true);
    expect(mp4Job.body.plan.requiredNativeModule).toBe('NoorStudio');
    expect(mp4Job.body.plan.config.videoCodec).toBe('h264');
    expect(mp4Job.body.plan.config.audioCodec).toBe('aac');
    const jobId = mp4Job.body.id as string;
    // Device progress state machine; spouse cannot mutate another requester's job.
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: b.token, body: { action: 'start' } })).status).toBe(404);
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: a.token, body: { action: 'start' } })).body.status).toBe('preparing');
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: a.token, body: { action: 'phase', phase: 'rendering' } })).body.status).toBe('rendering');
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: a.token, body: { action: 'progress', progress: 55.5 } })).body.progress).toBe(55.5);
    // Completing requires an uploaded MP4 owned by requester.
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: a.token, body: { action: 'complete', mediaId: photoId } })).status).toBe(400);
    const rendered = await call('PATCH', `/creative/films/${filmId}/exports/${jobId}`, { token: a.token, body: { action: 'complete', mediaId: videoId } });
    expect(rendered.status).toBe(200);
    expect(rendered.body.status).toBe('completed');
    expect(rendered.body.resultMediaId).toBe(videoId);
    expect(rendered.body.resultBytes).toBe(MP4.byteLength);
    const exportsList = await call('GET', '/creative/exports/artifacts', { token: a.token });
    expect(exportsList.body.items.some((x: { format: string; filmJobId: string | null }) => x.format === 'mp4' && x.filmJobId === jobId)).toBe(true);
    // Fail/retry/cancel lifecycle.
    const failJob = await call('POST', `/creative/films/${filmId}/exports`, { token: a.token, body: { format: 'mp4', resolution: '720p', deviceTier: 'mid', nativeModuleAvailable: true } });
    const failed = await call('PATCH', `/creative/films/${filmId}/exports/${failJob.body.id}`, { token: a.token, body: { action: 'fail', error: 'thermal_limit' } });
    expect(failed.body.status).toBe('failed');
    expect(failed.body.error).toBe('thermal_limit');
    const retried = await call('PATCH', `/creative/films/${filmId}/exports/${failJob.body.id}`, { token: a.token, body: { action: 'retry' } });
    expect(retried.body.status).toBe('queued');
    expect((await call('PATCH', `/creative/films/${filmId}/exports/${failJob.body.id}`, { token: a.token, body: { action: 'cancel' } })).body.status).toBe('cancelled');

    // Audio assets validation + explicit metadata.
    expect((await call('POST', '/creative/film-audio-assets', { token: a.token, body: { kind: 'narration', label: 'Narration', mediaId: audioId } })).status).toBe(400);
    const narration = await call('POST', '/creative/film-audio-assets', { token: a.token, body: { kind: 'narration', label: 'Narration', mediaId: audioId, consentNote: 'My own recorded voice' } });
    expect(narration.status).toBe(201);
    expect(narration.body.consentNote).toBe('My own recorded voice');
    expect((await call('POST', '/creative/film-audio-assets', { token: a.token, body: { kind: 'licensed', label: 'Music', mediaId: audioId } })).status).toBe(400);
    const quran = await call('POST', '/creative/film-audio-assets', { token: a.token, body: { kind: 'quran_recitation', label: 'Recitation', mediaId: audioId } });
    expect(quran.status).toBe(201);
    expect((await call('GET', '/creative/film-audio-assets', { token: a.token })).body.items.length).toBe(2);

    // Virtual Cinema session: metadata-only sync, drift correction fields, reactions, optional saved memory, reconnect/end.
    const memory = await call('POST', '/memories', { token: a.token, body: { title: 'Cinema night', happenedOn: todayUtc(), visibility: 'shared' } });
    const session = await call('POST', `/creative/films/${filmId}/cinema-sessions`, { token: a.token });
    expect(session.status).toBe(201);
    expect(session.body.status).toBe('waiting');
    expect(JSON.stringify(session.body)).not.toContain('http');
    const sid = session.body.id as string;
    expect((await call('GET', `/creative/cinema-sessions/${sid}`, { token: b.token })).status).toBe(200);
    expect((await call('GET', `/creative/cinema-sessions/${sid}`, { token: outsider.token })).status).toBe(404);
    expect((await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: b.token, body: { action: 'ready' } })).body.status).toBe('ready');
    const playing = await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: a.token, body: { action: 'play', positionMs: 0 } });
    expect(playing.body.status).toBe('playing');
    expect(playing.body.playing).toBe(true);
    const heartbeat = await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: a.token, body: { action: 'heartbeat', positionMs: 1200, playing: true } });
    expect(heartbeat.body.positionMs).toBe(1200);
    const paused = await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: b.token, body: { action: 'pause', positionMs: 1500 } });
    expect(paused.body.status).toBe('paused');
    const seek = await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: b.token, body: { action: 'seek', positionMs: 5000 } });
    expect(seek.body.positionMs).toBe(5000);
    const reaction = await call('POST', `/creative/cinema-sessions/${sid}/react`, { token: b.token, body: { kind: 'heart', atMs: 5100 } });
    expect(reaction.body.reactions.length).toBe(1);
    const savedMemory = await call('POST', `/creative/cinema-sessions/${sid}/save-memory`, { token: b.token, body: { memoryId: memory.body.id } });
    expect(savedMemory.body.savedExperienceMemoryId).toBe(memory.body.id);
    const disconnect = await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: a.token, body: { action: 'disconnect' } });
    expect(disconnect.body.status).toBe('reconnecting');
    expect((await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: a.token, body: { action: 'reconnect' } })).body.status).toBe('ready');
    expect((await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: a.token, body: { action: 'end' } })).body.status).toBe('ended');
    expect((await call('POST', `/creative/cinema-sessions/${sid}/playback`, { token: b.token, body: { action: 'play', positionMs: 0 } })).status).toBe(409);
  });
});

describe('Phase 7.1 Digital Gifts, privacy and scheduled delivery', () => {
  it('seals scheduled gifts, delivers due metadata, enforces item authorization and never leaks sealed content', async () => {
    const { a, b, coupleId } = await pair();
    const outsider = await newUser('Outsider');
    const outsiderCouple = await call('POST', '/couples', { token: outsider.token, body: { weddingDate: '2021-01-01' } });
    void outsiderCouple;
    const photo = await upload(a.token, PNG, 'image/png');
    const mediaId = photo.media!.id;
    const now = Date.now();
    const gift = await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'box_of_memories', title: 'Secret gift title', message: 'Secret gift message', items: [{ kind: 'photo', mediaId, title: 'Our photo' }], deliverAt: now + 86_400_000 } });
    expect(gift.status).toBe(201);
    expect(gift.body.status).toBe('draft');
    expect(gift.body.items.length).toBe(1);
    const giftId = gift.body.id as string;
    // Draft gift is invisible to spouse and sealed media remains private.
    expect((await call('GET', `/creative/gifts/${giftId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', '/creative/gifts', { token: b.token })).body.items.length).toBe(0);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);
    expect((await call('GET', `/creative/gifts/${giftId}`, { token: outsider.token })).status).toBe(404);
    // Only sender can edit.
    const updated = await call('PATCH', `/creative/gifts/${giftId}`, { token: a.token, body: { title: 'A box of our memories', baseVersion: gift.body.updatedAt } });
    expect(updated.status).toBe(200);
    expect(updated.body.title).toBe('A box of our memories');
    // Schedule for future delivery.
    const scheduled = await call('POST', `/creative/gifts/${giftId}/send`, { token: a.token, body: { deliverAt: now + 86_400_000, timezone: 'UTC' } });
    expect(scheduled.status).toBe(200);
    expect(scheduled.body.status).toBe('scheduled');
    expect(scheduled.body.scheduledDelivery.status).toBe('queued');
    // Recipient sees only a sealed notice: no title, message, items or media access.
    const recipientList = await call('GET', '/creative/gifts', { token: b.token });
    expect(recipientList.body.items.length).toBe(1);
    const sealed = recipientList.body.items[0];
    expect(sealed.sealed).toBe(true);
    expect(sealed.title).toBeNull();
    expect(sealed.message).toBeNull();
    expect(sealed.items).toBeNull();
    expect(JSON.stringify(recipientList.body)).not.toContain('A box of our memories');
    expect(JSON.stringify(recipientList.body)).not.toContain('Our photo');
    const recipientView = await call('GET', `/creative/gifts/${giftId}`, { token: b.token });
    expect(recipientView.body.title).toBeNull();
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(404);
    expect((await call('POST', `/creative/gifts/${giftId}/open`, { token: b.token })).status).toBe(409);
    expect((await call('POST', `/creative/gifts/${giftId}/open`, { token: a.token })).status).toBe(404);

    // Deliver due job explicitly (cron handler also calls this).
    const delivery = await deliverDueGifts(testEnv, now + 86_400_001, coupleId);
    expect(delivery.delivered).toBe(1);
    const delivered = await call('GET', `/creative/gifts/${giftId}`, { token: b.token });
    expect(delivered.body.status).toBe('sent');
    expect(delivered.body.title).toBe('A box of our memories');
    expect(delivered.body.items.length).toBe(1);
    expect(delivered.body.sealed).toBe(false);
    expect((await call('GET', `/memories/media/${mediaId}`, { token: b.token })).status).toBe(200);
    const opened = await call('POST', `/creative/gifts/${giftId}/open`, { token: b.token });
    expect(opened.status).toBe(200);
    expect(opened.body.status).toBe('opened');
    expect((await call('GET', `/creative/gifts/${giftId}`, { token: outsider.token })).status).toBe(404);

    // Cancel a scheduled gift before delivery: cancels queue, revokes gift media and blocks later delivery.
    const photo2 = await upload(a.token, PNG2, 'image/png');
    const gift2 = await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'box_of_memories', title: 'Cancelled gift', items: [{ kind: 'photo', mediaId: photo2.media!.id }] } });
    expect(gift2.status).toBe(201);
    const scheduled2 = await call('POST', `/creative/gifts/${gift2.body.id}/send`, { token: a.token, body: { deliverAt: Date.now() + 60_000 } });
    expect(scheduled2.body.status).toBe('scheduled');
    expect((await call('POST', `/creative/gifts/${gift2.body.id}/cancel`, { token: b.token })).status).toBe(404);
    const cancelled = await call('POST', `/creative/gifts/${gift2.body.id}/cancel`, { token: a.token });
    expect(cancelled.body.status).toBe('cancelled');
    expect(cancelled.body.scheduledDelivery.status).toBe('cancelled');
    expect((await call('GET', `/memories/media/${photo2.media!.id}`, { token: b.token })).status).toBe(404);
    expect((await deliverDueGifts(testEnv, Date.now() + 120_000, coupleId)).delivered).toBe(0);
    expect((await call('GET', `/creative/gifts/${gift2.body.id}`, { token: b.token })).status).toBe(404);

    // Validation: wrong archetype item, unauthorized media, recipient must be spouse, non-spouse media rejected.
    expect((await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'personalized_photo_frame', title: 'Too many', items: Array.from({ length: 4 }, () => ({ kind: 'photo', mediaId })) } })).status).toBe(400);
    const outsiderPhoto = await upload(outsider.token, PNG, 'image/png');
    expect((await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'box_of_memories', title: 'Stolen', items: [{ kind: 'photo', mediaId: outsiderPhoto.media!.id }] } })).status).toBe(400);
    expect((await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'box_of_memories', title: 'Wrong recipient', recipientId: outsider.id, items: [{ kind: 'photo', mediaId }] } })).status).toBe(400);
    // Delete a draft; sent gifts cannot be deleted.
    const draft3 = await call('POST', '/creative/gifts', { token: a.token, body: { archetypeKey: 'love_letters_collection', title: 'Draft3', items: [{ kind: 'letter', note: 'A private letter' }] } });
    expect(draft3.status).toBe(201);
    expect((await call('DELETE', `/creative/gifts/${draft3.body.id}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(204);
    expect((await call('DELETE', `/creative/gifts/${giftId}`, { token: a.token, body: { confirm: 'DELETE' } })).status).toBe(409);
    // Unpaired user sees no gifts and cannot create a spouse gift until paired.
    const solo = await newUser('Solo');
    await call('POST', '/couples', { token: solo.token, body: { weddingDate: '2022-02-02' } });
    expect((await call('GET', '/creative/gifts', { token: solo.token })).body.items).toEqual([]);
    expect((await call('POST', '/creative/gifts', { token: solo.token, body: { archetypeKey: 'box_of_memories', title: 'No spouse yet', items: [{ kind: 'letter', note: 'hello' }] } })).status).toBe(403);
  });
});

describe('Phase 7.1 Admin Creative Studio, least privilege and audit', () => {
  it('manages templates with version snapshots/rollback, previews synthetically, curates assets and never leaks private content', async () => {
    const editor = await newUser('Editor');
    await makeAdmin(editor.id, 'content_editor');
    const analyst = await newUser('Analyst');
    await makeAdmin(analyst.id, 'analyst');
    const { a } = await pair();
    const secretProject = await call('POST', '/creative/projects', { token: a.token, body: { title: 'PRIVATE-PROJECT-TITLE', kind: 'scrapbook' } });
    expect(secretProject.status).toBe(201);
    const overview = await call('GET', '/admin/creative/overview', { token: editor.token });
    expect(overview.status).toBe(200);
    expect(overview.body.templateTotal).toBe(635);
    expect(overview.body.templates.scrapbook_page.total).toBe(150);
    expect(overview.body.collections).toBe(10);
    expect(overview.body.assetCount).toBeGreaterThanOrEqual(380);
    expect(JSON.stringify(overview.body)).not.toContain('PRIVATE-PROJECT-TITLE');
    expect((await call('GET', '/admin/creative/overview', { token: analyst.token })).status).toBe(403);
    expect((await call('GET', '/admin/creative/templates', { token: a.token })).status).toBe(403);
    expect((await call('POST', '/admin/creative/templates', { token: analyst.token, body: {} })).status).toBe(403);

    const templateList = await call('GET', '/admin/creative/templates?category=film&limit=5', { token: editor.token });
    expect(templateList.status).toBe(200);
    expect(templateList.body.total).toBe(25);
    // No admin template route exposes private couple project titles.
    for (const path of ['/admin/creative/templates', '/admin/creative/collections', '/admin/creative/assets']) {
      const res = await call('GET', path, { token: editor.token });
      expect(res.status).toBe(200);
      expect(JSON.stringify(res.body)).not.toContain('PRIVATE-PROJECT-TITLE');
    }

    const payload = {
      key: 'studio-admin-test', category: 'scrapbook_page', collection: 'studio_tests', title: 'Studio Admin Page', description: 'Original test template',
      tags: ['studio', 'test'], supportedDimensions: [{ label: 'Portrait', width: 360, height: 480, aspect: '4:5' }], supportedMediaTypes: ['photo', 'text'],
      editablePlaceholders: ['title', 'caption'], requiredAssets: [], optionalAssets: ['sticker-botanical-rose'],
      typography: { presets: ['wedding-title'], fonts: ['cormorant'] }, colorPalette: ['#FAF3EA', '#C4A16D', '#392330'],
      layoutConstraints: { minPhotos: 0, maxPhotos: 4, minPages: 1, maxPages: 10, allowText: true, allowInteractive: false },
      animation: { presets: ['soft-fade'], defaultKey: 'soft-fade', reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: 'rose', backgroundKey: 'paper-ivory', palette: ['#FAF3EA'], sampleText: 'Studio' },
      licensing: { provenance: 'Original NOOR Together procedural design', license: 'NOOR Together original work', commercialUse: true, entitlement: 'free' },
      publicationStatus: 'draft', entitlement: 'free', engine: { kind: 'magic', style: 'editorial', count: 2, aspect: '4:5', seed: 1 },
      document: normalizeCreativeDocument({ schemaVersion: 2, pages: [{ id: 'p1', layers: [{ id: 'l1', kind: 'element', element: { type: 'text', text: 'Admin layout', x: 0.1, y: 0.1, width: 0.8, height: 0.2, style: { fontSize: 24 } } }] }] }).document,
    };
    // Missing provenance fails schema validation.
    expect((await call('POST', '/admin/creative/templates', { token: editor.token, body: { ...payload, licensing: { ...payload.licensing, provenance: '' } } })).status).toBe(400);
    const saved = await call('POST', '/admin/creative/templates', { token: editor.token, body: payload });
    expect(saved.status).toBe(201);
    expect(saved.body.version).toBe(1);
    expect(saved.body.publication.status).toBe('draft');
    expect(saved.body.engine.document.pages.length).toBe(1);
    const draftPreview = await call('GET', '/admin/creative/templates/studio-admin-test/preview', { token: editor.token });
    expect(draftPreview.status).toBe(200);
    expect(draftPreview.body.synthetic).toBe(true);
    expect(draftPreview.body.document.pages.length).toBeGreaterThan(0);
    // Publish via status endpoint increments version, records snapshot and becomes discoverable.
    const published = await call('POST', '/admin/creative/templates/studio-admin-test/status', { token: editor.token, body: { status: 'published', note: 'Approved original' } });
    expect(published.status).toBe(200);
    expect(published.body.publication.status).toBe('published');
    expect(published.body.version).toBe(2);
    expect((await call('GET', '/creative/templates/studio-admin-test', { token: a.token })).status).toBe(200);
    // Update creates v3; rollback to v2 returns to draft as a new version, preserving history.
    const updated = await call('POST', '/admin/creative/templates', { token: editor.token, body: { ...payload, title: 'Studio Admin Page v2', publicationStatus: 'draft' } });
    expect(updated.body.version).toBe(3);
    const detail = await call('GET', '/admin/creative/templates/studio-admin-test', { token: editor.token });
    expect(detail.body.versions.length).toBeGreaterThanOrEqual(2);
    const rollback = await call('POST', '/admin/creative/templates/studio-admin-test/rollback', { token: editor.token, body: { version: 2 } });
    expect(rollback.status).toBe(200);
    expect(rollback.body.version).toBe(4);
    expect(rollback.body.publication.status).toBe('draft');
    expect(rollback.body.title).toBe('Studio Admin Page');
    const auditRow = await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM audit_logs WHERE action LIKE 'creative.template.%'").first<{ n: number }>();
    expect(auditRow!.n).toBeGreaterThanOrEqual(3);

    // Asset metadata curation with provenance.
    const asset = await call('PUT', '/admin/creative/assets', { token: editor.token, body: { kind: 'botanical', key: 'botanical-admin-test', name: 'Admin Test Leaf', collection: 'botanical', description: 'Original test asset', data: { motif: 'leaf', palette: ['#8E9E86'] }, provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work', status: 'draft', premium: false } });
    expect(asset.status).toBe(201);
    expect(asset.body.provenance).toContain('Original NOOR');
    // Collection curation with asset membership.
    const collection = await call('PUT', '/admin/creative/collections', { token: editor.token, body: { key: 'admin_test_collection', name: 'Admin Test Collection', description: 'Curated test', seasonal: false, status: 'published', assetIds: [asset.body.id] } });
    expect(collection.status).toBe(201);
    expect(collection.body.assetCount).toBe(1);
    // Admin cannot read private project data through any creative admin endpoint.
    expect((await call('GET', '/creative/projects', { token: editor.token })).status).toBe(403);
    expect(secretProject.body.title).toBe('PRIVATE-PROJECT-TITLE');
    void todayUtc; void createPhotoElement; void createTextElement; void createBlankLayer;
  });
});
