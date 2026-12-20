import { ADMIN_DEMO_MEAL_PROGRAMS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Meal programs' };

export default async function MealProgramsPage() {
  const session = await requireAdmin('nutrition:read');
  if (!session) return <AccessDenied permission="nutrition:read" />;
  return (
    <>
      <PageHeader title="Meal programs" description="Demonstration weekly and Ramadan meal-plan templates. Personalised meal planning arrives in Phase 2." />
      <DemoNotice>Meal programs are illustrative frameworks, not personalised nutrition prescriptions. No therapeutic diets or aggressive calorie deficits are authored here.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="meal-programs"
          rows={ADMIN_DEMO_MEAL_PROGRAMS}
          searchKeys={['name', 'type', 'status', 'owner']}
          pageSize={8}
          filters={[{ key: 'type', label: 'Types', options: [{ label: 'Ramadan', value: 'Ramadan' }, { label: 'Weekly', value: 'Weekly' }] }]}
          columns={[
            { key: 'name', header: 'Program', render: (row) => <span className="font-medium text-ink">{String(row.name)}</span> },
            { key: 'type', header: 'Type', render: (row) => <Pill tone={row.type === 'Ramadan' ? 'gold' : 'neutral'}>{String(row.type)}</Pill> },
            { key: 'days', header: 'Days' },
            { key: 'status', header: 'Status' },
            { key: 'owner', header: 'Owner' },
          ]}
        />
      </SectionCard>
    </>
  );
}
