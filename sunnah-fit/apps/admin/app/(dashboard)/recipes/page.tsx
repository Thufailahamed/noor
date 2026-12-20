import { ADMIN_DEMO_RECIPES } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Recipes' };

export default async function RecipesPage() {
  const session = await requireAdmin('nutrition:read');
  if (!session) return <AccessDenied permission="nutrition:read" />;
  return (
    <>
      <PageHeader title="Recipes" description="Seed recipes and user-created recipe placeholders for the Phase 1 nutrition foundation." />
      <DemoNotice>Recipes are demonstration content. The mobile recipe builder is planned for Phase 2; no user-generated recipes are public in Phase 1.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="recipes"
          rows={ADMIN_DEMO_RECIPES}
          searchKeys={['name', 'owner', 'status']}
          pageSize={8}
          filters={[
            { key: 'status', label: 'Statuses', options: [{ label: 'demonstration', value: 'demonstration' }, { label: 'estimated', value: 'estimated' }] },
          ]}
          columns={[
            { key: 'id', header: 'ID', className: 'font-mono text-[11px]' },
            { key: 'name', header: 'Recipe', render: (row) => <span className="font-medium text-ink">{String(row.name)}</span> },
            { key: 'servings', header: 'Servings' },
            { key: 'calories', header: 'kcal / serving' },
            { key: 'proteinG', header: 'Protein / serving' },
            { key: 'owner', header: 'Owner' },
            { key: 'status', header: 'Status', render: (row) => <Pill tone="neutral">{String(row.status)}</Pill> },
          ]}
        />
      </SectionCard>
    </>
  );
}
