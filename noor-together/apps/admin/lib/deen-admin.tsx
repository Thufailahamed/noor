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

export function DeenOverview() {
  const { data, error, load } = useLoad<Record<string, unknown>>('/admin/deen/overview');
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const byType = (data.contentByType as { content_type: string; n: number }[]) ?? [];
  const byStatus = (data.contentByWorkflow as { workflow_status: string; n: number }[]) ?? [];
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Sources', data.sources], ['Translation editions', data.translationEditions], ['Reciters registered', data.reciters],
          ['Open content reports', data.openReports], ['Learning collections', (data.learning as Item | undefined)?.collections],
          ['Lessons', (data.learning as Item | undefined)?.lessons], ['Published lessons', (data.learning as Item | undefined)?.published],
          ['Activities', (data.activities as Item | undefined)?.total], ['Published activities', (data.activities as Item | undefined)?.published],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted">{String(label)}</p><p className="text-2xl font-semibold">{text(value)}</p></div>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Content by type</h2>
          {byType.map((r) => <p key={r.content_type} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{r.content_type}</span><span>{r.n}</span></p>)}
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Workflow statuses</h2>
          {byStatus.map((r) => <p key={r.workflow_status} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{r.workflow_status}</span><span>{r.n}</span></p>)}
        </div>
      </div>
      <p className="text-sm text-muted">{text(data.notice)}</p>
      <p className="text-xs text-muted">{'Every published item links to a registered source and an approval level. Scholarly approval is required before marriage fiqh, Ramadan/Eid religious content, pilgrimage instructions and Zakat education can be published.'}</p>
    </div>
  );
}

export function DeenSourceForm() {
  const admin = useAdmin();
  const [form, setForm] = useState({ id: '', kind: 'reference', title: '', license: '', referenceFormat: 'citation', verificationStatus: 'pending', url: '' });
  const [message, setMessage] = useState<string | null>(null);
  if (!admin.permissions.includes('content.edit')) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.request('POST', '/admin/deen/sources', { ...form, url: form.url || null });
      setMessage(`Saved source ${form.id}. Reloading…`);
      window.location.reload();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not save source'); }
  };
  return (
    <form onSubmit={submit} className="mb-6 grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3">
      <h2 className="font-semibold md:col-span-3">Register or update a source</h2>
      {(['id', 'title', 'license'] as const).map((key) => (
        <label key={key} className="text-xs">{key === 'license' ? 'Licence / rights note' : key}
          <input required value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" />
        </label>
      ))}
      <label className="text-xs">Kind<select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['quran', 'translation', 'hadith', 'tafsir', 'editorial', 'reference', 'audio', 'artwork'].map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="text-xs">Verification<select value={form.verificationStatus} onChange={(e) => setForm({ ...form, verificationStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['pending', 'cited', 'verified', 'failed'].map((k) => <option key={k}>{k}</option>)}</select></label>
      <label className="text-xs">URL<input value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
      <button className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface md:col-span-3">Save source</button>
      <div className="md:col-span-3"><Notice message={message} /></div>
    </form>
  );
}

export function DeenContentTools() {
  const admin = useAdmin();
  const { data, error, load } = useLoad<{ items: Item[]; nextCursor: string | null }>('/admin/deen/content?limit=50');
  const [message, setMessage] = useState<string | null>(null);
  const [form, setForm] = useState({ id: '', contentType: 'dua', classification: 'dua', title: '', body: '', sourceId: '', sourceReference: '' });
  const [approval, setApproval] = useState<Record<string, string>>({});
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const act = async (path: string, body: unknown, method = 'POST') => {
    setMessage(null);
    try {
      const res = await api.request<Item>(method, path, body);
      setMessage(res?.workflowStatus ? `Content is now ${String(res.workflowStatus)}.` : 'Updated.');
      load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
  };
  const rollback = async (id: string) => {
    try {
      const res = await api.request<{ items: { version: number; reason: string }[] }>('GET', `/admin/deen/content/${id}/versions`);
      const latest = res.items?.[0];
      if (!latest) { setMessage('No earlier version snapshot exists yet. Editing a content item creates one.'); return; }
      if (!confirm(`Restore version ${latest.version} as a new draft for re-review?`)) return;
      await api.request('POST', `/admin/deen/content/${id}/rollback`, { version: latest.version });
      setMessage(`Version ${latest.version} restored as a draft. Source verification must be repeated.`); load();
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Rollback failed'); }
  };
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    try {
      await api.request('POST', '/admin/deen/content', { ...form, id: form.id || undefined, sourceId: form.sourceId || null, sourceReference: form.sourceReference || null });
      setMessage('Draft created. Verify its source before approval.');
      setForm({ ...form, id: '', title: '', body: '' });
      load();
    } catch (e2) { setMessage(e2 instanceof Error ? e2.message : 'Could not create content'); }
  };
  return (
    <div className="flex flex-col gap-4">
      {admin.permissions.includes('content.edit') ? (
        <form onSubmit={create} className="grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3">
          <h2 className="font-semibold md:col-span-3">Create a draft (never auto-published)</h2>
          <label className="text-xs">ID (optional)<input value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
          <label className="text-xs">Content type<select value={form.contentType} onChange={(e) => setForm({ ...form, contentType: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['dua', 'dhikr', 'daily_knowledge', 'reflection', 'occasion', 'marriage_lesson', 'collection', 'activity', 'ramadan_content', 'eid_content', 'pilgrimage_guide', 'zakat_education', 'charity_guidance', 'audio', 'app_guidance'].map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="text-xs">Classification<select value={form.classification} onChange={(e) => setForm({ ...form, classification: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['quran', 'hadith', 'dua', 'scholarly', 'editorial'].map((k) => <option key={k}>{k}</option>)}</select></label>
          <label className="text-xs md:col-span-2">Title<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
          <label className="text-xs">Source ID<input value={form.sourceId} onChange={(e) => setForm({ ...form, sourceId: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
          <label className="text-xs md:col-span-3">Body<textarea required value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} rows={4} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
          <label className="text-xs md:col-span-2">Exact citation / reference<input value={form.sourceReference} onChange={(e) => setForm({ ...form, sourceReference: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
          <button className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Create draft</button>
        </form>
      ) : null}
      <Notice message={message} />
      <div className="overflow-x-auto rounded-xl bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{['id', 'type', 'title', 'source', 'workflow', 'approval', 'version'].map((h) => <th key={h} className="border-b border-line p-3 capitalize">{h}</th>)}<th className="border-b border-line p-3">Review actions</th></tr></thead>
          <tbody>
            {data.items.map((item) => {
              const id = String(item.id);
              const kind = approval[id] ?? (String(item.contentType) === 'marriage_lesson' || String(item.contentType) === 'pilgrimage_guide' || String(item.contentType) === 'zakat_education' || String(item.contentType).includes('ramadan') || String(item.contentType).includes('eid') ? 'scholarly' : 'source_verification');
              return (
                <tr key={id} className="border-b border-line last:border-0">
                  <td className="p-3 align-top font-mono text-xs">{id}</td>
                  <td className="p-3 align-top">{text(item.contentType)}</td>
                  <td className="p-3 align-top">{text(item.title)}</td>
                  <td className="p-3 align-top text-xs">{text(item.sourceReference ?? item.sourceTitle)}</td>
                  <td className="p-3 align-top">{text(item.workflowStatus)}</td>
                  <td className="p-3 align-top">{text(item.approvalKind)}</td>
                  <td className="p-3 align-top">{text(item.version)}</td>
                  <td className="p-3 align-top">
                    {admin.permissions.includes('content.review') ? (
                      <div className="flex flex-wrap gap-1">
                        <button onClick={() => void act(`/admin/deen/content/${id}/review`, { action: 'verify_source', notes: '' })} className="rounded-full border border-line px-2 py-1 text-xs">Verify source</button>
                        <select aria-label="Approval level" value={kind} onChange={(e) => setApproval({ ...approval, [id]: e.target.value })} className="rounded border border-line text-xs">
                          <option value="source_integrity">source integrity</option><option value="source_verification">source verification</option><option value="editorial">editorial</option><option value="scholarly">scholarly</option>
                        </select>
                        <button onClick={() => void act(`/admin/deen/content/${id}/review`, { action: 'approve', approvalKind: kind, notes: 'Approved in admin console' })} className="rounded-full border border-line px-2 py-1 text-xs">Approve</button>
                        <button onClick={() => void act(`/admin/deen/content/${id}/review`, { action: 'publish', notes: '' })} className="rounded-full bg-forest px-2 py-1 text-xs text-surface">Publish</button>
                        <button onClick={() => void act(`/admin/deen/content/${id}/review`, { action: 'require_correction', notes: 'Correction requested in admin console' })} className="rounded-full border border-line px-2 py-1 text-xs">Correction</button>
                        <button onClick={() => void act(`/admin/deen/content/${id}/review`, { action: 'archive', notes: '' })} className="rounded-full border border-line px-2 py-1 text-xs">Archive</button>
                      </div>
                    ) : <span className="text-xs text-muted">Read only</span>}
                    {admin.permissions.includes('content.edit') ? <button onClick={() => void rollback(id)} className="mt-1 block rounded-full border border-line px-2 py-1 text-xs">Rollback latest version</button> : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">Quran text and translations require a verified source. Fiqh-sensitive content requires scholarly approval. Publishing is refused by the server when the gate is not satisfied.</p>
    </div>
  );
}

export function DeenLearningTools() {
  const admin = useAdmin();
  const { data, error, load } = useLoad<{ collections: Item[]; lessons: Item[] }>('/admin/deen/learning');
  const [message, setMessage] = useState<string | null>(null);
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const act = async (id: string, action: string) => {
    try { await api.request('POST', `/admin/deen/learning/lessons/${id}/review`, { action, notes: '' }); setMessage(`${action} applied.`); load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
  };
  return (
    <div className="flex flex-col gap-4">
      <Notice message={message} />
      <div className="grid gap-3 md:grid-cols-2">
        {data.collections.map((c) => <div key={String(c.id)} className="rounded-xl bg-surface p-3 text-sm"><p className="font-semibold">{text(c.title)}</p><p className="text-xs text-muted">{text(c.category)} · {text(c.status)} · {text(c.lessons)} lessons · review {text(c.review_status)}</p></div>)}
      </div>
      <div className="overflow-x-auto rounded-xl bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{['title', 'collection', 'classification', 'status', 'review', 'actions'].map((h) => <th key={h} className="border-b border-line p-3 capitalize">{h}</th>)}</tr></thead>
          <tbody>
            {data.lessons.map((l) => (
              <tr key={String(l.id)} className="border-b border-line last:border-0">
                <td className="p-3">{text(l.title)}</td><td className="p-3">{text(l.collection_key)}</td><td className="p-3">{text(l.classification)}</td><td className="p-3">{text(l.status)}</td><td className="p-3">{text(l.review_status)}</td>
                <td className="p-3">
                  {admin.permissions.includes('content.review') ? <span className="flex gap-1">
                    <button onClick={() => void act(String(l.id), 'publish')} className="rounded-full bg-forest px-2 py-1 text-xs text-surface">Approve & publish</button>
                    <button onClick={() => void act(String(l.id), 'unpublish')} className="rounded-full border border-line px-2 py-1 text-xs">Unpublish</button>
                    <button onClick={() => void act(String(l.id), 'reject')} className="rounded-full border border-line px-2 py-1 text-xs">Reject</button>
                  </span> : <span className="text-xs text-muted">Read only</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function DeenHomeTools() {
  const admin = useAdmin();
  const { data, error, load } = useLoad<{ themes: Item[]; items: Item[]; artwork: { status: string } }>('/admin/deen/home');
  const [message, setMessage] = useState<string | null>(null);
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const setStatus = async (key: string, status: string) => {
    try { await api.request('PATCH', `/admin/deen/home/themes/${key}`, { status }); setMessage(`Theme ${key} set to ${status}.`); load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
  };
  return (
    <div className="flex flex-col gap-4">
      <Notice message={message} />
      {data.themes.map((t) => (
        <div key={String(t.key)} className="rounded-xl bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div><p className="font-semibold">{text(t.name)}</p><p className="text-xs text-muted">{text(t.season)} · {text(t.status)} · {text(t.description)}</p></div>
            {admin.permissions.includes('catalog.manage') ? <span className="flex gap-1">
              {['published', 'draft', 'archived'].map((s) => <button key={s} onClick={() => void setStatus(String(t.key), s)} className="rounded-full border border-line px-2 py-1 text-xs">{s}</button>)}
            </span> : null}
          </div>
          <div className="mt-2 flex flex-wrap gap-1">{data.items.filter((i) => i.theme_key === t.key).map((i) => <span key={String(i.key)} className="rounded-full bg-cream px-2 py-1 text-xs">{text(i.name)} · {text(i.status)}</span>)}</div>
        </div>
      ))}
      <p className="text-xs text-muted">{data.artwork.status}</p>
    </div>
  );
}

export function DeenQuranTools() {
  const admin = useAdmin();
  const { data, error, load } = useLoad<{ editions: Item[]; reciters: Item[]; metadata: Record<string, string>; counts: Item; audioNotice: string }>('/admin/deen/quran');
  const [message, setMessage] = useState<string | null>(null);
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const setEdition = async (key: string, status: string) => {
    try { await api.request('PATCH', `/admin/deen/quran/editions/${key}`, { status }); setMessage(`${key} set to ${status}.`); load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
  };
  return (
    <div className="flex flex-col gap-4">
      <Notice message={message} />
      <div className="rounded-xl bg-surface p-4 text-sm">
        <p className="font-semibold">Verified corpus metadata</p>
        <p className="text-xs text-muted">Surahs {text(data.counts.surahs)} · Ayahs {text(data.counts.ayahs)} · Translation rows {text(data.counts.translations)}</p>
        {Object.entries(data.metadata).map(([k, v]) => <p key={k} className="break-all font-mono text-xs">{k}: {v}</p>)}
      </div>
      <div className="overflow-x-auto rounded-xl bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{['key', 'title', 'language', 'version', 'bytes', 'sha256', 'license', 'status'].map((h) => <th key={h} className="border-b border-line p-3">{h}</th>)}<th className="border-b border-line p-3">Actions</th></tr></thead>
          <tbody>
            {data.editions.map((e) => (
              <tr key={String(e.key)} className="border-b border-line last:border-0">
                <td className="p-3 font-mono text-xs">{text(e.key)}</td><td className="p-3">{text(e.title)}</td><td className="p-3">{text(e.language)}</td><td className="p-3">{text(e.version)}</td>
                <td className="p-3">{text(e.bytes)}</td><td className="p-3 font-mono text-[10px]">{text(e.sha256).slice(0, 16)}…</td><td className="p-3 text-xs">{text(e.license)}</td><td className="p-3">{text(e.status)}</td>
                <td className="p-3">{admin.permissions.includes('catalog.manage') ? <span className="flex gap-1">{['published', 'draft', 'archived'].map((s) => <button key={s} onClick={() => void setEdition(String(e.key), s)} className="rounded-full border border-line px-2 py-1 text-xs">{s}</button>)}</span> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted">{data.audioNotice} Reciters registered: {data.reciters.length}. Audio playback requires Quran Foundation credentials; no recitation files are stored in R2.</p>
    </div>
  );
}

// ---- Phase 6.1 Islamic Content Studio ---------------------------------------------------------------------------

export function DeenStudio() {
  const admin = useAdmin();
  const { data, error, load } = useLoad<{
    journey: Item[]; discovery: Item[]; stationery: Item[]; environments: Item[]; reflectionCards: Item[]; sessionTemplates: Item[]; notice: string;
  }>('/admin/deen/studio/registries');
  const [message, setMessage] = useState<string | null>(null);
  const [tab, setTab] = useState<'journey' | 'discovery' | 'gate' | 'stationery' | 'environments' | 'cards' | 'sessions'>('journey');
  const [day, setDay] = useState('1');
  const [journeyForm, setJourneyForm] = useState<Record<string, string>>({});
  const [discoveryId, setDiscoveryId] = useState('');
  const [discoveryForm, setDiscoveryForm] = useState<Record<string, string>>({});
  const [versions, setVersions] = useState<{ version: number; reason: string; created_at: number; created_by: string | null }[]>([]);
  const canEdit = admin.permissions.includes('content.edit');
  const canReview = admin.permissions.includes('content.review');
  const canCatalog = admin.permissions.includes('catalog.manage');

  const pickJourney = (item: Item) => {
    setDay(text(item.ramadan_day));
    setJourneyForm({
      title: text(item.title), theme: text(item.theme), environmentKey: text(item.environment_key), quranSurah: text(item.quran_surah),
      quranFrom: text(item.quran_from), quranTo: text(item.quran_to), duaContentId: item.dua_content_id ? text(item.dua_content_id).replace(/^dua:/, '') : '',
      reflectionTitle: text(item.reflection_title), reflectionBody: text(item.reflection_body), activityTitle: text(item.activity_title),
      activityBody: text(item.activity_body), journalPrompt: text(item.journal_prompt), reviewStatus: text(item.review_status), contentStatus: text(item.content_status), slug: text(item.slug),
    });
    void loadVersions('journey', text(item.ramadan_day));
  };
  const pickDiscovery = (item: Item) => {
    setDiscoveryId(text(item.id));
    setDiscoveryForm({
      id: text(item.id), category: text(item.category), kind: text(item.kind), title: text(item.title), summary: text(item.summary), body: text(item.body),
      artKey: text(item.art_key), sourceNote: text(item.source_note), payload: typeof item.payload === 'string' ? item.payload : JSON.stringify(item.payload ?? {}),
      reviewStatus: text(item.review_status), status: text(item.status),
    });
    void loadVersions('discovery', text(item.id));
  };
  const loadVersions = async (kind: 'journey' | 'discovery', key: string) => {
    try {
      const res = await api.request<{ items: { version: number; reason: string; created_at: number; created_by: string | null }[] }>('GET', kind === 'journey' ? `/admin/deen/journey/${key}/versions` : `/admin/deen/discovery/${key}/versions`);
      setVersions(res.items);
    } catch { setVersions([]); }
  };
  const saveJourney = async () => {
    try {
      await api.request('PUT', `/admin/deen/journey/${day}`, {
        ramadanDay: Number(day), title: journeyForm.title, theme: journeyForm.theme, environmentKey: journeyForm.environmentKey,
        quranSurah: Number(journeyForm.quranSurah), quranFrom: Number(journeyForm.quranFrom), quranTo: Number(journeyForm.quranTo),
        duaContentId: journeyForm.duaContentId || null, reflectionTitle: journeyForm.reflectionTitle, reflectionBody: journeyForm.reflectionBody,
        activityTitle: journeyForm.activityTitle, activityBody: journeyForm.activityBody, journalPrompt: journeyForm.journalPrompt,
        reviewStatus: journeyForm.reviewStatus || 'draft', contentStatus: journeyForm.contentStatus || 'draft',
      });
      setMessage(`Journey day ${day} saved with a new version snapshot.`); load();
      void loadVersions('journey', day);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save journey day'); }
  };
  const saveDiscovery = async () => {
    try {
      await api.request('PUT', `/admin/deen/discovery/${discoveryId}`, {
        id: discoveryId, category: discoveryForm.category, kind: discoveryForm.kind, title: discoveryForm.title, summary: discoveryForm.summary, body: discoveryForm.body,
        artKey: discoveryForm.artKey, sourceNote: discoveryForm.sourceNote, payload: JSON.parse(discoveryForm.payload || '{}'),
        reviewStatus: discoveryForm.reviewStatus || 'draft', status: discoveryForm.status || 'draft',
      });
      setMessage(`Discovery card ${discoveryId} saved.`); load();
      void loadVersions('discovery', discoveryId);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Could not save discovery card'); }
  };
  const rollback = async (kind: 'journey' | 'discovery', key: string, version: number) => {
    if (!confirm(`Restore version ${version} as a draft for re-review?`)) return;
    try {
      await api.request('POST', kind === 'journey' ? `/admin/deen/journey/${key}/rollback` : `/admin/deen/discovery/${key}/rollback`, { version });
      setMessage(`Restored version ${version} as a draft. It is unpublished until reviewed again.`); load();
      void loadVersions(kind, key);
    } catch (e) { setMessage(e instanceof Error ? e.message : 'Rollback failed'); }
  };
  const patch = async (path: string, body: unknown, label: string) => {
    try { await api.request('PATCH', path, body); setMessage(label); load(); }
    catch (e) { setMessage(e instanceof Error ? e.message : 'Action failed'); }
  };
  const [cardEdits, setCardEdits] = useState<Record<string, { contextNote: string; prompt: string }>>({});
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const tabs: { key: typeof tab; label: string }[] = [
    { key: 'journey', label: `Journey days (${data.journey.length})` }, { key: 'discovery', label: `Discovery (${data.discovery.length})` },
    { key: 'gate', label: 'Publication gates' }, { key: 'stationery', label: `Stationery (${data.stationery.length})` },
    { key: 'environments', label: `Immersion (${data.environments.length})` }, { key: 'cards', label: `Reflection cards (${data.reflectionCards.length})` },
    { key: 'sessions', label: `Session templates (${data.sessionTemplates.length})` },
  ];
  const field = (key: string, label: string, multiline = false) => (
    <label className="text-xs">{label}
      {multiline
        ? <textarea value={journeyForm[key] ?? ''} onChange={(e) => setJourneyForm({ ...journeyForm, [key]: e.target.value })} rows={4} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" />
        : <input value={journeyForm[key] ?? ''} onChange={(e) => setJourneyForm({ ...journeyForm, [key]: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" />}
    </label>
  );
  return (
    <div className="flex flex-col gap-4">
      <Notice message={message} />
      <p className="rounded-xl bg-surface p-3 text-xs text-muted">{data.notice}</p>
      <div className="flex flex-wrap gap-2">{tabs.map((t) => <button key={t.key} onClick={() => setTab(t.key)} className={`rounded-full border px-3 py-1 text-xs font-semibold ${tab === t.key ? 'border-forest bg-forest text-surface' : 'border-line'}`}>{t.label}</button>)}</div>

      {tab === 'journey' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1">{data.journey.map((j) => <button key={String(j.ramadan_day)} onClick={() => pickJourney(j)} className={`rounded-lg border px-2 py-1 text-xs ${day === text(j.ramadan_day) ? 'border-forest font-semibold' : 'border-line'}`}>Day {text(j.ramadan_day)} · {text(j.content_status)}</button>)}</div>
          <p className="text-xs text-muted">Select a day above. Quran text is never typed here — only the verified reference is stored; the reader fetches verbatim Tanzil text and licensed translations. Reflections are editorial and require editorial/scholarly approval before publication.</p>
          <div className="grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3">
            {field('title', 'Title')}{field('theme', 'Theme')}<label className="text-xs">Environment key<select value={journeyForm.environmentKey ?? 'crescent-courtyard'} onChange={(e) => setJourneyForm({ ...journeyForm, environmentKey: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['crescent-courtyard','lantern-market','peaceful-garden','quiet-library','desert-sunrise','mountain-dawn','evening-village','moonlit-arches','eid-courtyard','river-lanterns'].map((k) => <option key={k}>{k}</option>)}</select></label>
            {field('quranSurah', 'Quran surah (1–114)')}{field('quranFrom', 'Ayah from')}{field('quranTo', 'Ayah to')}
            {field('duaContentId', 'Sourced dua id (optional)')}{field('slug', 'Slug')}{field('activityTitle', 'Optional activity title')}
            {field('reflectionTitle', 'Editorial reflection title')}{field('journalPrompt', 'Journal prompt')}
            <label className="text-xs">Review status<select value={journeyForm.reviewStatus ?? 'draft'} onChange={(e) => setJourneyForm({ ...journeyForm, reviewStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['draft','editorial_approved','scholarly_approved','correction_required'].map((k) => <option key={k}>{k}</option>)}</select></label>
            <label className="text-xs">Content status<select value={journeyForm.contentStatus ?? 'draft'} onChange={(e) => setJourneyForm({ ...journeyForm, contentStatus: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">{['draft','published','archived'].map((k) => <option key={k}>{k}</option>)}</select></label>
            <div className="md:col-span-3">{field('reflectionBody', 'Editorial reflection body', true)}</div>
            <div className="md:col-span-3">{field('activityBody', 'Optional shared activity body', true)}</div>
            {canEdit ? <button onClick={() => void saveJourney()} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Save day + snapshot version</button> : <p className="text-xs text-muted">Read only — needs content.edit.</p>}
          </div>
          {versions.length ? <div className="rounded-xl bg-surface p-3 text-sm"><p className="mb-2 font-semibold">Version history (day {day})</p>{versions.map((v) => <p key={v.version} className="flex items-center justify-between border-b border-line py-1 text-xs last:border-0"><span>v{v.version} · {v.reason} · {new Date(v.created_at).toLocaleString()}</span>{canEdit ? <button onClick={() => void rollback('journey', day, v.version)} className="rounded-full border border-line px-2 py-1">Restore as draft</button> : null}</p>)}</div> : null}
        </div>
      ) : null}

      {tab === 'discovery' ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-1">{data.discovery.map((d) => <button key={String(d.id)} onClick={() => pickDiscovery(d)} className={`rounded-lg border px-2 py-1 text-xs ${discoveryId === text(d.id) ? 'border-forest font-semibold' : 'border-line'}`}>{text(d.title)} · {text(d.status)}</button>)}</div>
          {discoveryId ? (
            <>
              <div className="grid gap-3 rounded-2xl bg-surface p-4 md:grid-cols-3">
                {(['title','category','kind','summary','artKey','sourceNote','reviewStatus','status'] as const).map((key) => (
                  <label key={key} className="text-xs">{key}
                    {['category','kind','reviewStatus','status'].includes(key) ? (
                      <select value={discoveryForm[key] ?? ''} onChange={(e) => setDiscoveryForm({ ...discoveryForm, [key]: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm">
                        {(key === 'category' ? ['quran','seerah','history','civilization','manners','marriage_family','ramadan','hajj_umrah','arabic'] : key === 'kind' ? ['card','timeline','vocabulary','knowledge_check'] : key === 'reviewStatus' ? ['draft','editorial_approved','scholarly_approved','correction_required'] : ['draft','published','archived']).map((v) => <option key={v}>{v}</option>)}
                      </select>
                    ) : <input value={discoveryForm[key] ?? ''} onChange={(e) => setDiscoveryForm({ ...discoveryForm, [key]: e.target.value })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" />}
                  </label>
                ))}
                <div className="text-xs md:col-span-3">Summary<textarea value={discoveryForm.summary ?? ''} onChange={(e) => setDiscoveryForm({ ...discoveryForm, summary: e.target.value })} rows={2} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></div>
                <div className="text-xs md:col-span-3">Body<textarea value={discoveryForm.body ?? ''} onChange={(e) => setDiscoveryForm({ ...discoveryForm, body: e.target.value })} rows={5} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></div>
                <div className="text-xs md:col-span-3">Payload JSON (facts / timeline events / vocabulary / knowledge check)<textarea value={discoveryForm.payload ?? '{}'} onChange={(e) => setDiscoveryForm({ ...discoveryForm, payload: e.target.value })} rows={4} className="mt-1 w-full rounded-lg border border-line p-2 font-mono text-xs" /></div>
                {canEdit ? <button onClick={() => void saveDiscovery()} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface">Save card + snapshot version</button> : <p className="text-xs text-muted">Read only — needs content.edit.</p>}
              </div>
              {versions.length ? <div className="rounded-xl bg-surface p-3 text-sm"><p className="mb-2 font-semibold">Version history ({discoveryId})</p>{versions.map((v) => <p key={v.version} className="flex items-center justify-between border-b border-line py-1 text-xs last:border-0"><span>v{v.version} · {v.reason} · {new Date(v.created_at).toLocaleString()}</span>{canEdit ? <button onClick={() => void rollback('discovery', discoveryId, v.version)} className="rounded-full border border-line px-2 py-1">Restore as draft</button> : null}</p>)}</div> : null}
            </>
          ) : <p className="text-sm text-muted">Choose a card above to edit it.</p>}
        </div>
      ) : null}

      {tab === 'gate' ? (
        <div className="rounded-2xl bg-surface p-4 text-sm">
          <h2 className="mb-2 font-semibold">Publication gates enforced by the server and database</h2>
          <ul className="list-inside list-disc space-y-1 text-muted">
            <li>Quran text/translation content requires <code>source_integrity</code> approval and a source.</li>
            <li>Marriage lessons, Ramadan/Eid religious content, pilgrimage guides and Zakat education require qualified <code>scholarly</code> approval.</li>
            <li>Ramadan Journey editorial days and Discovery cards require <code>editorial_approved</code> or <code>scholarly_approved</code>; a draft cannot be published.</li>
            <li>Editorial reflections are clearly labelled and never described as tafsir, fatwa or scholarly review.</li>
            <li>Administrators and editors never see private journals, Dua Letters, Dua Garden markers, Spiritual Journey entries, prayers, fasting, duas or Zakat records.</li>
            <li>Every edit is written to audit logs; Journey and Discovery edits also record version snapshots with rollback to a draft.</li>
          </ul>
        </div>
      ) : null}

      {tab === 'stationery' ? (
        <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm"><thead><tr>{['key','name','collection','motif','status','actions'].map((h) => <th key={h} className="border-b border-line p-3">{h}</th>)}</tr></thead><tbody>
          {data.stationery.map((s) => <tr key={String(s.key)} className="border-b border-line last:border-0"><td className="p-3 font-mono text-xs">{text(s.key)}</td><td className="p-3">{text(s.name)}</td><td className="p-3">{text(s.collection)}</td><td className="p-3">{text(s.motif)}</td><td className="p-3">{text(s.status)}</td><td className="p-3">{canCatalog ? <span className="flex gap-1">{['published','draft','archived'].map((st) => <button key={st} onClick={() => void patch(`/admin/deen/studio/stationery/${String(s.key)}`, { status: st }, `${String(s.name)} set ${st}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{st}</button>)}</span> : <span className="text-xs text-muted">Read only</span>}</td></tr>)}
        </tbody></table></div>
      ) : null}

      {tab === 'environments' ? (
        <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm"><thead><tr>{['key','name','ambient','status','actions'].map((h) => <th key={h} className="border-b border-line p-3">{h}</th>)}</tr></thead><tbody>
          {data.environments.map((e) => <tr key={String(e.key)} className="border-b border-line last:border-0"><td className="p-3 font-mono text-xs">{text(e.key)}</td><td className="p-3">{text(e.name)}</td><td className="p-3">{text(e.ambient)}</td><td className="p-3">{text(e.status)}</td><td className="p-3">{canCatalog ? <span className="flex gap-1">{['published','draft','archived'].map((st) => <button key={st} onClick={() => void patch(`/admin/deen/studio/environments/${String(e.key)}`, { status: st }, `${String(e.name)} set ${st}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{st}</button>)}</span> : <span className="text-xs text-muted">Read only</span>}</td></tr>)}
        </tbody></table></div>
      ) : null}

      {tab === 'cards' ? (
        <div className="flex flex-col gap-3">
          {data.reflectionCards.map((c) => {
            const id = String(c.id); const edit = cardEdits[id] ?? { contextNote: text(c.context_note), prompt: c.prompt ? text(c.prompt) : '' };
            return (
              <div key={id} className="rounded-2xl bg-surface p-4 text-sm">
                <p className="font-semibold">{text(c.title)} <span className="font-normal text-muted">· {text(c.surah)}:{text(c.ayah_from)}–{text(c.ayah_to)} · {text(c.status)} · {text(c.review_status)}</span></p>
                <p className="mb-2 text-xs text-muted">The verified Quran text, translation and reference cannot be edited here — only editorial context, prompt and review/publication state.</p>
                <label className="text-xs">Editorial context note<textarea value={edit.contextNote} onChange={(e) => setCardEdits({ ...cardEdits, [id]: { ...edit, contextNote: e.target.value } })} rows={2} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
                <label className="text-xs">Reflection prompt<input value={edit.prompt} onChange={(e) => setCardEdits({ ...cardEdits, [id]: { ...edit, prompt: e.target.value } })} className="mt-1 w-full rounded-lg border border-line p-2 text-sm" /></label>
                {canReview ? <div className="mt-2 flex flex-wrap gap-1">
                  {['published','draft','archived'].map((st) => <button key={st} onClick={() => void patch(`/admin/deen/studio/reflection-cards/${id}`, { status: st, contextNote: edit.contextNote, prompt: edit.prompt || null, note: 'Updated in content studio' }, `${id} status ${st}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{st}</button>)}
                  {['editorial_approved','scholarly_approved','correction_required'].map((rv) => <button key={rv} onClick={() => void patch(`/admin/deen/studio/reflection-cards/${id}`, { reviewStatus: rv, contextNote: edit.contextNote, prompt: edit.prompt || null, note: 'Review state updated' }, `${id} review ${rv}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{rv}</button>)}
                </div> : <p className="mt-2 text-xs text-muted">Read only — needs content.review.</p>}
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === 'sessions' ? (
        <div className="overflow-x-auto rounded-xl bg-surface"><table className="w-full text-left text-sm"><thead><tr>{['key','title','season','duration','status','review','actions'].map((h) => <th key={h} className="border-b border-line p-3">{h}</th>)}</tr></thead><tbody>
          {data.sessionTemplates.map((t) => <tr key={String(t.key)} className="border-b border-line last:border-0"><td className="p-3 font-mono text-xs">{text(t.key)}</td><td className="p-3">{text(t.title)}</td><td className="p-3">{text(t.season)}</td><td className="p-3">{text(t.duration_minutes)} min</td><td className="p-3">{text(t.status)}</td><td className="p-3">{text(t.review_status)}</td><td className="p-3">{canReview ? <span className="flex flex-wrap gap-1">
            {['published','draft','archived'].map((st) => <button key={st} onClick={() => void patch(`/admin/deen/studio/session-templates/${String(t.key)}`, { status: st }, `${String(t.title)} set ${st}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{st}</button>)}
            {['editorial_approved','scholarly_approved'].map((rv) => <button key={rv} onClick={() => void patch(`/admin/deen/studio/session-templates/${String(t.key)}`, { reviewStatus: rv }, `${String(t.title)} review ${rv}.`)} className="rounded-full border border-line px-2 py-1 text-xs">{rv}</button>)}
          </span> : <span className="text-xs text-muted">Read only</span>}</td></tr>)}
        </tbody></table></div>
      ) : null}
    </div>
  );
}
