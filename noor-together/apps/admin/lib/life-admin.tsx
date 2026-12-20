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

function Notice({ error, message, onRetry }: { error?: string; message?: string | null; onRetry?: () => void }) {
  if (error) return <p role="alert" className="rounded-xl bg-rose p-3 text-sm">{error} {onRetry ? <button onClick={onRetry} className="underline">Retry</button> : null}</p>;
  if (!message) return null;
  return <p role="status" className="rounded-xl bg-surface p-3 text-sm">{message}</p>;
}

export function LifeOverview() {
  const { data, error, load } = useLoad<Record<string, unknown>>('/admin/life/overview');
  if (error) return <Notice error={error} onRetry={load} />;
  if (!data) return <p role="status">Loading</p>;
  const artwork = (data.artwork as Record<string, number>) ?? {};
  const templates = (data.templates as Record<string, number>) ?? {};
  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Artwork assets (published)', data.artworkTotal ?? 0], ['Templates (published)', data.templatesTotal ?? 0],
          ['Shopping categories', data.shoppingCategories ?? 0], ['Product dictionary terms', data.productDictionary ?? 0],
          ['Packing templates', data.packingTemplates ?? 0], ['Family planning templates', data.familyPlanningTemplates ?? 0],
          ['Date collections', data.dateCollections ?? 0], ['Template versions stored', data.templateVersions ?? 0],
          ['Intelligent artwork assets', data.intelligentArtworkTotal ?? 0], ['Automation templates', data.automationTemplatesTotal ?? 0],
          ['Planning templates', data.planningTemplatesTotal ?? 0], ['Planning room V2 objects', data.roomV2Objects ?? 0],
        ].map(([label, value]) => <div key={String(label)} className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted">{String(label)}</p><p className="text-2xl font-semibold">{text(value)}</p></div>)}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Original artwork by category</h2>
          {Object.entries(artwork).map(([k, v]) => <p key={k} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{k.replaceAll('_', ' ')}</span><span>{v}</span></p>)}
        </div>
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Published templates by category</h2>
          {Object.entries(templates).map(([k, v]) => <p key={k} className="flex justify-between border-b border-line py-1 text-sm last:border-0"><span>{k.replaceAll('_', ' ')}</span><span>{v}</span></p>)}
        </div>
      </div>
      <p className="rounded-xl bg-surface p-4 text-xs text-muted">{text(data.privacy)}</p>
    </div>
  );
}

export function LifeStudio() {
  const admin = useAdmin();
  const canManage = admin.permissions.includes('catalog.manage');
  const templates = useLoad<{ items: Item[] }>('/admin/life/templates?limit=200');
  const artwork = useLoad<{ items: Item[]; counts: Array<{ category: string; status: string; n: number }> }>('/admin/life/artwork?limit=400');
  const taxonomy = useLoad<{ shoppingCategories: Item[]; productDictionary: Item[]; settings: Array<{ key: string; value: unknown }> }>('/admin/life/taxonomy');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [key, setKey] = useState('studio:sample-template');
  const [category, setCategory] = useState('routine');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [provenance, setProvenance] = useState('Original NOOR Together procedural artwork (Our Life)');
  const [license, setLicense] = useState('NOOR Together original work license v1');
  const [payload, setPayload] = useState('{}');
  const [term, setTerm] = useState('');
  const [termCategory, setTermCategory] = useState('pantry');
  const [busy, setBusy] = useState(false);

  const saveTemplate = async () => {
    setBusy(true); setError(''); setMessage(null);
    try {
      let parsedPayload: Record<string, unknown> = {};
      try { parsedPayload = JSON.parse(payload) as Record<string, unknown>; } catch { throw new Error('Payload must be valid JSON'); }
      await api.request('POST', '/admin/life/templates', { key, category, title, description, provenance, license, payload: parsedPayload, status: 'draft' });
      setMessage(`Saved draft ${key}.`); templates.load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); }
    setBusy(false);
  };
  const changeStatus = async (templateKey: string, status: string) => {
    setError(''); setMessage(null);
    try { await api.request('POST', `/admin/life/templates/${encodeURIComponent(templateKey)}/status`, { status, note: `Status ${status} in admin console` }); setMessage(`${templateKey} → ${status}`); templates.load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Update failed'); }
  };
  const rollback = async (templateKey: string) => {
    const version = Number(prompt('Rollback to version number:') ?? '');
    if (!version) return;
    try { await api.request('POST', `/admin/life/templates/${encodeURIComponent(templateKey)}/rollback`, { version }); setMessage(`${templateKey} rolled back to v${version} as a new draft`); templates.load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Rollback failed'); }
  };
  const setArtworkStatus = async (id: string, status: string) => {
    try { await api.request('POST', `/admin/life/artwork/${encodeURIComponent(id)}/status`, { status }); artwork.load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Artwork update failed'); }
  };
  const addTerm = async () => {
    try { await api.request('POST', '/admin/life/product-dictionary', { term, category: termCategory }); setTerm(''); setMessage('Dictionary term saved.'); taxonomy.load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Dictionary save failed'); }
  };

  return (
    <div className="flex flex-col gap-6">
      <Notice error={error} message={message} />
      {!canManage ? <p className="rounded-xl bg-surface p-4 text-sm">Read-only: your role can view catalogs but not publish or change content.</p> : null}
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="mb-2 font-semibold">Template editor</h2>
        <p className="mb-3 text-xs text-muted">Draft, preview payload, publish, archive and rollback with version snapshots and audit logs. Private couple records are never accessible here.</p>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="text-xs">Key<input value={key} onChange={(e) => setKey(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
          <label className="text-xs">Category<input value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
          <label className="text-xs">Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
          <label className="text-xs">Description<input value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
          <label className="text-xs">Provenance<input value={provenance} onChange={(e) => setProvenance(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
          <label className="text-xs">License<input value={license} onChange={(e) => setLicense(e.target.value)} className="mt-1 w-full rounded-lg border border-line p-2" /></label>
        </div>
        <label className="mt-2 block text-xs">Payload JSON<textarea value={payload} onChange={(e) => setPayload(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-line p-2 font-mono text-xs" /></label>
        <button disabled={!canManage || busy || !title} onClick={() => void saveTemplate()} className="mt-3 rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50">{busy ? 'Saving…' : 'Save draft'}</button>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Templates ({templates.data?.items.length ?? 0})</h2>
        {templates.error ? <Notice error={templates.error} onRetry={templates.load} /> : null}
        <div className="overflow-x-auto rounded-xl bg-surface">
          <table className="w-full text-left text-sm">
            <thead><tr>{['key', 'category', 'title', 'status', 'version', 'updated at'].map((h) => <th key={h} className="border-b border-line p-3 capitalize">{h}</th>)}<th className="border-b border-line p-3">Actions</th></tr></thead>
            <tbody>
              {(templates.data?.items ?? []).map((item) => (
                <tr key={String(item.key)} className="border-b border-line last:border-0">
                  <td className="p-3 font-mono text-xs">{text(item.key)}</td><td className="p-3">{text(item.category)}</td><td className="p-3">{text(item.title)}</td>
                  <td className="p-3">{text(item.status)}</td><td className="p-3">{text(item.version)}</td><td className="p-3">{item.updated_at ? new Date(Number(item.updated_at)).toLocaleString() : '—'}</td>
                  <td className="p-3"><div className="flex flex-wrap gap-1">
                    {['published', 'draft', 'archived'].map((s) => <button key={s} disabled={!canManage || item.status === s} onClick={() => void changeStatus(String(item.key), s)} className="rounded-full border border-line px-2 py-1 text-xs disabled:opacity-40">{s}</button>)}
                    <button disabled={!canManage} onClick={() => void rollback(String(item.key))} className="rounded-full border border-line px-2 py-1 text-xs disabled:opacity-40">rollback</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section>
        <h2 className="mb-2 font-semibold">Original artwork metadata ({artwork.data?.items.length ?? 0})</h2>
        <div className="mb-2 flex flex-wrap gap-2">{(artwork.data?.counts ?? []).map((c) => <span key={`${c.category}-${c.status}`} className="rounded-full bg-surface px-3 py-1 text-xs">{c.category} · {c.status}: {c.n}</span>)}</div>
        <div className="grid max-h-96 gap-2 overflow-y-auto rounded-xl bg-surface p-3 md:grid-cols-2">
          {(artwork.data?.items ?? []).map((a) => (
            <div key={String(a.id)} className="flex items-center justify-between gap-2 rounded-lg border border-line p-2 text-xs">
              <div><p className="font-semibold">{text(a.name)}</p><p className="text-muted">{text(a.category)} · {text(a.status)} · {text(a.license)}</p></div>
              <div className="flex gap-1">
                <button disabled={!canManage} onClick={() => void setArtworkStatus(String(a.id), 'published')} className="rounded-full border border-line px-2 py-1 disabled:opacity-40">Publish</button>
                <button disabled={!canManage} onClick={() => void setArtworkStatus(String(a.id), 'archived')} className="rounded-full border border-line px-2 py-1 disabled:opacity-40">Archive</button>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="rounded-2xl bg-surface p-4">
        <h2 className="mb-2 font-semibold">Product dictionary & taxonomy</h2>
        <div className="mb-3 flex flex-wrap gap-2">{(taxonomy.data?.shoppingCategories ?? []).map((c) => <span key={String(c.key)} className="rounded-full border border-line px-3 py-1 text-xs">{text(c.label)}</span>)}</div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs">New deterministic term<input value={term} onChange={(e) => setTerm(e.target.value)} className="mt-1 rounded-lg border border-line p-2" /></label>
          <label className="text-xs">Category<select value={termCategory} onChange={(e) => setTermCategory(e.target.value)} className="mt-1 rounded-lg border border-line p-2">{(taxonomy.data?.shoppingCategories ?? []).map((c) => <option key={String(c.key)} value={String(c.key)}>{text(c.label)}</option>)}</select></label>
          <button disabled={!canManage || !term.trim()} onClick={() => void addTerm()} className="rounded-full bg-forest px-4 py-2 text-sm font-semibold text-surface disabled:opacity-50">Add term</button>
        </div>
        <p className="mt-2 text-xs text-muted">{taxonomy.data?.productDictionary.length ?? 0} terms loaded. Seasonal content and template localization can be stored in Content settings via the API (`PUT /admin/life/settings/:key`).</p>
      </section>
    </div>
  );
}


/* ---------------------------------------------------------------- Phase 8.1 Intelligent Life studio ------ */
export function LifeIntelligentStudio() {
  const admin = useAdmin();
  const canManage = admin.permissions.includes('catalog.manage');
  const overview = useLoad<Record<string, unknown>>('/admin/life/overview');
  const registry = useLoad<{ triggers: Array<{ key: string; title: string }>; actions: Array<{ type: string; title: string }>; notice: string }>('/admin/life/registry');
  const autoTemplates = useLoad<{ items: Item[] }>('/admin/life/automation-templates?limit=200');
  const planningTemplates = useLoad<{ items: Item[] }>('/admin/life/planning-templates?limit=100');
  const ingredients = useLoad<{ items: Item[]; conversions: Item[] }>('/admin/life/ingredients');
  const calculators = useLoad<{ items: Item[] }>('/admin/life/calculators');
  const routines = useLoad<{ items: Item[] }>('/admin/life/routine-templates');
  const projectTemplates = useLoad<{ items: Item[] }>('/admin/life/project-templates');
  const celebrationTemplates = useLoad<{ items: Item[] }>('/admin/life/celebration-templates');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [triggerType, setTriggerType] = useState('task_created');
  const [actionType, setActionType] = useState('add_to_activity_inbox');
  const [validationResult, setValidationResult] = useState<Record<string, unknown> | null>(null);
  const [ingredientName, setIngredientName] = useState('');
  const [ingredientCategory, setIngredientCategory] = useState('produce');
  const [ingredientUnit, setIngredientUnit] = useState('g');
  const [templateKey, setTemplateKey] = useState('');
  const [rollbackVersion, setRollbackVersion] = useState('1');

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true); setError(''); setMessage(null);
    try { await action(); setMessage(done); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const validate = () => run(async () => {
    const result = await api.request<Record<string, unknown>>('POST', '/admin/life/automation/validate', {
      trigger: { type: triggerType, config: {} },
      actions: [{ type: actionType, config: {} }],
    });
    setValidationResult(result);
  }, 'Automation definition validated using synthetic owner context.');
  const saveIngredient = () => run(async () => {
    await api.request('POST', '/admin/life/ingredients', { name: ingredientName.trim(), category: ingredientCategory.trim(), defaultUnit: ingredientUnit.trim() || undefined });
    setIngredientName(''); ingredients.load();
  }, 'Ingredient dictionary entry saved.');
  const setPlanningStatus = (key: string, status: string) => run(async () => {
    await api.request('POST', `/admin/life/planning-templates/${encodeURIComponent(key)}/status`, { status, note: `Status ${status} in admin console` });
    planningTemplates.load();
  }, `${key} → ${status}`);
  const rollbackPlanning = (key: string) => run(async () => {
    await api.request('POST', `/admin/life/planning-templates/${encodeURIComponent(key)}/rollback`, { version: Number(rollbackVersion) });
    planningTemplates.load();
  }, `${key} rolled back to v${rollbackVersion} as a new draft`);
  const setAutoStatus = (key: string, status: string) => run(async () => {
    await api.request('POST', `/admin/life/automation-templates/${encodeURIComponent(key)}/status`, { status, note: `Status ${status} in admin console` });
    autoTemplates.load();
  }, `${key} → ${status}`);
  const setCalculatorStatus = (key: string, status: string) => run(async () => {
    await api.request('PUT', `/admin/life/calculators/${encodeURIComponent(key)}`, { status });
    calculators.load();
  }, `${key} → ${status}`);

  return (
    <div className="flex flex-col gap-6">
      <Notice error={error} message={message} />
      {overview.data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ['Intelligent artwork', overview.data.intelligentArtworkTotal], ['Automation templates', overview.data.automationTemplatesTotal],
            ['Planning templates', overview.data.planningTemplatesTotal], ['Triggers / actions', `${text(overview.data.triggersTotal ?? 0)} / ${text(overview.data.actionsTotal ?? 0)}`],
            ['Project templates', overview.data.projectTemplatesTotal], ['Celebration templates', overview.data.celebrationTemplatesTotal],
            ['Ingredients', overview.data.ingredientDictionaryTotal], ['Calculators', overview.data.financialCalculatorsTotal],
          ].map(([label, value]) => <div key={String(label)} className="rounded-2xl bg-surface p-4"><p className="text-xs text-muted">{String(label)}</p><p className="text-2xl font-semibold">{text(value ?? 0)}</p></div>)}
        </div>
      ) : null}
      <p className="rounded-xl bg-surface p-4 text-xs text-muted">Catalog and registry administration only. Private couple automations, budgets, projects, celebrations, health or family records are never accessible here.</p>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Validate automation definition</h2>
          <p className="mb-3 text-xs text-muted">Runs bound, permission and trigger/action compatibility checks with synthetic owner context. No rule is created and no couple data is read.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-xs text-muted">Trigger<select value={triggerType} onChange={(e) => setTriggerType(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-surface p-2 text-sm">{registry.data?.triggers.map((t) => <option key={t.key} value={t.key}>{t.title} ({t.key})</option>) ?? <option value="task_created">Task created</option>}</select></label>
            <label className="text-xs text-muted">Action<select value={actionType} onChange={(e) => setActionType(e.target.value)} className="mt-1 w-full rounded-lg border border-line bg-surface p-2 text-sm">{registry.data?.actions.map((a) => <option key={a.type} value={a.type}>{a.title} ({a.type})</option>) ?? <option value="add_to_activity_inbox">Activity inbox</option>}</select></label>
          </div>
          <button onClick={() => void validate()} disabled={busy} className="mt-3 rounded-xl bg-primary px-3 py-2 text-sm text-white disabled:opacity-50">Validate definition</button>
          {validationResult ? <pre className="mt-3 max-h-48 overflow-auto rounded-xl bg-canvas p-3 text-xs">{JSON.stringify(validationResult, null, 2)}</pre> : null}
          <p className="mt-2 text-xs text-muted">{registry.data?.notice ?? ''}</p>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Ingredient dictionary</h2>
          <div className="grid gap-2 sm:grid-cols-3">
            <input aria-label="Ingredient name" placeholder="Name" value={ingredientName} onChange={(e) => setIngredientName(e.target.value)} className="rounded-lg border border-line bg-surface p-2 text-sm" />
            <input aria-label="Ingredient category" placeholder="Category" value={ingredientCategory} onChange={(e) => setIngredientCategory(e.target.value)} className="rounded-lg border border-line bg-surface p-2 text-sm" />
            <input aria-label="Default unit" placeholder="Default unit" value={ingredientUnit} onChange={(e) => setIngredientUnit(e.target.value)} className="rounded-lg border border-line bg-surface p-2 text-sm" />
          </div>
          <button disabled={busy || !canManage || !ingredientName.trim()} onClick={() => void saveIngredient()} className="mt-3 rounded-xl bg-primary px-3 py-2 text-sm text-white disabled:opacity-50">Save ingredient</button>
          <p className="mt-2 text-xs text-muted">{ingredients.data?.items.length ?? 0} ingredients · {ingredients.data?.conversions.length ?? 0} unit conversions. Unit dimensions and rounding are deterministic in code.</p>
          <div className="mt-2 max-h-40 overflow-auto text-xs">
            {(ingredients.data?.items ?? []).slice(0, 40).map((i) => <p key={String(i.id)} className="flex justify-between border-b border-line py-1 last:border-0"><span>{text(i.name)}</span><span className="text-muted">{text(i.category)} · {text(i.default_unit)}</span></p>)}
          </div>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Automation templates</h2>
          <p className="mb-2 text-xs text-muted">{autoTemplates.data?.items.length ?? 0} templates with validation, provenance, versions and status controls. Couple rules remain private.</p>
          <div className="max-h-64 overflow-auto text-xs">
            {(autoTemplates.data?.items ?? []).map((t) => (
              <div key={String(t.key)} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span><span className="font-medium">{text(t.title)}</span> <span className="text-muted">· {text(t.category)} · v{text(t.version)} · {text(t.status)}</span></span>
                <span className="flex gap-1">
                  <button disabled={busy || !canManage} onClick={() => void setAutoStatus(String(t.key), 'published')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Publish</button>
                  <button disabled={busy || !canManage} onClick={() => void setAutoStatus(String(t.key), 'archived')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Archive</button>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Planning templates</h2>
          <p className="mb-2 text-xs text-muted">{planningTemplates.data?.items.length ?? 0} templates. Version snapshots are created on save, status and rollback.</p>
          <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
            <input aria-label="Template key for rollback" placeholder="Template key" value={templateKey} onChange={(e) => setTemplateKey(e.target.value)} className="rounded-lg border border-line bg-surface p-2" />
            <input aria-label="Rollback version" placeholder="Version" value={rollbackVersion} onChange={(e) => setRollbackVersion(e.target.value)} className="w-24 rounded-lg border border-line bg-surface p-2" />
            <button disabled={busy || !canManage || !templateKey.trim()} onClick={() => void rollbackPlanning(templateKey.trim())} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Rollback as draft</button>
          </div>
          <div className="max-h-64 overflow-auto text-xs">
            {(planningTemplates.data?.items ?? []).map((t) => (
              <div key={String(t.key)} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span><span className="font-medium">{text(t.title)}</span> <span className="text-muted">· {text(t.category)} · v{text(t.version)} · {text(t.status)}</span></span>
                <span className="flex gap-1">
                  <button disabled={busy || !canManage} onClick={() => void setPlanningStatus(String(t.key), 'published')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Publish</button>
                  <button disabled={busy || !canManage} onClick={() => void setPlanningStatus(String(t.key), 'archived')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Archive</button>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Financial calculators</h2>
          <p className="mb-2 text-xs text-muted">Educational calculators only. No products, offers, rates or financial advice are provided.</p>
          <div className="max-h-64 overflow-auto text-xs">
            {(calculators.data?.items ?? []).map((cDef) => (
              <div key={String(cDef.key)} className="flex items-center justify-between gap-2 border-b border-line py-2 last:border-0">
                <span><span className="font-medium">{text(cDef.title)}</span> <span className="text-muted">· {text(cDef.key)} · {text(cDef.status)}</span></span>
                <span className="flex gap-1">
                  <button disabled={busy || !canManage} onClick={() => void setCalculatorStatus(String(cDef.key), 'published')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Publish</button>
                  <button disabled={busy || !canManage} onClick={() => void setCalculatorStatus(String(cDef.key), 'archived')} className="rounded-lg border border-line px-2 py-1 disabled:opacity-50">Archive</button>
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-surface p-4">
          <h2 className="mb-2 font-semibold">Routines, projects & celebrations</h2>
          <p className="text-xs text-muted">Autopilot routines: {routines.data?.items.length ?? 0} · Project templates: {projectTemplates.data?.items.length ?? 0} · Celebration templates: {celebrationTemplates.data?.items.length ?? 0}</p>
          <div className="mt-2 max-h-48 overflow-auto text-xs">
            {(projectTemplates.data?.items ?? []).map((t) => <p key={String(t.key)} className="flex justify-between border-b border-line py-1 last:border-0"><span>{text(t.title)}</span><span className="text-muted">{text(t.category)} · v{text(t.version)} · {text(t.status)}</span></p>)}
            {(celebrationTemplates.data?.items ?? []).map((t) => <p key={String(t.key)} className="flex justify-between border-b border-line py-1 last:border-0"><span>{text(t.title)}</span><span className="text-muted">{text(t.type)} · v{text(t.version)} · {text(t.status)}</span></p>)}
          </div>
        </div>
      </div>
    </div>
  );
}
