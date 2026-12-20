'use client';
import { useEffect, useState } from 'react';
import { api } from './api';
type Draft = {
  id: string;
  name: string;
  category: string;
  collection: string;
  width: number;
  depth: number;
  rotatable: number;
  premium: number;
  status: string;
  hash: string;
};
const path = '/admin/furniture';
export function Studio() {
  const [rows, setRows] = useState<Draft[]>([]),
    [message, setMessage] = useState(''),
    [preview, setPreview] = useState(''),
    [flip, setFlip] = useState(false);
  const [w, width] = useState(2),
    [d, depth] = useState(2);
  const refresh = () => api.request<Draft[]>('GET', path).then(setRows);
  const fail = (e: Error) => setMessage(e.message);
  useEffect(() => {
    void refresh().catch(fail);
  }, []);
  const button = 'rounded-xl border border-line px-4 py-2';
  async function create(data: FormData) {
    try {
      const file = data.get('image') as File;
      if (file.size > 1048576) throw Error('Choose a PNG under 1 MiB.');
      const { hash } = await api.request<{ hash: string }>('POST', path + '/image', await file.arrayBuffer(), {
        headers: { 'content-type': 'image/png' },
      });
      await api.request('POST', path, {
        hash,
        name: data.get('name'),
        category: data.get('category'),
        collection: data.get('collection'),
        width: w,
        depth: d,
        rotatable: data.has('rotate'),
        premium: data.has('premium'),
      });
      setMessage('PNG header and dimensions checked. Draft saved for visual review.');
      await refresh();
    } catch (e) {
      fail(e as Error);
    }
  }
  return (
    <section className="mb-8 grid gap-4 rounded-xl bg-surface p-5">
      <h2 className="text-xl font-semibold">Collection previews</h2>
      <p>
        Publish artwork to the decoration store for viewing only. Each upload creates a separate version. Retire old
        versions after review.
      </p>
      <form action={create} className="flex flex-wrap items-center gap-3">
        {['name', 'collection', 'category'].map((k) => (
          <label key={k} className="grid capitalize">
            {k}
            <input name={k} className={button} required maxLength={60} />
          </label>
        ))}
        <label>
          Width{' '}
          <input className={button} type="number" min={1} max={10} value={w} onChange={(e) => width(+e.target.value)} />
        </label>
        <label>
          Depth{' '}
          <input className={button} type="number" min={1} max={10} value={d} onChange={(e) => depth(+e.target.value)} />
        </label>
        <label>
          <input type="checkbox" name="rotate" /> Mirror
        </label>
        <label>
          <input type="checkbox" name="premium" /> Premium
        </label>
        <input
          type="file"
          name="image"
          accept="image/png"
          required
          aria-label="Transparent PNG"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              const r = new FileReader();
              r.onload = () => setPreview(String(r.result));
              r.readAsDataURL(f);
            }
          }}
        />
        <button className={button}>Save draft</button>
      </form>
      <p role="status">{message}</p>
      {preview && (
        <div>
          <svg width="330" height="240" viewBox="0 0 330 240">
            <path d="M165 72l156 78-156 78L9 150Z" fill="#e2d6be" />
            <g transform="matrix(15.6 7.8 -15.6 7.8 165 72)">
              <rect
                x={5 - (flip ? d : w) / 2}
                y={5 - (flip ? w : d) / 2}
                width={flip ? d : w}
                height={flip ? w : d}
                fill="#819B84"
              />
            </g>
            <image
              href={preview}
              x="85"
              y="12"
              width="160"
              height="160"
              transform={flip ? 'translate(330 0) scale(-1 1)' : undefined}
            />
          </svg>
          <button className={button} onClick={() => setFlip(!flip)}>
            Mirror preview
          </button>
        </div>
      )}
      {rows.map((r) => (
        <div key={r.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3">
          <strong>{r.name}</strong>
          {r.collection} · {r.width} × {r.depth} · {r.status} · {r.hash.slice(0, 10)}
          <button
            className={button}
            onClick={() =>
              void api
                .request<{ uri: string }>('GET', path + '/' + r.id + '/image')
                .then((a) => {
                  setPreview(a.uri);
                  width(r.width);
                  depth(r.depth);
                  setFlip(false);
                })
                .catch(fail)
            }
          >
            Inspect
          </button>
          {['draft', 'published', 'retired']
            .filter((s) => s !== r.status)
            .map((status) => (
              <button
                key={status}
                className={button}
                onClick={() =>
                  void api
                    .request('PUT', path + '/' + r.id, { status })
                    .then(refresh)
                    .catch(fail)
                }
              >
                Set {status}
              </button>
            ))}
        </div>
      ))}
      <h2 className="text-xl font-semibold">Starter quantities for new homes</h2>
    </section>
  );
}
