'use client';

import { useState, type FormEvent, type ReactNode } from 'react';

interface Entry { id: string; title: string; state: string }
interface Catalog {
  themes: Entry[];
  topics: Entry[];
  recitations: { reciter: number; surah: number; licenseId: string }[];
  translations: { translationKey: string; sha256: string; licenseId: string }[];
  reviewer: boolean;
}
const steps: Record<string, string> = { draft: 'review', review: 'approved', approved: 'published', published: 'archived' };
const labels: Record<string, string> = { review: 'Send for review', approved: 'Approve', published: 'Publish', archived: 'Archive' };

export function ImmersiveEditor({ origin }: { origin: string }) {
  const [token, setToken] = useState('');
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [payload, setPayload] = useState('');
  const [section, setSection] = useState('topics');

  async function api(path: string, access: string, data?: unknown): Promise<Response> {
    const response = await fetch(`${origin}/api/v1${path}`, {
      method: data === undefined ? 'GET' : 'POST',
      headers: {
        ...(access ? { authorization: `Bearer ${access}` } : {}),
        ...(data === undefined ? {} : { 'content-type': 'application/json' }),
      },
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: 'no-store',
    });
    if (!response.ok) {
      const json = await response.json().catch(() => null) as { error?: { message?: string } } | null;
      throw new Error(json?.error?.message ?? 'The request failed.');
    }
    return response;
  }
  async function reload(access: string) {
    const result = await api('/immersive/editor', access);
    setCatalog(await result.json() as Catalog);
  }
  const perform = async (work: () => Promise<void>, success: string) => {
    setBusy(true);
    setStatus('');
    try { await work(); setStatus(success); }
    catch (error) { setStatus(error instanceof Error ? error.message : 'The request failed.'); }
    finally { setBusy(false); }
  };
  const signIn = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const form = event.currentTarget;
    void perform(async () => {
      const response = await api('/auth/login', '', { email: fields.get('email'), password: fields.get('password') });
      const result = await response.json() as { tokens: { accessToken: string } };
      form.reset();
      await reload(result.tokens.accessToken);
      setToken(result.tokens.accessToken);
    }, 'Signed in.');
  };
  const changeState = (kind: string, id: string, to: string) => {
    const evidence = to === 'approved' && kind === 'topics' ? window.prompt('Scholarly review evidence')?.trim() : undefined;
    if (to === 'approved' && kind === 'topics' && !evidence) return;
    void perform(async () => {
      await api(`/immersive/editor/${kind}/${id}/state`, token, { state: to, evidence });
      await reload(token);
    }, 'State updated.');
  };
  function revoke(label: string, input: object) {
    if (!window.confirm(`Revoke export permission for ${label}?`)) return;
    void perform(async () => {
      await api('/immersive/editor/studio-grants/revoke', token, input);
      await reload(token);
    }, 'Export permission revoked.');
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void perform(async () => {
      await api(`/immersive/editor/${section}`, token, JSON.parse(payload) as unknown);
      setPayload('');
      await reload(token);
    }, 'Record created.');
  };
  const list = (kind: string, entries: Entry[]): ReactNode => (
    <ul>
      {entries.map(({ id, title, state }) => {
        const to = steps[state];
        return (
          <li key={id} style={{ marginBottom: 10 }}>
            <strong>{title}</strong> <code>{state}</code>{' '}
            {to && (to === 'review' || catalog?.reviewer) ? <button type="button" disabled={busy}
              onClick={() => changeState(kind, id, to)}>{labels[to]}</button> : null}
          </li>
        );
      })}
    </ul>
  );

  return (
    <section aria-labelledby="immersive-editor">
      <h2 id="immersive-editor">Immersive content</h2>
      {catalog ? <>
        <button disabled={busy} type="button" onClick={() => {
          const access = token;
          setToken('');
          setCatalog(null);
          setStatus('');
          void api('/auth/logout', access, {}).catch(() => undefined);
        }}>Sign out</button>
        <h3>Themes</h3>{list('themes', catalog.themes)}
        <h3>Reviewed topics and journeys</h3>{list('topics', catalog.topics)}
        <h3>Studio export rights</h3>
        <ul>
          {catalog.recitations.map(({ reciter, surah, licenseId }) => <li key={`${reciter}:${surah}`}>
            Reciter {reciter}, Surah {surah} ({licenseId}){' '}
            {catalog.reviewer ? <button type="button" disabled={busy}
              onClick={() => revoke(`reciter ${reciter}, Surah ${surah}`, { kind: 'recitation', reciter, surah })}>Revoke</button> : null}
          </li>)}
          {catalog.translations.map(({ translationKey, sha256, licenseId }) => <li key={`${translationKey}:${sha256}`}>
            {translationKey} ({licenseId}){' '}
            {catalog.reviewer ? <button type="button" disabled={busy}
              onClick={() => revoke(translationKey, { kind: 'translation', translationKey, sha256 })}>Revoke</button> : null}
          </li>)}
        </ul>
        <form onSubmit={submit}>
          <label>Record type{' '}
            <select value={section} onChange={(event) => setSection(event.target.value)}>
              <option value="topics">Topic and passages</option>
              <option value="themes">Theme and R2 assets</option>
              {catalog.reviewer ? <>
                <option value="licenses">Verified asset license</option>
                <option value="studio-grants">Studio export grant</option>
              </> : null}
            </select>
          </label>
          <label style={{ display: 'block', marginTop: 8 }}>Record JSON
            <textarea value={payload} onChange={(event) => setPayload(event.target.value)} rows={10}
              required style={{ display: 'block', width: '100%', fontFamily: 'monospace' }} />
          </label>
          <button disabled={busy} type="submit">Create record</button>
        </form>
      </> : (
        <form onSubmit={signIn}>
          <p>Sign in with an account assigned an Immersive editorial role.</p>
          <label style={{ display: 'block' }}>Email <input autoComplete="username" type="email" name="email" required /></label>
          <label style={{ display: 'block', marginBlock: 8 }}>Password <input autoComplete="current-password" type="password" name="password" required /></label>
          <button disabled={busy} type="submit">Sign in</button>
        </form>
      )}
      <p role="status">{status}</p>
    </section>
  );
}
