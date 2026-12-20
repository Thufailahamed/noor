import { ADMIN_DEMO_PROGRAMS, ADMIN_DEMO_WORKOUTS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Workout programs' };

export default async function WorkoutProgramsPage() {
  const session = await requireAdmin('fitness:read');
  if (!session) return <AccessDenied permission="fitness:read" />;
  return (
    <>
      <PageHeader title="Workout programs" description="Eight demonstration training programs and their individual sessions." />
      <DemoNotice>Programs are general demonstration plans. Ramadan sessions favour low-impact movement, generous rest and optional light equipment.</DemoNotice>
      <SectionCard title="Programs" padded={false} className="mb-5">
        <DemoTable
          tableId="workout-programs"
          rows={ADMIN_DEMO_PROGRAMS}
          searchKeys={['title', 'level', 'location', 'goal']}
          pageSize={8}
          filters={[
            { key: 'level', label: 'Levels', options: ['beginner', 'intermediate', 'advanced'].map((value) => ({ label: value, value })) },
            { key: 'location', label: 'Locations', options: ['home', 'gym', 'outdoors'].map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'title', header: 'Program', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'level', header: 'Level', render: (row) => <Pill tone="neutral">{String(row.level)}</Pill> },
            { key: 'location', header: 'Location' },
            { key: 'weeks', header: 'Weeks' },
            { key: 'sessions', header: 'Sessions / week' },
            { key: 'sessionsCount', header: 'Seeded sessions' },
            { key: 'ramadan', header: 'Ramadan' },
            { key: 'goal', header: 'Goal' },
          ]}
        />
      </SectionCard>
      <SectionCard title="Workout sessions" padded={false}>
        <DemoTable
          tableId="workouts"
          rows={ADMIN_DEMO_WORKOUTS}
          searchKeys={['title', 'program', 'level', 'location']}
          pageSize={8}
          columns={[
            { key: 'title', header: 'Workout', render: (row) => <span className="font-medium text-ink">{String(row.title)}</span> },
            { key: 'program', header: 'Program' },
            { key: 'level', header: 'Level' },
            { key: 'location', header: 'Location' },
            { key: 'minutes', header: 'Minutes' },
            { key: 'exercises', header: 'Exercises' },
            { key: 'ramadan', header: 'Ramadan' },
          ]}
        />
      </SectionCard>
    </>
  );
}
