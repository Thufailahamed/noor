import { ADMIN_DEMO_USERS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';
import { Users, UserCheck, Crown, Activity } from 'lucide-react';

export const metadata = { title: 'Users' };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const session = await requireAdmin('users:read');
  if (!session) return <AccessDenied permission="users:read" />;
  const { q } = await searchParams;
  const active = ADMIN_DEMO_USERS.filter((user) => user.status === 'active').length;
  const premium = ADMIN_DEMO_USERS.filter((user) => user.plan !== 'free').length;

  return (
    <>
      <PageHeader title="Users" description="Fictional user directory for the Phase 1 admin foundation. No real personal or health data is present." />
      <DemoNotice>
        User rows are demonstration fixtures. Production user administration must keep health data out of list views, enforce least-privilege roles and write every access to audit logs.
      </DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Demo users" value={String(ADMIN_DEMO_USERS.length)} icon={Users} tone="brand" />
        <StatCard label="Active" value={String(active)} icon={UserCheck} />
        <StatCard label="Paid plans" value={String(premium)} icon={Crown} tone="gold" />
        <StatCard label="Avg workouts" value={(ADMIN_DEMO_USERS.reduce((sum, user) => sum + user.workouts, 0) / ADMIN_DEMO_USERS.length).toFixed(1)} icon={Activity} />
      </div>
      <SectionCard padded={false}>
        <DemoTable
          tableId="users"
          rows={ADMIN_DEMO_USERS}
          initialQuery={q ?? ''}
          searchKeys={['name', 'email', 'country']}
          pageSize={8}
          filters={[
            { key: 'plan', label: 'Plans', options: ['free', 'monthly', 'annual', 'ramadan_pass'].map((value) => ({ label: value.replace('_', ' '), value })) },
            { key: 'status', label: 'Statuses', options: ['active', 'trial', 'churned'].map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'id', header: 'ID', className: 'font-mono text-[11px]' },
            {
              key: 'name',
              header: 'User',
              render: (row) => (
                <div>
                  <p className="font-medium text-ink">{String(row.name)}</p>
                  <p className="text-[11px] text-muted">{String(row.email)}</p>
                </div>
              ),
            },
            { key: 'country', header: 'Country' },
            { key: 'plan', header: 'Plan', render: (row) => <Pill tone={row.plan === 'free' ? 'neutral' : 'gold'}>{String(row.plan).replace('_', ' ')}</Pill> },
            {
              key: 'status',
              header: 'Status',
              render: (row) => <Pill tone={row.status === 'active' ? 'success' : row.status === 'trial' ? 'info' : 'warning'}>{String(row.status)}</Pill>,
            },
            { key: 'joinedAt', header: 'Joined' },
            { key: 'workouts', header: 'Workouts' },
          ]}
        />
      </SectionCard>
    </>
  );
}
