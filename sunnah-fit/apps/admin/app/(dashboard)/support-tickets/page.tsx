import { ADMIN_DEMO_SUPPORT_TICKETS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Support tickets' };

export default async function SupportTicketsPage() {
  const session = await requireAdmin('support:read');
  if (!session) return <AccessDenied permission="support:read" />;
  return (
    <>
      <PageHeader title="Support tickets" description="Fictional support queue for the Phase 1 admin foundation." />
      <DemoNotice>Support tickets are demonstration rows. A production helpdesk integration and authenticated user support history are planned for a later phase.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="support-tickets"
          rows={ADMIN_DEMO_SUPPORT_TICKETS}
          searchKeys={['id', 'user', 'subject', 'priority', 'status']}
          pageSize={8}
          filters={[
            { key: 'priority', label: 'Priorities', options: ['Low', 'Medium', 'High'].map((value) => ({ label: value, value })) },
            { key: 'status', label: 'Statuses', options: ['Open', 'In progress', 'Resolved'].map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'id', header: 'Ticket', className: 'font-mono text-[11px]' },
            { key: 'subject', header: 'Subject', render: (row) => <span className="font-medium text-ink">{String(row.subject)}</span> },
            { key: 'user', header: 'User' },
            { key: 'priority', header: 'Priority', render: (row) => <Pill tone={row.priority === 'High' ? 'danger' : row.priority === 'Medium' ? 'warning' : 'neutral'}>{String(row.priority)}</Pill> },
            { key: 'status', header: 'Status', render: (row) => <Pill tone={row.status === 'Resolved' ? 'success' : row.status === 'Open' ? 'info' : 'warning'}>{String(row.status)}</Pill> },
            { key: 'updatedAt', header: 'Updated' },
          ]}
        />
      </SectionCard>
    </>
  );
}
