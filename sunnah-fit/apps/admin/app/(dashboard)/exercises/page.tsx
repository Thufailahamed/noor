import { ADMIN_DEMO_EXERCISES } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Exercises' };

export default async function ExercisesPage() {
  const session = await requireAdmin('fitness:read');
  if (!session) return <AccessDenied permission="fitness:read" />;
  const equipment = Array.from(new Set(ADMIN_DEMO_EXERCISES.map((exercise) => exercise.equipment)));
  return (
    <>
      <PageHeader title="Exercises" description={`${ADMIN_DEMO_EXERCISES.length} seeded demonstration exercises with original motion-guide placeholders.`} />
      <DemoNotice>No licensed exercise video is included in Phase 1. The mobile app shows original placeholders rather than inaccurate demonstrations. Exercise content is general information, not medical advice.</DemoNotice>
      <SectionCard padded={false}>
        <DemoTable
          tableId="exercises"
          rows={ADMIN_DEMO_EXERCISES}
          searchKeys={['name', 'muscleGroup', 'equipment', 'difficulty']}
          pageSize={10}
          filters={[
            { key: 'difficulty', label: 'Levels', options: ['beginner', 'intermediate', 'advanced'].map((value) => ({ label: value, value })) },
            { key: 'equipment', label: 'Equipment', options: equipment.map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'name', header: 'Exercise', render: (row) => <span className="font-medium text-ink">{String(row.name)}</span> },
            { key: 'muscleGroup', header: 'Primary muscle' },
            { key: 'equipment', header: 'Equipment' },
            { key: 'difficulty', header: 'Level', render: (row) => <Pill tone={row.difficulty === 'beginner' ? 'success' : row.difficulty === 'intermediate' ? 'info' : 'warning'}>{String(row.difficulty)}</Pill> },
            { key: 'secondary', header: 'Secondary muscles', className: 'text-[11px]' },
          ]}
        />
      </SectionCard>
    </>
  );
}
