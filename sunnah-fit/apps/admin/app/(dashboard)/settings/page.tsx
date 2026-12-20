import { ADMIN_ROLE_LABELS, ADMIN_ROLE_PERMISSIONS, ADMIN_ROLES } from '@sunnahfit/config';
import { getAdminSession } from '@/lib/auth';
import { AccessDenied, DemoNotice, KeyValue, PageHeader, Pill, SectionCard } from '@/components/ui';
import { hasAdminPermission } from '@sunnahfit/config';

export const metadata = { title: 'Settings' };

export default async function AdminSettingsPage() {
  const session = await getAdminSession();
  if (!session || !hasAdminPermission(session.role, 'settings:read')) {
    return <AccessDenied permission="settings:read" />;
  }
  const isProduction = process.env.NODE_ENV === 'production';
  return (
    <>
      <PageHeader title="Settings" description="Admin environment, role-based access architecture and Phase 1 configuration overview." />
      <DemoNotice>Settings are server-rendered from environment and code configuration. No client-side flag can elevate a role or expose admin pages in production.</DemoNotice>
      <div className="grid gap-4 xl:grid-cols-[1fr_1.3fr]">
        <div className="space-y-4">
          <SectionCard title="Environment">
            <KeyValue label="Node environment" value={isProduction ? 'production' : 'development'} />
            <KeyValue label="Admin demo mode" value={process.env.ADMIN_DEMO_MODE === 'false' ? 'disabled' : isProduction ? 'disabled in production' : 'enabled locally'} />
            <KeyValue label="Session secret configured" value={(process.env.ADMIN_SESSION_SECRET?.length ?? 0) >= 16 ? 'Yes' : isProduction ? 'No — access blocked' : 'Local fallback'} />
            <KeyValue label="Admin password configured" value={process.env.ADMIN_DEMO_PASSWORD ? 'Yes' : isProduction ? 'No — login blocked' : 'Local default'} />
            <KeyValue label="Signed-in role" value={ADMIN_ROLE_LABELS[session.role]} />
            <KeyValue label="Signed-in account" value={session.email} />
            <KeyValue label="Data source" value="Demonstration fixtures only" />
          </SectionCard>
          <SectionCard title="Production access checklist">
            <ul className="space-y-2.5 text-xs leading-relaxed text-secondary">
              {[
                'Set a long random ADMIN_SESSION_SECRET (32+ characters).',
                'Set ADMIN_DEMO_PASSWORD and leave ADMIN_DEMO_MODE unset or false.',
                'Terminate TLS at the edge and keep the admin host off public DNS or behind an identity-aware proxy.',
                'Replace demonstration fixtures with authenticated server-side queries and append-only audit logs.',
                'Never place health data, AI keys, database credentials or subscription secrets in client bundles.',
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  {item}
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
        <SectionCard title="Role-based access architecture" subtitle="Permissions are enforced on the server for every page">
          <div className="space-y-3">
            {ADMIN_ROLES.map((role) => (
              <div key={role} className="rounded-xl border border-line bg-surface2/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{ADMIN_ROLE_LABELS[role]}</p>
                  <Pill tone={role === session.role ? 'success' : 'neutral'}>{ADMIN_ROLE_PERMISSIONS[role].length} permissions</Pill>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {ADMIN_ROLE_PERMISSIONS[role].map((permission) => (
                    <span key={permission} className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-muted">
                      {permission}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </>
  );
}
