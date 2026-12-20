'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { useAdmin } from './shell';

type Item = Record<string, unknown>;
const text = (v: unknown) => (v === null || v === undefined ? '—' : String(v));

function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    setError('');
    api.request<T>('GET', path).then(setData, (e: Error) => setError(e.message));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, load };
}

function Notice({ message, error, onRetry }: { message?: string | null; error?: string; onRetry?: () => void }) {
  if (error) return <p role="alert" className="rounded-xl bg-rose p-3 text-sm">{error} {onRetry ? <button onClick={onRetry} className="underline">Retry</button> : null}</p>;
  if (!message) return null;
  return <p role="status" className="rounded-xl bg-surface p-3 text-sm">{message}</p>;
}

const CREATIVE_CATEGORIES = ['scrapbook_page', 'scrapbook_cover', 'collage', 'wedding', 'anniversary', 'love_card', 'ramadan', 'eid', 'travel', 'invitation', 'film', 'annual_recap', 'gift'];
const CREATIVE_STATUSES = ['draft', 'published', 'archived'];
const ASSET_STATUSES = ['draft', 'published', 'archived'];

interface TemplateItem extends Item {
  key: string; title: string; category: string; collection: string; publication_status: string; version: number; entitlement: string;
  licensing?: { provenance?: string; license?: string }; engine?: { kind?: string };
}

export function CreativeOverview() {
  const { data, error, load } = useLoad<Record<string, unknown>>('/admin/creative/overview');
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const templates = (data.templates as Record<string, { total: number; published: number; draft: number; archived: number }>) ?? {};
  const counts = (data.projects as Record<string, number>) ?? {};
  const filmCounts = (data.filmProjects as Record<string, number>) ?? {};
  const exportCounts = (data.exports as Record<string, number>) ?? {};
  const jobCounts = (data.filmRenderJobs as Record<string, number>) ?? {};
  const sum = (obj: Record<string, number>) => Object.values(obj).reduce((a, b) => a + Number(b), 0);
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Templates total', data.templateTotal], ['Original assets', data.assetCount], ['Asset collections', data.collections],
          ['Creative projects (all couples)', sum(counts)], ['Film projects (all couples)', sum(filmCounts)], ['Export jobs', sum(exportCounts)],
          ['Film render jobs', sum(jobCounts)], ['Published templates', Object.values(templates).reduce((a, t) => a + t.published, 0)],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted">{String(label)}</p><p className="text-2xl font-semibold">{text(value)}</p></div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Templates by category</h2>
          {Object.entries(templates).map(([category, t]) => (
            <p key={category} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{category}</span><span>{t.published} published · {t.draft} draft · {t.archived} archived</span></p>
          ))}
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Aggregate workflow counts</h2>
          <p className="text-sm">Projects: {JSON.stringify(counts)}</p>
          <p className="text-sm">Film projects: {JSON.stringify(filmCounts)}</p>
          <p className="text-sm">Creative exports: {JSON.stringify(exportCounts)}</p>
          <p className="text-sm">Film render jobs: {JSON.stringify(jobCounts)}</p>
          <p className="mt-2 text-xs text-muted">No private project titles, documents, photographs, gifts, films or exports are readable in this console.</p>
        </div>
      </div>
      <p className="rounded-xl bg-surface p-4 text-sm text-muted">{text(data.privacy)}</p>
    </div>
  );
}

export function CreativeStudio() {
  const admin = useAdmin();
  const canManage = admin.permissions.includes('catalog.manage');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState('');
  const [cursor, setCursor] = useState(0);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [preview, setPreview] = useState<Record<string, unknown> | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const templateQuery = `limit=25${q ? `&q=${encodeURIComponent(q)}` : ''}${category ? `&category=${category}` : ''}${status ? `&status=${status}` : ''}${cursor ? `&cursor=${cursor}` : ''}`;
  const templates = useLoad<{ items: TemplateItem[]; nextCursor: string | null; total: number }>(`/admin/creative/templates?${templateQuery}`);
  const assets = useLoad<{ items: Item[]; nextCursor: string | null; total: number }>('/admin/creative/assets?limit=60');
  const collections = useLoad<{ items: Item[] }>('/admin/creative/collections');

  const [templateKey, setTemplateKey] = useState('');
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateCategory, setTemplateCategory] = useState('love_card');
  const [templateCollection, setTemplateCollection] = useState('cards_general');
  const [templateDescription, setTemplateDescription] = useState('');
  const [templateEntitlement, setTemplateEntitlement] = useState<'free' | 'plus_future'>('free');
  const [templateKind, setTemplateKind] = useState('design');
  const [templateStatus, setTemplateStatus] = useState('draft');

  const [assetKey, setAssetKey] = useState('');
  const [assetKind, setAssetKind] = useState('sticker');
  const [assetName, setAssetName] = useState('');
  const [assetCollection, setAssetCollection] = useState('creative_general');
  const [assetDescription, setAssetDescription] = useState('');
  const [assetStatus, setAssetStatus] = useState('draft');
  const [assetPremium, setAssetPremium] = useState(false);

  const [collectionKey, setCollectionKey] = useState('');
  const [collectionName, setCollectionName] = useState('');
  const [collectionDescription, setCollectionDescription] = useState('');
  const [collectionSeasonal, setCollectionSeasonal] = useState(false);
  const [collectionStatus, setCollectionStatus] = useState('draft');
  const [collectionAssets, setCollectionAssets] = useState('');

  const act = async (method: string, path: string, body: unknown, note: string) => {
    if (!canManage) return null;
    setBusy(true); setMessage(null);
    try {
      const res = await api.request<Record<string, unknown>>(method, path, body);
      setMessage(note);
      await Promise.all([templates.load(), assets.load(), collections.load()]);
      return res;
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); return null; }
    finally { setBusy(false); }
  };

  const showDetail = async (key: string) => {
    try {
      setSelectedKey(key);
      setDetail(await api.request<Record<string, unknown>>('GET', `/admin/creative/templates/${encodeURIComponent(key)}`));
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not load detail'); }
  };
  const showPreview = async (key: string) => {
    try {
      setPreview(await api.request<Record<string, unknown>>('GET', `/admin/creative/templates/${encodeURIComponent(key)}/preview`));
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not load preview'); }
  };

  const saveTemplate = async (event: React.FormEvent) => {
    event.preventDefault();
    const title = templateTitle.trim();
    const payload = {
      key: templateKey.trim(), category: templateCategory, collection: templateCollection.trim() || 'general', title, description: templateDescription.trim(),
      tags: ['admin_studio', templateCategory], supportedDimensions: [{ label: 'Portrait 4:5', width: 1080, height: 1350, aspect: '4:5' }],
      supportedMediaTypes: templateKind === 'film' ? ['photo', 'video', 'text'] : ['photo', 'text', 'voice'], editablePlaceholders: ['title', 'message'],
      requiredAssets: [], optionalAssets: [], typography: { presets: ['romantic-letter'], fonts: ['cormorant', 'jakarta'] }, colorPalette: ['#FAF3EA', '#C4A16D', '#392330'],
      layoutConstraints: { minPhotos: 0, maxPhotos: 2, minPages: 1, maxPages: 2, allowText: true, allowInteractive: true },
      animation: { presets: ['soft-fade', 'gentle-photo-reveal'], defaultKey: 'soft-fade', reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: templateCategory === 'ramadan' ? 'lantern' : templateCategory === 'eid' ? 'gift' : templateCategory === 'wedding' ? 'rings' : 'heart', backgroundKey: 'paper-ivory', palette: ['#FAF3EA', '#C4A16D', '#392330'], sampleText: title },
      licensing: { provenance: 'Original NOOR Together procedural design', license: 'NOOR Together original work', commercialUse: true, entitlement: templateEntitlement },
      publicationStatus: templateStatus, entitlement: templateEntitlement,
      engine: templateKind === 'film' ? { kind: 'film', filmKey: 'film-story', aspect: '16:9', seed: 1 } : templateKind === 'gift' ? { kind: 'gift', giftArchetype: 'box_of_memories', design: 'centered_frame', aspect: '4:5', seed: 1 } : { kind: 'design', design: 'centered_frame', aspect: '4:5', seed: 1 },
    };
    const res = await act('POST', '/admin/creative/templates', payload, `Draft template ${templateKey} saved. Publishing requires provenance/licence (recorded).`);
    if (res) setTemplateKey('');
  };

  const toggleStatus = (t: TemplateItem) => act('POST', `/admin/creative/templates/${encodeURIComponent(t.key)}/status`, { status: t.publication_status === 'published' ? 'draft' : 'published', note: 'Changed in Creative Studio admin' }, `Template ${t.key} is now ${t.publication_status === 'published' ? 'draft' : 'published'}.`);
  const rollback = async (key: string, version: number) => {
    if (!confirm(`Restore template ${key} from version ${version} as a new draft version? Current history is kept.`)) return;
    await act('POST', `/admin/creative/templates/${encodeURIComponent(key)}/rollback`, { version }, `Template ${key} rolled back from v${version} to a new draft version.`);
  };

  const saveAsset = async (event: React.FormEvent) => {
    event.preventDefault();
    await act('PUT', '/admin/creative/assets', {
      kind: assetKind.trim(), key: assetKey.trim(), name: assetName.trim(), collection: assetCollection.trim() || 'creative_general',
      description: assetDescription.trim(), data: { tags: [assetKind, assetCollection] }, premium: assetPremium, status: assetStatus,
      provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work',
    }, `Asset metadata ${assetKind}:${assetKey} saved.`);
    setAssetKey('');
  };
  const toggleAsset = (asset: Item) => act('PUT', '/admin/creative/assets', {
    id: asset.id, kind: asset.kind, key: asset.key, name: asset.name, collection: asset.collection, description: asset.description ?? '',
    data: asset.data ?? {}, premium: Boolean(asset.premium), status: asset.status === 'published' ? 'draft' : 'published', provenance: asset.provenance, license: asset.license,
  }, `Asset ${String(asset.name)} is now ${asset.status === 'published' ? 'draft' : 'published'}.`);

  const saveCollection = async (event: React.FormEvent) => {
    event.preventDefault();
    const ids = collectionAssets.split(',').map((x) => x.trim()).filter(Boolean);
    await act('PUT', '/admin/creative/collections', {
      key: collectionKey.trim(), name: collectionName.trim(), description: collectionDescription.trim(), seasonal: collectionSeasonal, status: collectionStatus,
      ...(ids.length ? { assetIds: ids } : null),
    }, `Collection ${collectionKey} saved.`);
    setCollectionKey('');
  };

  return (
    <div className="flex flex-col gap-8">
      <Notice message={message} />
      <p className="rounded-xl bg-surface p-4 text-sm text-muted">Original template definitions, asset metadata and collections only. Private couple projects, photographs, documents, gifts, films and exports are never shown here. Publishing checks provenance and licence; every save and rollback is audited.</p>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Template library</h2>
        <p className="mb-3 text-sm text-muted">635 seeded original templates across 13 categories. Search, inspect versions, preview synthetic placeholders and roll back safely.</p>
        <div className="mb-3 flex flex-wrap items-end gap-2">
          <label className="text-xs">Search title or key<input value={q} onChange={(e) => { setQ(e.target.value); setCursor(0); }} className="ml-2 rounded-lg border border-line p-2 text-sm" placeholder="wedding" /></label>
          <label className="text-xs">Category<select value={category} onChange={(e) => { setCategory(e.target.value); setCursor(0); }} className="ml-2 rounded-lg border border-line p-2 text-sm"><option value="">All</option>{CREATIVE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
          <label className="text-xs">Status<select value={status} onChange={(e) => { setStatus(e.target.value); setCursor(0); }} className="ml-2 rounded-lg border border-line p-2 text-sm"><option value="">All</option>{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
          <span className="text-xs text-muted">{templates.data?.total ?? '—'} templates</span>
        </div>
        {templates.error ? <Notice error={templates.error} onRetry={templates.load} /> : !templates.data ? <p role="status">Loading templates</p> : (
          <div className="overflow-x-auto rounded-xl bg-surface">
            <table className="w-full text-left text-sm">
              <thead><tr>{['Key', 'Title', 'Category', 'Collection', 'Status', 'Version', 'Entitlement', 'Provenance'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {(templates.data?.items ?? []).map((t) => (
                  <tr key={t.key} className="border-b border-line align-top last:border-0">
                    <td className="p-3 font-mono text-xs">{t.key}</td><td className="p-3">{t.title}</td><td className="p-3">{t.category}</td><td className="p-3 text-xs">{t.collection}</td>
                    <td className="p-3">{t.publication_status}</td><td className="p-3">v{t.version}</td><td className="p-3">{t.entitlement}</td>
                    <td className="max-w-48 p-3 text-xs text-muted">{t.licensing?.provenance} · {t.licensing?.license}</td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-1">
                        <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" onClick={() => void showDetail(t.key)}>Detail</button>
                        <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" onClick={() => void showPreview(t.key)}>Preview</button>
                        {canManage ? <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void toggleStatus(t)}>{t.publication_status === 'published' ? 'Unpublish' : 'Publish'}</button> : null}
                        {canManage && t.publication_status === 'published' ? <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void act('POST', `/admin/creative/templates/${encodeURIComponent(t.key)}/status`, { status: 'archived', note: 'Archived in admin console' }, `Template ${t.key} archived.`)}>Archive</button> : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-3 flex gap-3 text-sm">
          {cursor > 0 ? <button className="underline" onClick={() => setCursor(Math.max(0, cursor - 25))}>Previous</button> : null}
          {templates.data?.nextCursor ? <button className="underline" onClick={() => setCursor(Number(templates.data!.nextCursor))}>Next</button> : null}
        </div>
        {detail ? (
          <div className="mt-4 rounded-2xl bg-surface p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Template detail · {text(detail.title)}</h3><button className="rounded-full border border-line px-3 py-1 text-xs" onClick={() => { setDetail(null); setSelectedKey(null); }}>Close</button></div>
            <p className="mt-1 text-xs text-muted">{text(detail.key)} · status {text(detail.publication_status)} · version {text(detail.version)} · engine {JSON.stringify(detail.engine)}</p>
            <p className="mt-1 text-xs text-muted">Dimensions: {JSON.stringify(detail.supportedDimensions)} · media: {JSON.stringify(detail.supportedMediaTypes)}</p>
            <p className="mt-1 text-xs text-muted">Assets: {JSON.stringify(detail.assets)}</p>
            <h4 className="mt-3 text-sm font-semibold">Version history</h4>
            <table className="mt-2 w-full text-left text-xs">
              <thead><tr><th className="border-b border-line p-2">Version</th><th className="border-b border-line p-2">Note</th><th className="border-b border-line p-2">Created</th><th className="border-b border-line p-2"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {((detail.versions as Array<{ version: number; note: string | null; createdAt: number }>) ?? []).map((v) => (
                  <tr key={v.version} className="border-b border-line last:border-0"><td className="p-2">v{v.version}</td><td className="p-2">{v.note ?? '—'}</td><td className="p-2">{new Date(v.createdAt).toLocaleString()}</td>
                    <td className="p-2">{canManage && selectedKey && v.version !== detail.version ? <button className="rounded-full border border-line px-3 py-1 font-semibold" disabled={busy} onClick={() => void rollback(selectedKey, v.version)}>Rollback to v{v.version}</button> : null}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {preview ? (
          <div className="mt-4 rounded-2xl bg-surface p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Synthetic preview</h3><button className="rounded-full border border-line px-3 py-1 text-xs" onClick={() => setPreview(null)}>Close</button></div>
            <p className="mt-1 text-sm">{text(preview.notice)}</p>
            <p className="mt-1 text-xs text-muted">Synthetic: {String(preview.synthetic)} · template {text((preview.template as Item | undefined)?.key)} · film template key {text(preview.filmTemplateKey)} · gift config {JSON.stringify(preview.giftConfig)} · annual config {JSON.stringify(preview.annualConfig)}</p>
            <p className="mt-1 text-xs text-muted">Document: {preview.document ? `${String(((preview.document as Item).title) ?? '')} · ${Array.isArray((preview.document as Item).pages) ? ((preview.document as Item).pages as unknown[]).length : 0} page(s) using synthetic placeholders only.` : 'No visual document for this template type.'}</p>
          </div>
        ) : null}
        {canManage ? (
          <form className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3" onSubmit={(e) => void saveTemplate(e)}>
            <h3 className="font-semibold md:col-span-3">Create or update a draft template</h3>
            <label className="text-xs">Key<input required value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} pattern="[a-z0-9][a-z0-9._-]*" className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="studio-card-01" /></label>
            <label className="text-xs">Title<input required value={templateTitle} onChange={(e) => setTemplateTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Studio Card" /></label>
            <label className="text-xs">Category<select value={templateCategory} onChange={(e) => setTemplateCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{CREATIVE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label className="text-xs">Collection<input value={templateCollection} onChange={(e) => setTemplateCollection(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="text-xs">Engine kind<select value={templateKind} onChange={(e) => setTemplateKind(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm"><option value="design">design</option><option value="gift">gift</option><option value="film">film</option></select></label>
            <label className="text-xs">Status<select value={templateStatus} onChange={(e) => setTemplateStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label className="text-xs">Entitlement<select value={templateEntitlement} onChange={(e) => setTemplateEntitlement(e.target.value as 'free' | 'plus_future')} className="mt-1 w-full rounded-lg border border-line p-2 text-sm"><option value="free">free</option><option value="plus_future">plus_future (labelled, no purchase required)</option></select></label>
            <label className="text-xs md:col-span-3">Description<textarea value={templateDescription} onChange={(e) => setTemplateDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Original procedural template…" /></label>
            <div className="flex gap-2 md:col-span-3"><button disabled={busy} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Save draft template</button></div>
            <p className="text-xs text-muted md:col-span-3">Saves record original provenance and licence. Publishing requires a review of the generated metadata; no private couple content is involved. Film templates only reuse the pure film engine descriptor.</p>
          </form>
        ) : null}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Original decorative assets</h2>
        <p className="mb-3 text-sm text-muted">Metadata for stickers, frames, tapes, textures, stationery and card artwork. All items record provenance and licence; publishing can be toggled.</p>
        {assets.error ? <Notice error={assets.error} onRetry={assets.load} /> : (
          <div className="max-h-96 overflow-auto rounded-xl bg-surface">
            <table className="w-full text-left text-sm">
              <thead><tr>{['Kind', 'Key', 'Name', 'Collection', 'Status', 'Version', 'Licence'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>{(assets.data?.items ?? []).map((a) => (
                <tr key={String(a.id)} className="border-b border-line last:border-0">
                  <td className="p-3">{text(a.kind)}</td><td className="p-3 font-mono text-xs">{text(a.key)}</td><td className="p-3">{text(a.name)}</td><td className="p-3">{text(a.collection)}</td>
                  <td className="p-3">{text(a.status)}</td><td className="p-3">v{text(a.version)}</td><td className="p-3 text-xs text-muted">{text(a.license)}</td>
                  <td className="p-3">{canManage ? <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void toggleAsset(a)}>{a.status === 'published' ? 'Unpublish' : 'Publish'}</button> : null}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
        {canManage ? (
          <form className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-4" onSubmit={(e) => void saveAsset(e)}>
            <h3 className="font-semibold md:col-span-4">Create or update asset metadata</h3>
            <label className="text-xs">Kind<select value={assetKind} onChange={(e) => setAssetKind(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['sticker', 'frame', 'tape', 'texture', 'stationery', 'capsule', 'anniversary_card', 'postcard', 'wedding_cover'].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
            <label className="text-xs">Key<input required value={assetKey} onChange={(e) => setAssetKey(e.target.value)} pattern="[a-z0-9][a-z0-9-_]*" className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="sticker-studio-new" /></label>
            <label className="text-xs">Name<input required value={assetName} onChange={(e) => setAssetName(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Studio New Sticker" /></label>
            <label className="text-xs">Collection<input value={assetCollection} onChange={(e) => setAssetCollection(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="text-xs">Status<select value={assetStatus} onChange={(e) => setAssetStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{ASSET_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={assetPremium} onChange={(e) => setAssetPremium(e.target.checked)} /> Future Plus label (no purchase required)</label>
            <label className="text-xs md:col-span-2">Description<input value={assetDescription} onChange={(e) => setAssetDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <div className="md:col-span-4"><button disabled={busy} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Save asset metadata</button></div>
          </form>
        ) : null}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Asset collections</h2>
        <p className="mb-3 text-sm text-muted">Curation groups for the Creative Studio asset browser.</p>
        {collections.error ? <Notice error={collections.error} onRetry={collections.load} /> : (
          <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm">
            <thead><tr>{['Key', 'Name', 'Status', 'Seasonal', 'Position', 'Assets', 'Description'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}</tr></thead>
            <tbody>{(collections.data?.items ?? []).map((c) => (
              <tr key={String(c.key)} className="border-b border-line last:border-0"><td className="p-3 font-mono text-xs">{text(c.key)}</td><td className="p-3">{text(c.name)}</td><td className="p-3">{text(c.status)}</td><td className="p-3">{c.seasonal ? 'yes' : 'no'}</td><td className="p-3">{text(c.position)}</td><td className="p-3">{text(c.assetCount)}</td><td className="p-3 text-xs text-muted">{text(c.description)}</td></tr>
            ))}</tbody>
          </table></div>
        )}
        {canManage ? (
          <form className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3" onSubmit={(e) => void saveCollection(e)}>
            <h3 className="font-semibold md:col-span-3">Create or update a collection</h3>
            <label className="text-xs">Key<input required value={collectionKey} onChange={(e) => setCollectionKey(e.target.value)} pattern="[a-z0-9][a-z0-9_-]*" className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="studio_collection" /></label>
            <label className="text-xs">Name<input required value={collectionName} onChange={(e) => setCollectionName(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Studio Collection" /></label>
            <label className="text-xs">Status<select value={collectionStatus} onChange={(e) => setCollectionStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{CREATIVE_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
            <label className="text-xs md:col-span-2">Description<input value={collectionDescription} onChange={(e) => setCollectionDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={collectionSeasonal} onChange={(e) => setCollectionSeasonal(e.target.checked)} /> Seasonal collection</label>
            <label className="text-xs md:col-span-3">Asset IDs (comma separated, optional)<input value={collectionAssets} onChange={(e) => setCollectionAssets(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 font-mono text-xs" placeholder="sticker:sticker-botanical-rose, frame:frame-ivory" /></label>
            <div className="md:col-span-3"><button disabled={busy} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Save collection</button></div>
          </form>
        ) : <p className="mt-3 text-sm text-muted">Your role has read-only access. Curation requires catalog management permission.</p>}
      </section>
    </div>
  );
}
