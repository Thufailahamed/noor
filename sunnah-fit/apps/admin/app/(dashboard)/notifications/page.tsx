import { ADMIN_DEMO_NOTIFICATIONS, ADMIN_DEMO_NOTIFICATION_TEMPLATES } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const session = await requireAdmin('notifications:read');
  if (!session) return <AccessDenied permission="notifications:read" />;
  return (
    <>
      <PageHeader title="Notifications" description="Sample notification records and planned reminder templates." />
      <DemoNotice>No push or email delivery provider is connected in Phase 1. Notification permission is requested on mobile only when the user explicitly enables notifications.</DemoNotice>
      <SectionCard title="Sample notifications" padded={false} className="mb-5">
        <DemoTable
          tableId="notifications"
          rows={ADMIN_DEMO_NOTIFICATIONS}
          searchKeys={['title', 'category', 'status']}
          pageSize={8}
          filters={[{ key: 'category', label: 'Categories', options: Array.from(new Set(ADMIN_DEMO_NOTIFICATIONS.map((item) => item.category))).map((value) => ({ label: value, value })) }]}
          columns={[
            { key: 'title', header: 'Title', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'category', header: 'Category', render: (row) => <Pill tone="neutral">{String(row.category)}</Pill> },
            { key: 'audience', header: 'Audience' },
            { key: 'status', header: 'Status', render: (row) => <Pill tone={row.status === 'Unread' ? 'info' : 'neutral'}>{String(row.status)}</Pill> },
            { key: 'channel', header: 'Channel' },
          ]}
        />
      </SectionCard>
      <SectionCard title="Planned reminder templates" padded={false}>
        <DemoTable
          tableId="notification-templates"
          rows={ADMIN_DEMO_NOTIFICATION_TEMPLATES}
          searchKeys={['name', 'trigger', 'status', 'channel']}
          pageSize={8}
          columns={[
            { key: 'name', header: 'Template', render: (row) => <span className="font-medium text-ink">{String(row.name)}</span> },
            { key: 'trigger', header: 'Trigger' },
            { key: 'status', header: 'Status', render: (row) => <Pill tone={String(row.status).includes('Planned') || String(row.status).includes('Draft') ? 'warning' : 'success'}>{String(row.status)}</Pill> },
            { key: 'channel', header: 'Channel' },
          ]}
        />
      </SectionCard>
    </>
  );
}
