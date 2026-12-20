'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

const categories = ['love', 'communication', 'emotional', 'marriage', 'gratitude', 'memories', 'fun', 'future', 'family', 'growth', 'trust', 'conflict', 'distance', 'newlywed', 'finances', 'faith', 'everyday', 'deep'];

function useSummary() {
  const [data, setData] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => api.request<Record<string, number>>('GET', '/admin/content/summary').then(setData, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);
  return { data, error, load };
}

export function ConnectionSummary() {
  const { data, error, load } = useSummary();
  if (error) return <p role="alert" className="rounded-xl bg-rose p-4">{error} <button onClick={load} className="underline">Try again</button></p>;
  if (!data) return <p role="status">Loading</p>;
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Object.entries(data).map(([key, value]) => (
        <div key={key} className="rounded-2xl bg-surface p-5">
          <dt className="text-sm capitalize text-muted">{key.replaceAll('_', ' ')}</dt>
          <dd className="mt-1 text-3xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const sampleJson = JSON.stringify({ questions: [{ id: 'example-love-1', category: 'love', text: 'What small gesture from me made you smile this week?', subcategory: 'noticing', emotionalDepth: 2, estimatedSeconds: 60, stages: ['newlywed', 'established'], sensitivity: 'general' }] }, null, 2);

export function QuestionTools() {
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [id, setId] = useState('');
  const [text, setText] = useState('');
  const [category, setCategory] = useState('love');
  const [sensitivity, setSensitivity] = useState('general');
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [content, setContent] = useState(sampleJson);
  const [submitForReview, setSubmitForReview] = useState(true);
  const [busy, setBusy] = useState(false);

  async function createDraft(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      await api.request('POST', '/admin/questions', { id, text, category, sensitivity });
      setMessage(`Draft ${id} created. Submit it for review or edit it through the API; publication is a separate review step.`);
      setId(''); setText('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); }
  }
  async function runImport(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try {
      const result = await api.request<{ imported: number; duplicates: string[]; errors: { row: number; id?: string; error: string }[] }>('POST', '/admin/questions/import', { format, content, submitForReview });
      setMessage(`Imported ${result.imported}. Duplicates: ${result.duplicates.length}. Validation errors: ${result.errors.length}${result.errors.length ? ' — ' + result.errors[0]!.error : ''}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Import failed'); } finally { setBusy(false); }
  }

  return (
    <div className="mb-8 grid gap-4 lg:grid-cols-2">
      <form onSubmit={createDraft} className="rounded-2xl bg-surface p-5">
        <h2 className="mb-3 font-semibold">Create a draft question</h2>
        <div className="grid gap-3">
          <label className="text-sm">ID<input value={id} onChange={(e) => setId(e.target.value)} required pattern="[a-z0-9][a-z0-9-_]*" placeholder="custom-love-1" className="mt-1 w-full rounded-lg border border-line bg-white p-2" /></label>
          <label className="text-sm">Question text<textarea value={text} onChange={(e) => setText(e.target.value)} required minLength={8} rows={2} className="mt-1 w-full rounded-lg border border-line bg-white p-2" /></label>
          <div className="flex gap-3">
            <label className="flex-1 text-sm">Category<select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white p-2">{categories.map((c) => <option key={c}>{c}</option>)}</select></label>
            <label className="flex-1 text-sm">Sensitivity<select value={sensitivity} onChange={(e) => setSensitivity(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-white p-2">{['general', 'reflective', 'sensitive', 'religious'].map((c) => <option key={c}>{c}</option>)}</select></label>
          </div>
          <button disabled={busy} className="rounded-full bg-forest p-2 font-semibold text-surface disabled:opacity-50">Create draft</button>
        </div>
      </form>
      <form onSubmit={runImport} className="rounded-2xl bg-surface p-5">
        <h2 className="mb-3 font-semibold">Bulk import (JSON or CSV)</h2>
        <p className="mb-2 text-xs text-muted">CSV columns: id,category,text,subcategory,emotionalDepth,estimatedSeconds,stages,sensitivity,language,premium,illustration,followUp. Missing metadata, duplicate ids/texts and unsupported categories are rejected and reported. Imports start in review, never published.</p>
        <div className="mb-2 flex gap-4 text-sm">
          <label><input type="radio" checked={format === 'json'} onChange={() => setFormat('json')} /> JSON</label>
          <label><input type="radio" checked={format === 'csv'} onChange={() => setFormat('csv')} /> CSV</label>
          <label><input type="checkbox" checked={submitForReview} onChange={(e) => setSubmitForReview(e.target.checked)} /> Submit for review</label>
        </div>
        <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={8} className="mb-2 w-full rounded-lg border border-line bg-white p-2 font-mono text-xs" />
        <button disabled={busy} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50">Validate & import</button>
      </form>
      {message ? <p role="status" className="lg:col-span-2 rounded-xl bg-sage p-4">{message}</p> : null}
      {error ? <p role="alert" className="lg:col-span-2 rounded-xl bg-rose p-4">{error}</p> : null}
    </div>
  );
}


const defaultRules = { diversityPenaltyPerRecent: 3, interestMatch: 6, stageMatch: 3, savedCategory: 2, skippedCategoryPenalty: 4, recentTypePenalty: 2, sensitivityGating: true, feedbackSignals: true };
export function RecommendationRules() {
  const [rules, setRules] = useState<typeof defaultRules>(defaultRules);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api.request<{ rules: typeof defaultRules }>('GET', '/admin/recommendation-rules').then((r) => setRules(r.rules), (e: Error) => setError(e.message));
  }, []);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setMessage('');
    try { await api.request('PUT', '/admin/recommendation-rules', rules); setMessage('Recommendation rules saved and audited.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); }
  }
  return (
    <form onSubmit={save} className="max-w-xl rounded-2xl bg-surface p-5">
      <p className="mb-4 text-sm text-muted">These weights guide the deterministic recommendation engine. Sensitive/religious gating is enforced separately in the server and cannot be disabled here.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {(Object.keys(defaultRules) as (keyof typeof defaultRules)[]).filter((k) => typeof defaultRules[k] === 'number').map((k) => (
          <label key={k} className="text-sm capitalize">{k.replaceAll(/([A-Z])/g, ' $1')}<input type="number" step="0.5" value={Number(rules[k])} onChange={(e) => setRules({ ...rules, [k]: Number(e.target.value) })} className="mt-1 w-full rounded-lg border border-line bg-white p-2" /></label>
        ))}
      </div>
      <button disabled={busy} className="mt-4 rounded-full bg-forest px-5 py-2 text-sm font-semibold text-surface disabled:opacity-50">Save rules</button>
      {message ? <p role="status" className="mt-3 rounded-xl bg-sage p-3 text-sm">{message}</p> : null}
      {error ? <p role="alert" className="mt-3 rounded-xl bg-rose p-3 text-sm">{error}</p> : null}
    </form>
  );
}
