'use client';
import {Garden} from './garden'
import {ConnectionSummary, QuestionTools, RecommendationRules} from './connection'
import { useCallback, useEffect, useState } from 'react';
import { Studio } from './studio';
import { DeenContentTools, DeenHomeTools, DeenLearningTools, DeenOverview, DeenQuranTools, DeenSourceForm, DeenStudio } from './deen-admin';
import { MemoriesOverview, MemoriesStudio } from './memories-admin';
import { CreativeOverview, CreativeStudio } from './creative-admin';
import { LifeIntelligentStudio, LifeOverview, LifeStudio } from './life-admin';
import { AcademyStudio } from './academy-admin';
import { api } from './api';
import { sections, type Section } from './sections';
import { useAdmin } from './shell';

type Item = Record<string, string | number | null>;
const cell = (column: string, value: Item[string]) =>
  value === null || value === undefined ? '—' : column.endsWith('_at') ? new Date(Number(value)).toLocaleString() : String(value);

function useData<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    if (!path) return;
    setError('');
    api.request<T>('GET', path).then(setData, (e: Error) => setError(e.message));
  }, [path]);
  useEffect(load, [load]);
  return { data, error, load };
}

const Failure = ({ message, retry }: { message: string; retry: () => void }) => (
  <p role="alert" className="rounded-xl bg-rose p-4">{message} <button onClick={retry} className="underline">Try again</button></p>
);

function GameSettings({item,save}:{item:Item;save:(body:{status:string;coins:number;dailyLimit:number})=>Promise<unknown>}) {
  const [status,setStatus]=useState(String(item.status));
  const [coins,setCoins]=useState(String(item.coins??0));
  const [limit,setLimit]=useState(String(item.daily_limit??5));
  const [busy,setBusy]=useState(false);
  const invalid=coins.trim()===''||limit.trim()===''||!Number.isInteger(Number(coins))||Number(coins)<0||Number(coins)>100||!Number.isInteger(Number(limit))||Number(limit)<0||Number(limit)>20;
  return <form className="grid min-w-52 gap-2" onSubmit={e=>{e.preventDefault();setBusy(true);void save({status,coins:Number(coins),dailyLimit:Number(limit)}).finally(()=>setBusy(false));}}>
    <select aria-label="Publication status" value={status} onChange={e=>setStatus(e.target.value)} className="rounded-lg border border-line p-2"><option value="live">Live</option><option value="beta">Beta (hidden)</option><option value="planned">Planned (hidden)</option></select>
    <label className="text-xs">Completion coins<input aria-label="Completion coins" type="number" min={0} max={100} value={coins} onChange={e=>setCoins(e.target.value)} className="block w-full rounded-lg border border-line p-1"/></label>
    <label className="text-xs">Daily game reward cap<input aria-label="Daily game reward cap" type="number" min={0} max={20} value={limit} onChange={e=>setLimit(e.target.value)} className="block w-full rounded-lg border border-line p-1"/></label>
    <button disabled={busy||invalid} className="rounded-full border border-line px-3 py-1 text-xs font-semibold disabled:opacity-50">{busy?'Saving…':'Save settings'}</button>
  </form>;
}

function Table({ section }: { section: Section }) {
  const admin = useAdmin();
  const [page, setPage] = useState(0);
  const { data, error, load } = useData<{ items: Item[]; nextCursor: string | null }>(`/admin/${section.endpoint}?limit=25${page ? `&cursor=${page}` : ''}`);
  const act = (method: string, path: string, body: unknown) => api.request(method, path, body).then(load, (e: Error) => alert(e.message));
  if (error) return <Failure message={error} retry={load} />;
  if (!data) return <p role="status">Loading</p>;
  if (!data.items.length) return <p className="rounded-xl bg-surface p-8 text-center text-muted">Nothing here yet.</p>;

  const action = (item: Item) => {
    const button = (label: string, onClick: () => void) => <button key={label} onClick={onClick} className="rounded-full border border-line px-3 py-1 text-xs font-semibold">{label}</button>;
    if (section.slug === 'games' && admin.permissions.includes('catalog.manage')) return <GameSettings key={String(item.key)} item={item} save={body=>act('PUT',`/admin/games/${item.key}`,body)}/>;
    if(section.slug==='furniture')return <span className="flex gap-1">{[1,2,3,4,5].map(count=>button(String(count),()=>void act('PUT','/admin/starter/'+item.id,{count})))}</span>;
    if (section.slug === 'widget-rollout' && admin.permissions.includes('flags.manage')) {
      const all = ['ios', 'android'];
      return button(item.enabled ? 'Disable' : 'Enable', () => { if (confirm(`${item.enabled ? 'Disable' : 'Enable'} ${item.kind} widgets for everyone?`)) void act('PUT', `/admin/widgets/flags/${item.kind}`, { enabled: !item.enabled, platforms: all }); });
    }
    if (section.slug === 'flags' && admin.permissions.includes('flags.manage')) {
      return button(item.enabled ? 'Disable' : 'Enable', () => void act('PUT', `/admin/flags/${item.key}`, { enabled: !item.enabled }));
    }
    if (section.slug === 'users' && admin.permissions.includes('users.manage')) {
      const next = item.status === 'active' ? 'suspended' : 'active';
      return button(next === 'active' ? 'Restore' : 'Suspend', () => { if (confirm(`Set this account to ${next}?`)) void act('PUT', `/admin/users/${item.id}/status`, { status: next }); });
    }
    if (section.slug === 'question-library' && admin.permissions.includes('content.review')) {
      const review = (status: 'approved' | 'changes_requested' | 'rejected', publish = false) => void act('POST', `/admin/questions/${item.id}/review`, { status, notes: publish ? 'Reviewed in admin dashboard' : '', publish });
      if (item.status === 'draft' && admin.permissions.includes('content.edit')) return button('Submit for review', () => void act('POST', `/admin/questions/${item.id}/submit`, {}));
      return <span className="flex flex-wrap gap-1">{button('Approve & publish', () => review('approved', true))}{button('Approve', () => review('approved'))}{button('Request changes', () => review('changes_requested'))}{button('Reject', () => review('rejected'))}</span>;
    }
    if (section.slug === 'question-reports') {
      return <span className="flex gap-1">{button('Dismiss', () => void act('POST', `/admin/question-reports/${item.id}/resolve`, { action: 'dismiss' }))}{button('Retire question', () => void act('POST', `/admin/question-reports/${item.id}/resolve`, { action: 'retire' }))}</span>;
    }
    if (section.slug === 'review') {
      return <span className="flex gap-1">{(['approved', 'changes_requested', 'rejected'] as const).map((status) => button(status.replace('_', ' '), () => void act('POST', `/admin/content/${item.id}/review`, { status, notes: '' })))}</span>;
    }
    if (section.slug === 'deen-reports' && admin.permissions.includes('support.manage')) {
      return <span className="flex gap-1">{button('Dismiss', () => void act('POST', `/admin/deen/reports/${item.id}/resolve`, { action: 'dismiss', note: 'Resolved in admin console' }))}{button('Withdraw content', () => { if (confirm('Withdraw the reported content until corrected?')) void act('POST', `/admin/deen/reports/${item.id}/resolve`, { action: 'withdraw', note: 'Withdrawn after report review' }); })}</span>;
    }
    if (section.slug === 'deen-activities' && admin.permissions.includes('content.review')) {
      const qualified = item.classification === 'sunnah' && admin.permissions.includes('content.review');
      return <span className="flex flex-wrap gap-1">
        {button(item.classification === 'sunnah' ? 'Publish (qualified review)' : 'Publish', () => {
          if (qualified && !confirm('Confirm that this Sunnah-labelled activity has a verified citation and explicit qualified scholarly review?')) return;
          void act('POST', `/admin/deen/activities/${item.key}/review`, { action: 'publish', notes: 'Reviewed in admin console', qualifiedReview: qualified });
        })}
        {button('Unpublish', () => void act('POST', `/admin/deen/activities/${item.key}/review`, { action: 'unpublish', notes: '' }))}
        {button('Reject', () => void act('POST', `/admin/deen/activities/${item.key}/review`, { action: 'reject', notes: 'Rejected in admin console' }))}
      </span>;
    }
    return null;
  };

  return (
    <>
      <div className="overflow-x-auto rounded-xl bg-surface">
        <table className="w-full text-left text-sm">
          <thead><tr>{section.columns!.map((c) => <th key={c} scope="col" className="border-b border-line p-3 capitalize">{c.replaceAll('_', ' ')}</th>)}<th className="border-b border-line p-3"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {data.items.map((item, i) => (
              <tr key={i} className="border-b border-line last:border-0">{section.columns!.map((c) => <td key={c} className="p-3 align-top">{cell(c, item[c] ?? null)}</td>)}<td className="p-3">{action(item)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-3 text-sm">
        {page > 0 ? <button onClick={() => setPage(Math.max(0, page - 25))} className="underline">Previous</button> : null}
        {data.nextCursor ? <button onClick={() => setPage(Number(data.nextCursor))} className="underline">Next</button> : null}
      </div>
    </>
  );
}

function Overview() {
  const { data, error, load } = useData<{ metrics: Record<string, number> }>('/admin/overview');
  if (error) return <Failure message={error} retry={load} />;
  if (!data) return <p role="status">Loading</p>;
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {Object.entries(data.metrics).map(([key, value]) => (
        <div key={key} className="rounded-2xl bg-surface p-5"><dt className="text-sm capitalize text-muted">{key.replaceAll('_', ' ')}</dt><dd className="mt-1 text-3xl font-semibold">{value}</dd></div>
      ))}
    </dl>
  );
}

function Health() {
  const [status, setStatus] = useState('Checking');
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/health`).then((r) => r.json()).then(
      (j: { ok: boolean; environment: string }) => setStatus(`${j.ok ? 'Healthy' : 'Database unreachable'} (${j.environment})`),
      () => setStatus('API did not respond. Its CORS settings may not include this origin for /health.'));
  }, []);
  return <p className="rounded-xl bg-surface p-5" role="status">{status}</p>;
}

export function SectionView({ slug }: { slug: string }) {
  const admin = useAdmin();
  const section = sections.find((s) => s.slug === slug);
  if (!section) return <p>Unknown section.</p>;
  if (!admin.permissions.includes(section.permission)) return <p role="alert">Your role does not include this section.</p>;
  return (
    <>
      <h1 className="text-2xl font-semibold">{section.title}</h1>
      <p className="mb-6 mt-1 text-muted">{section.about}</p>
      {slug==='furniture'&&<Studio/>}
      {slug === 'deen-studio' ? <DeenStudio /> : null}
      {slug === 'memories-overview' ? <MemoriesOverview /> : null}
      {slug === 'memories-studio' ? <MemoriesStudio /> : null}
      {slug === 'creative-overview' ? <CreativeOverview /> : null}
      {slug === 'creative-studio' ? <CreativeStudio /> : null}
      {slug === 'life-overview' ? <LifeOverview /> : null}
      {slug === 'life-studio' ? <LifeStudio /> : null}
      {slug === 'life-intelligent' ? <LifeIntelligentStudio /> : null}
      {slug === 'academy-studio' ? <AcademyStudio /> : null}
      {slug === 'deen-overview' ? <DeenOverview /> : slug === 'deen-content' ? <DeenContentTools /> : slug === 'deen-learning' ? <DeenLearningTools /> : slug === 'deen-studio' ? null : slug === 'deen-home' ? <DeenHomeTools /> : slug === 'deen-quran' ? <DeenQuranTools /> : slug === 'deen-sources' ? <div className="flex flex-col gap-4"><DeenSourceForm /><Table key={slug} section={section} /></div> : null}
      {slug === 'question-library' ? <QuestionTools /> : null}
      {slug === 'recommendation-rules' ? <RecommendationRules /> : slug === 'connection-overview' ? <ConnectionSummary /> : slug === 'pets' ? <Garden/> : slug === 'overview' ? <Overview /> : slug === 'health' ? <Health /> : ['deen-overview','deen-content','deen-learning','deen-home','deen-quran','deen-sources','deen-studio','memories-overview','memories-studio','creative-overview','creative-studio','life-overview','life-studio','life-intelligent','academy-studio'].includes(slug) ? null : section.endpoint ? <Table key={slug} section={section} /> : (
        <div className="rounded-xl border border-dashed border-line bg-surface p-6">
          <p className="mb-2 font-semibold">Not built yet</p>
          <ul className="list-inside list-disc text-muted">{section.planned?.map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      )}
    </>
  );
}
