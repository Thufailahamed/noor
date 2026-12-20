'use client';
import crops from '../../mobile/src/scene/crops.json';
import {
  simulateWorld,
  routines,
  flowers,
  type Flower,
  economy,
  growth,
  dayMs,
  personalities,
} from '@noor-together/types';
import { useEffect, useState } from 'react';
import { api } from './api';
type Schedule = { name: string; starts: string | null; ends: string | null; version: number; status: string };
export function Garden() {
  const [flower, select] = useState<Flower>('Rose');
  const [water, add] = useState(0);
  const [days, advance] = useState(0),
    [frame, pose] = useState(8),
    [rows, set] = useState<Schedule[]>([]),
    [error, report] = useState('');
  function load() {
    api.request<{ items: Schedule[] }>('GET', '/admin/garden-events').then(
      (r) => set(r.items),
      (e) => report(e.message),
    );
  }
  useEffect(load, []);
  const stage = growth(
    {
      id: 'preview',
      flower,
      name: 'June',
      note: '',
      planted: 0,
      water,
      inside: true,
      jade: false,
      flowers: 0,
      date: '',
    },
    days * dayMs,
  );
  function art(n: number, garden = false) {
    const [x, y, width, height] = (
      garden ? crops.garden[flowers[flower].row * 4 + n] : n >= 12 ? crops.expressions[n - 12] : crops.snow[n]
    )! as [number, number, number, number];
    const file = garden ? 'garden-v1' : n >= 12 ? 'snow-care-v1' : 'bloom-v1';
    return (
      <div className="flex items-end justify-center rounded-xl bg-amber-50" style={{ height: 160, width: 160 }}>
        <div
          role="img"
          aria-label={'Frame ' + n}
          style={{
            width: width / 2,
            height: height / 2,
            backgroundImage: 'url(/' + file + '.png)',
            backgroundSize: '627px',
            backgroundPosition: -x / 2 + 'px ' + -y / 2 + 'px',
          }}
        />
      </div>
    );
  }
  return (
    <div className="grid gap-5 rounded-xl bg-surface p-6">
      <div className="flex flex-wrap gap-8">
        <label>
          {art(frame)}Persian · Frame {frame}
          <br />
          <input type="range" min="0" max="27" value={frame} onChange={(e) => pose(+e.target.value)} />
        </label>
        <label>
          {art(stage, true)}
          {flower} · Day {days}
          <br />
          <input type="range" min="0" max="6" step=".25" value={days} onChange={(e) => advance(+e.target.value)} />
        </label>
        <div className="grid gap-2">
          <label>
            Plant{' '}
            <select value={flower} onChange={(e) => select(e.target.value as Flower)}>
              {Object.keys(flowers).map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Water boosts · {water}
            <br />
            <input type="range" min="0" max={6} value={water} onChange={(e) => add(+e.target.value)} />
          </label>
        </div>
      </div>
      <h2>Shared coin forecast</h2>
      <p>One card per week, all eligible silk colors. Each cell shows remaining coins and level.</p>
      <div className="overflow-auto">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th>Routine</th>
              {[7, 30, 90, 180].map((d) => (
                <th key={d}>{d} days</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(Object.keys(routines) as (keyof typeof routines)[]).map((key) => (
              <tr key={key}>
                <th>{key}</th>
                {[7, 30, 90, 180].map((d) => {
                  const result = simulateWorld(d, key, true);
                  return (
                    <td key={d}>
                      {result.coins} · Lv {result.level}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{Object.keys(personalities).join(' · ')}</p>
      <p>
        Economy v{economy.version} · {economy.welcome} starter coins · {economy.daily} per daily activity ·{' '}
        {economy.ribbon} per ribbon
      </p>
      <h2>Garden calendar · Inclusive UTC dates</h2>
      {error && <p role="alert">{error}</p>}
      {rows.map((r) => (
        <form
          className="flex flex-wrap gap-3"
          key={r.name + r.version}
          onSubmit={async (e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            try {
              await api.request('PUT', '/admin/garden-events', {
                name: r.name,
                version: r.version,
                ...Object.fromEntries(data),
              });
              report('');
              load();
            } catch {
              report('Check your dates and reload if another editor saved changes.');
            }
          }}
        >
          <strong className="w-52">{r.name}</strong>
          <input required aria-label="First day" type="date" name="starts" defaultValue={r.starts ?? ''} />
          <input required aria-label="Last day" type="date" name="ends" defaultValue={r.ends ?? ''} />
          <select name="status" defaultValue={r.status}>
            <option>draft</option>
            <option>published</option>
            <option>retired</option>
          </select>
          <button className="rounded-xl border px-3">Save v{r.version + 1}</button>
        </form>
      ))}
    </div>
  );
}
