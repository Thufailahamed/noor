import { ADMIN_DEMO_ACHIEVEMENTS, ADMIN_DEMO_CHALLENGES } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Challenges' };

export default async function ChallengesPage() {
  const session = await requireAdmin('challenges:read');
  if (!session) return <AccessDenied permission="challenges:read" />;
  return (
    <>
      <PageHeader title="Challenges" description="Daily missions, weekly and monthly challenges, Ramadan challenges and achievement badges." />
      <DemoNotice>
        Gamification encourages healthy behaviour only. No points are awarded for religious worship, there are no public rankings of religious activity, and nothing encourages extreme dieting or excessive exercise.
      </DemoNotice>
      <SectionCard title="Challenges" padded={false} className="mb-5">
        <DemoTable
          tableId="challenges"
          rows={ADMIN_DEMO_CHALLENGES}
          searchKeys={['title', 'cadence', 'category', 'status']}
          pageSize={8}
          filters={[
            { key: 'cadence', label: 'Cadences', options: Array.from(new Set(ADMIN_DEMO_CHALLENGES.map((item) => item.cadence))).map((value) => ({ label: value, value })) },
            { key: 'category', label: 'Categories', options: Array.from(new Set(ADMIN_DEMO_CHALLENGES.map((item) => item.category))).map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'title', header: 'Challenge', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'cadence', header: 'Cadence', render: (row) => <Pill tone={row.cadence === 'Ramadan' ? 'gold' : 'neutral'}>{String(row.cadence)}</Pill> },
            { key: 'target', header: 'Target' },
            { key: 'category', header: 'Category' },
            { key: 'status', header: 'Status' },
            { key: 'reward', header: 'Reward policy' },
          ]}
        />
      </SectionCard>
      <SectionCard title="Achievement badges" padded={false}>
        <DemoTable
          tableId="achievements"
          rows={ADMIN_DEMO_ACHIEVEMENTS}
          searchKeys={['title', 'category', 'description']}
          pageSize={8}
          columns={[
            { key: 'title', header: 'Badge', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'category', header: 'Category', render: (row) => <Pill tone="neutral">{String(row.category)}</Pill> },
            { key: 'threshold', header: 'Threshold' },
            { key: 'description', header: 'Description' },
          ]}
        />
      </SectionCard>
    </>
  );
}
