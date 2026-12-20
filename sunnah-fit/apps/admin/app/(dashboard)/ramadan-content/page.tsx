import { ADMIN_DEMO_RAMADAN_CONTENT } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Ramadan content' };

export default async function RamadanContentPage() {
  const session = await requireAdmin('content:read');
  if (!session) return <AccessDenied permission="content:read" />;
  return (
    <>
      <PageHeader title="Ramadan content" description="Ramadan programs, meal frameworks and editorial content status." />
      <DemoNotice>
        Prayer times, Hijri dates and fasting information in Phase 1 are clearly marked sample data. Sunnah Fit does not issue religious rulings. Rest days are never penalised, and no points are awarded for worship.
      </DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="ramadan-content"
          rows={ADMIN_DEMO_RAMADAN_CONTENT}
          searchKeys={['title', 'type', 'status', 'note']}
          pageSize={8}
          filters={[{ key: 'type', label: 'Types', options: Array.from(new Set(ADMIN_DEMO_RAMADAN_CONTENT.map((item) => item.type))).map((value) => ({ label: value, value })) }]}
          columns={[
            { key: 'title', header: 'Content', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'type', header: 'Type', render: (row) => <Pill tone="gold">{String(row.type)}</Pill> },
            { key: 'duration', header: 'Duration' },
            { key: 'status', header: 'Status', render: (row) => <Pill tone={String(row.status).includes('Planned') ? 'warning' : 'success'}>{String(row.status)}</Pill> },
            { key: 'note', header: 'Editorial note' },
          ]}
        />
      </SectionCard>
    </>
  );
}
