import { light, spacing } from '@noor/design-system';

import { ImmersiveEditor } from './immersive-editor';

export const dynamic = 'force-dynamic';

interface Health {
  ok: boolean;
  environment: string;
  contentConfigured: boolean;
}

async function health(): Promise<Health | null> {
  try {
    const response = await fetch(`${process.env.API_URL ?? 'http://localhost:8787'}/health`, { cache: 'no-store' });
    return response.ok ? ((await response.json()) as Health) : null;
  } catch {
    return null;
  }
}

export default async function Page() {
  const status = await health();
  const origin = process.env.API_URL?.replace(/\/+$/, '') ?? 'http://localhost:8787';
  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: spacing.xl }}>
      <h1 style={{ color: light.primary }}>NOOR Admin</h1>
      <ImmersiveEditor origin={origin} />
      <h2>API status</h2>
      {status ? (
        <ul>
          <li>Environment: {status.environment}</li>
          <li>Database: {status.ok ? 'reachable' : 'failing'}</li>
          <li>Quran content provider: {status.contentConfigured ? 'configured' : 'not configured'}</li>
        </ul>
      ) : (
        <p>The API is unreachable.</p>
      )}
    </main>
  );
}
