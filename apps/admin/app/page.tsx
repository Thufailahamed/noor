import { light, spacing } from '@noor/design-system';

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

/** No admin data is exposed until administrator authentication and roles exist (Phase 7). */
export default async function Page() {
  const status = await health();
  return (
    <main style={{ maxWidth: 640, margin: '0 auto', padding: spacing.xl }}>
      <h1 style={{ color: light.primary }}>NOOR Admin</h1>
      <p>Administration is not available yet. Administrator sign in and roles are not built.</p>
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
