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

export function MemoriesOverview() {
  const { data, error, load } = useLoad<Record<string, unknown>>('/admin/memories/overview');
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const templates = (data.templates as Record<string, number>) ?? {};
  const covers = (data.covers as Record<string, number>) ?? {};
  const storage = (data.storage as Record<string, unknown>) ?? {};
  const assets = (data.assets as { kind: string; status: string; n: number }[]) ?? [];
  const exports = (data.exports as Record<string, number>) ?? {};
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Templates published', templates.published ?? 0], ['Templates draft', templates.draft ?? 0], ['Covers published', covers.published ?? 0], ['Covers draft', covers.draft ?? 0],
          ['Assets', assets.reduce((sum, a) => sum + Number(a.n), 0)], ['Exports completed', exports.completed ?? 0], ['Export jobs queued', exports.queued ?? 0],
          ['Couple storage accounts', storage.accounts ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted">{String(label)}</p><p className="text-2xl font-semibold">{text(value)}</p></div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Asset library by kind & state</h2>
          {assets.map((a) => <p key={`${a.kind}-${a.status}`} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{a.kind} · {a.status}</span><span>{a.n}</span></p>)}
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Aggregate storage</h2>
          <p className="text-sm">Used: {Number(storage.usedBytes ?? 0).toLocaleString()} bytes</p>
          <p className="text-sm">Reserved for uploads: {Number(storage.reservedBytes ?? 0).toLocaleString()} bytes</p>
          <p className="mt-2 text-xs text-muted">No private photographs, captions, scrapbooks, capsules or letters are visible to administrators.</p>
          <p className="mt-2 text-xs text-muted">{text(data.privacy)}</p>
        </div>
      </div>
      <p className="text-xs text-muted">Storage configuration: {JSON.stringify(storage.config ?? {})} · Seasonal collections: {JSON.stringify(data.seasonalCollections ?? [])}</p>
    </div>
  );
}

export function MemoriesStudio() {
  const admin = useAdmin();
  const canManage = admin.permissions.includes('catalog.manage');
  const templates = useLoad<{ items: Item[] }>('/admin/memories/templates');
  const covers = useLoad<{ items: Item[] }>('/admin/memories/covers');
  const assets = useLoad<{ items: Item[] }>('/admin/memories/assets?limit=100');
  const settings = useLoad<{ storageConfig: { freeBytes: number; plusBytes: number; readOnlyGraceDays: number }; exportConfig: Record<string, unknown>; seasonalCollections: string[] }>('/admin/memories/settings');
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [templateKey, setTemplateKey] = useState('');
  const [templateName, setTemplateName] = useState('');
  const [templateCollection, setTemplateCollection] = useState('modern_minimalist');
  const [templateLayout, setTemplateLayout] = useState('{"schemaVersion":1,"backgroundKey":"paper-default","elements":[{"type":"text","x":0.1,"y":0.1,"w":0.8,"h":0.15,"text":"A quiet page"}]}');
  const [freeGb, setFreeGb] = useState('1');
  const [plusGb, setPlusGb] = useState('20');
  const [graceDays, setGraceDays] = useState('30');
  const [seasonal, setSeasonal] = useState('ramadan_together, eid_celebrations');
  const [formats, setFormats] = useState('png, jpeg, pdf, json, mp4');
  const [coverKey, setCoverKey] = useState(''); const [coverName, setCoverName] = useState(''); const [coverStyle, setCoverStyle] = useState('linen');

  useEffect(() => {
    if (!settings.data) return;
    setFreeGb(String(Math.round(settings.data.storageConfig.freeBytes / 1024 ** 3)));
    setPlusGb(String(Math.round(settings.data.storageConfig.plusBytes / 1024 ** 3)));
    setGraceDays(String(settings.data.storageConfig.readOnlyGraceDays));
    setSeasonal(settings.data.seasonalCollections.join(', '));
    const f = settings.data.exportConfig?.formats;
    if (Array.isArray(f)) setFormats(f.map(String).join(', '));
  }, [settings.data]);

  const act = async (path: string, body: unknown, method = 'POST', note = 'Saved.') => {
    if (!canManage) return;
    setBusy(true); setMessage(null);
    try {
      await api.request(method, path, body);
      setMessage(note);
      await Promise.all([templates.load(), covers.load(), assets.load(), settings.load()]);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
    setBusy(false);
  };
  const validateTemplate = async () => {
    setMessage(null);
    try {
      const layout = JSON.parse(templateLayout) as unknown;
      const res = await api.request<{ valid: boolean; elementCount: number; issues: string[] }>('POST', '/admin/memories/validate-template', { layout });
      setMessage(res.valid ? `Layout valid (${res.elementCount} elements).` : `Layout issues: ${res.issues.join('; ') || 'empty layout'}`);
    } catch { setMessage('Layout must be valid JSON.'); }
  };
  const saveTemplate = async () => {
    try { const layout = JSON.parse(templateLayout) as unknown; await act('/admin/memories/templates', { key: templateKey, collection: templateCollection, name: templateName, description: 'Original template created in the content studio', pageSize: 'portrait', layout, palette: ['#FAF3EA', '#4C3B32', '#C4A16D'], decorations: [], provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work', status: 'draft' }, 'POST', `Saved draft template ${templateKey}.`); }
    catch { setMessage('Layout must be valid JSON.'); }
  };
  const rollbackTemplate = async (key: string) => {
    try {
      const detail = await api.request<{ versions: { version: number }[] }>('GET', `/admin/memories/templates/${encodeURIComponent(key)}`);
      const latest = detail.versions?.[0];
      if (!latest) { setMessage('No earlier version snapshot exists yet. Saving an update creates one.'); return; }
      if (!confirm(`Restore template ${key} from version ${latest.version} as a new draft?`)) return;
      await act(`/admin/memories/templates/${encodeURIComponent(key)}/rollback`, { version: latest.version }, 'POST', `Rolled back ${key} from version ${latest.version}.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Rollback failed'); }
  };
  const rollbackCover = async (key: string) => {
    try {
      await act(`/admin/memories/covers/${encodeURIComponent(key)}/rollback`, { version: 1 }, 'POST', `Rolled back cover ${key} to version 1.`);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Rollback failed'); }
  };
  const saveCover = async () => act('/admin/memories/covers', { key: coverKey, name: coverName, style: coverStyle, description: 'Cover created in the content studio', palette: ['#FAF3EA', '#4C3B32', '#C4A16D'], patternKey: coverStyle, textureKey: 'texture-paper', illustrationKey: coverStyle, provenance: 'Original NOOR Together procedural artwork', license: 'NOOR Together original work', status: 'draft' }, 'POST', `Saved cover ${coverKey}.`);

  return (
    <div className="flex flex-col gap-8">
      <Notice message={message} />
      <section>
        <h2 className="mb-1 text-lg font-semibold">Scrapbook page templates</h2>
        <p className="mb-3 text-sm text-muted">Original structured layouts. Publishing requires provenance and licence. Every save creates a version snapshot; rollback returns a template to draft.</p>
        <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm">
          <thead><tr>{['Key', 'Name', 'Collection', 'Status', 'Version', 'Provenance'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{(templates.data?.items ?? []).map((t) => (
            <tr key={String(t.key)} className="border-b border-line last:border-0">
              <td className="p-3">{text(t.key)}</td><td className="p-3">{text(t.name)}</td><td className="p-3">{text(t.collection)}</td><td className="p-3">{text(t.status)}</td><td className="p-3">{text(t.version)}</td><td className="p-3 text-xs text-muted">{text(t.provenance)}</td>
              <td className="p-3">{canManage ? <span className="flex flex-wrap gap-1">
                {t.status !== 'published' ? <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void act(`/admin/memories/templates/${encodeURIComponent(String(t.key))}/status`, { status: 'published', note: 'Published in admin console' }, 'POST', `Published ${String(t.key)}.`)}>Publish</button> : <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void act(`/admin/memories/templates/${encodeURIComponent(String(t.key))}/status`, { status: 'draft', note: 'Returned to draft' }, 'POST', `Returned ${String(t.key)} to draft.`)}>Unpublish</button>}
                <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void rollbackTemplate(String(t.key))}>Rollback</button>
              </span> : null}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {canManage ? <form className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-2" onSubmit={(e) => { e.preventDefault(); void saveTemplate(); }}>
          <h3 className="font-semibold md:col-span-2">Create / update a draft template</h3>
          <label className="text-xs">Key<input required value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="studio-minimal-page" /></label>
          <label className="text-xs">Name<input required value={templateName} onChange={(e) => setTemplateName(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Studio Minimal Page" /></label>
          <label className="text-xs">Collection<select value={templateCollection} onChange={(e) => setTemplateCollection(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['wedding_elegance', 'our_nikah', 'romantic_botanical', 'everyday_moments', 'travel_journal', 'vintage_memories', 'ramadan_together', 'eid_celebrations', 'anniversary_luxury', 'modern_minimalist'].map((c) => <option key={c}>{c}</option>)}</select></label>
          <label className="text-xs md:col-span-2">Layout JSON (validated with the shared scrapbook document schema)<textarea value={templateLayout} onChange={(e) => setTemplateLayout(e.target.value)} rows={4} className="mt-1 w-full rounded-lg border border-line p-2 font-mono text-xs" /></label>
          <div className="flex gap-2 md:col-span-2"><button type="button" className="rounded-full border border-line px-4 py-2 text-sm font-semibold" onClick={() => void validateTemplate()}>Validate layout</button><button className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface" disabled={busy}>Save draft template</button></div>
        </form> : null}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Scrapbook covers</h2>
        <p className="mb-3 text-sm text-muted">30 original cover styles with provenance and licensing records.</p>
        <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm">
          <thead><tr>{['Key', 'Name', 'Style', 'Status', 'Version'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{(covers.data?.items ?? []).map((c) => (
            <tr key={String(c.key)} className="border-b border-line last:border-0">
              <td className="p-3">{text(c.key)}</td><td className="p-3">{text(c.name)}</td><td className="p-3">{text(c.style)}</td><td className="p-3">{text(c.status)}</td><td className="p-3">{text(c.version)}</td>
              <td className="p-3">{canManage ? <span className="flex flex-wrap gap-1">
                <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void act(`/admin/memories/covers/${encodeURIComponent(String(c.key))}/status`, { status: c.status === 'published' ? 'draft' : 'published', note: 'Status changed in admin console' }, 'POST', `Updated cover ${String(c.key)}.`)}>{c.status === 'published' ? 'Unpublish' : 'Publish'}</button>
                <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void rollbackCover(String(c.key))}>Rollback v1</button>
              </span> : null}</td>
            </tr>
          ))}</tbody>
        </table></div>
        {canManage ? <form className="mt-4 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3" onSubmit={(e) => { e.preventDefault(); void saveCover(); }}>
          <h3 className="font-semibold md:col-span-3">Create / update a draft cover</h3>
          <label className="text-xs">Key<input required value={coverKey} onChange={(e) => setCoverKey(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="cover-studio-test" /></label>
          <label className="text-xs">Name<input required value={coverName} onChange={(e) => setCoverName(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" placeholder="Studio Test Cover" /></label>
          <label className="text-xs">Style<select value={coverStyle} onChange={(e) => setCoverStyle(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['linen', 'leather', 'botanical', 'wedding', 'minimal', 'vintage', 'islamic-geometric', 'travel', 'anniversary'].map((s) => <option key={s}>{s}</option>)}</select></label>
          <button className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface md:col-span-3" disabled={busy}>Save draft cover</button>
        </form> : null}
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Decorative asset library</h2>
        <p className="mb-3 text-sm text-muted">Stickers, frames, textures, tapes, stationery, capsule art, cards and postcards. Every asset records provenance and licence; items without a recorded source stay draft.</p>
        <div className="max-h-96 overflow-auto rounded-xl bg-surface"><table className="w-full text-left text-sm">
          <thead><tr>{['Kind', 'Key', 'Name', 'Collection', 'Status', 'Licence'].map((c) => <th key={c} scope="col" className="border-b border-line p-3">{c}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{(assets.data?.items ?? []).map((a) => (
            <tr key={String(a.id)} className="border-b border-line last:border-0">
              <td className="p-3">{text(a.kind)}</td><td className="p-3 text-xs">{text(a.key)}</td><td className="p-3">{text(a.name)}</td><td className="p-3">{text(a.collection)}</td><td className="p-3">{text(a.status)}</td><td className="p-3 text-xs text-muted">{text(a.license)}</td>
              <td className="p-3">{canManage ? <button className="rounded-full border border-line px-3 py-1 text-xs font-semibold" disabled={busy} onClick={() => void act('/admin/memories/assets/status', { kind: a.kind, key: a.key, status: a.status === 'published' ? 'draft' : 'published', note: 'Status changed in admin console' }, 'POST', `Updated asset ${String(a.name)}.`)}>{a.status === 'published' ? 'Unpublish' : 'Publish'}</button> : null}</td>
            </tr>
          ))}</tbody>
        </table></div>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-semibold">Storage entitlements & export configuration</h2>
        <p className="mb-3 text-sm text-muted">Planning defaults only; no live purchases are enabled. Changing these values changes server-side quota enforcement for future uploads; existing memories are never deleted when a limit changes.</p>
        {canManage ? <div className="grid gap-4 rounded-2xl bg-surface p-4 md:grid-cols-2">
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void act('/admin/memories/entitlements', { freeBytes: Number(freeGb) * 1024 ** 3, plusBytes: Number(plusGb) * 1024 ** 3, readOnlyGraceDays: Number(graceDays) }, 'PUT', 'Storage entitlement configuration updated.'); }}>
            <h3 className="font-semibold">Storage entitlements</h3>
            <label className="text-xs">Free couple allowance (GB)<input type="number" min={1} max={500} value={freeGb} onChange={(e) => setFreeGb(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="text-xs">Plus couple allowance (GB)<input type="number" min={1} max={2000} value={plusGb} onChange={(e) => setPlusGb(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="text-xs">Read-only grace period after expiry (days)<input type="number" min={0} max={365} value={graceDays} onChange={(e) => setGraceDays(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <button className="mt-2 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface" disabled={busy}>Save entitlements</button>
          </form>
          <form className="grid gap-2" onSubmit={(e) => { e.preventDefault(); void act('/admin/memories/export-config', { exportConfig: { formats: formats.split(',').map((x) => x.trim()).filter(Boolean), onDeviceFilmRender: true, maxFilmDurationMs: 300000 } }, 'PUT', 'Export configuration updated.'); }}>
            <h3 className="font-semibold">Export configuration</h3>
            <label className="text-xs">Allowed export formats (comma separated)<input value={formats} onChange={(e) => setFormats(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <label className="text-xs">Seasonal collections<input value={seasonal} onChange={(e) => setSeasonal(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
            <div className="flex flex-wrap gap-2">
              <button className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface" disabled={busy}>Save export configuration</button>
              <button type="button" className="rounded-full border border-line px-4 py-2 text-sm font-semibold" disabled={busy} onClick={() => void act('/admin/memories/seasonal', { seasonalCollections: seasonal.split(',').map((x) => x.trim()).filter(Boolean) }, 'PUT', 'Seasonal collections updated.')}>Save seasonal collections</button>
            </div>
          </form>
        </div> : <p className="text-sm text-muted">Your role has read-only access. Content editing requires catalog management permission.</p>}
      </section>
    </div>
  );
}
