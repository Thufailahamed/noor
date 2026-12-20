import { ADMIN_DEMO_AUDIT_LOGS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Audit logs' };

export default async function AuditLogsPage() {
  const session = await requireAdmin('audit:read');
  if (!session) return <AccessDenied permission="audit:read" />;
  return (
    <>
      <PageHeader title="Audit logs" description="Fictional administrative audit trail. Production writes append-only records for privileged actions." />
      <DemoNotice>Audit rows are demonstration data. Production audit logging must never include health values, tokens, photographs or sensitive request bodies.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="audit-logs"
          rows={ADMIN_DEMO_AUDIT_LOGS}
          searchKeys={['actor', 'action', 'resource', 'role']}
          pageSize={8}
          filters={[{ key: 'role', label: 'Roles', options: Array.from(new Set(ADMIN_DEMO_AUDIT_LOGS.map((item) => item.role))).map((value) => ({ label: value, value })) }]}
          columns={[
            { key: 'at', header: 'Timestamp' },
            { key: 'actor', header: 'Actor' },
            { key: 'role', header: 'Role', render: (row) => <Pill tone="neutral">{String(row.role)}</Pill> },
            { key: 'action', header: 'Action', className: 'font-mono text-[11px]' },
            { key: 'resource', header: 'Resource' },
          ]}
        />
      </SectionCard>
    </>
  );
}
