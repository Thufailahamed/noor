import { ADMIN_DEMO_FOODS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Foods' };

export default async function FoodsPage() {
  const session = await requireAdmin('nutrition:read');
  if (!session) return <AccessDenied permission="nutrition:read" />;
  const categories = Array.from(new Set(ADMIN_DEMO_FOODS.map((food) => food.category)));
  const cuisines = Array.from(new Set(ADMIN_DEMO_FOODS.map((food) => food.cuisine)));

  return (
    <>
      <PageHeader title="Foods" description="Searchable demonstration food catalogue used by the mobile and API seeds." />
      <DemoNotice>All foods below are estimated demonstration records. Serving nutrition is calculated from per-100g values for transparency.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="foods"
          rows={ADMIN_DEMO_FOODS}
          searchKeys={['name', 'category', 'cuisine', 'tags']}
          pageSize={10}
          filters={[
            { key: 'category', label: 'Categories', options: categories.map((value) => ({ label: value, value })) },
            { key: 'cuisine', label: 'Cuisines', options: cuisines.map((value) => ({ label: value, value })) },
            { key: 'status', label: 'Statuses', options: [{ label: 'demonstration', value: 'demonstration' }, { label: 'estimated', value: 'estimated' }, { label: 'verified', value: 'verified' }] },
          ]}
          columns={[
            { key: 'name', header: 'Food', render: (row) => <span className="font-medium text-ink">{String(row.name)}</span> },
            { key: 'category', header: 'Category' },
            { key: 'cuisine', header: 'Cuisine' },
            { key: 'serving', header: 'Serving' },
            { key: 'calories', header: 'kcal' },
            { key: 'proteinG', header: 'Protein' },
            { key: 'halal', header: 'Halal', render: (row) => <Pill tone="success">{String(row.halal)}</Pill> },
            { key: 'status', header: 'Verification', render: (row) => <Pill tone={row.status === 'verified' ? 'success' : 'neutral'}>{String(row.status)}</Pill> },
          ]}
        />
      </SectionCard>
    </>
  );
}
