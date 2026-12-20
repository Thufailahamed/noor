import { Database, Layers, ShieldCheck, Utensils } from 'lucide-react';
import { ADMIN_DEMO_FOODS, ADMIN_DEMO_RECIPES, ADMIN_MUSCLE_GROUPS } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';

export const metadata = { title: 'Nutrition database' };

export default async function NutritionDatabasePage() {
  const session = await requireAdmin('nutrition:read');
  if (!session) return <AccessDenied permission="nutrition:read" />;
  const cuisines = new Set(ADMIN_DEMO_FOODS.map((food) => food.cuisine));
  const categories = new Map<string, number>();
  ADMIN_DEMO_FOODS.forEach((food) => categories.set(food.category, (categories.get(food.category) ?? 0) + 1));
  const verified = ADMIN_DEMO_FOODS.filter((food) => food.status === 'verified').length;

  return (
    <>
      <PageHeader title="Nutrition database" description="Overview of the seeded demonstration food library, recipes and verification status." />
      <DemoNotice>
        No production-verified nutrition records exist in Phase 1. Every seeded food is clearly marked as demonstration or estimated data. Verified records will require review, source citations and an editorial workflow.
      </DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Seeded foods" value={String(ADMIN_DEMO_FOODS.length)} icon={Utensils} tone="brand" />
        <StatCard label="Cuisines represented" value={String(cuisines.size)} icon={Layers} />
        <StatCard label="Seed recipes" value={String(ADMIN_DEMO_RECIPES.length)} icon={Database} />
        <StatCard label="Verified records" value={String(verified)} hint="All values are demo estimates" icon={ShieldCheck} tone="warning" />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Foods by category" subtitle="Seeded demonstration library">
          <ul className="space-y-3">
            {Array.from(categories.entries())
              .sort((a, b) => b[1] - a[1])
              .map(([category, count]) => (
                <li key={category}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <span className="font-medium text-ink">{category}</span>
                    <span className="text-muted">{count}</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full rounded-full bg-brand" style={{ width: `${(count / ADMIN_DEMO_FOODS.length) * 100}%` }} />
                  </div>
                </li>
              ))}
          </ul>
        </SectionCard>
        <SectionCard title="Editorial safeguards">
          <ul className="space-y-3 text-xs leading-relaxed text-secondary">
            <li className="flex items-start gap-2">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-strong" />
              Every food row carries a verification status: verified, estimated or demonstration.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-strong" />
              Halal status is explicit, and allergies are flagged in mobile meal suggestions in future phases.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-strong" />
              No diagnostic claims, extreme diet framing or unsupported nutrition assertions are permitted in content.
            </li>
            <li className="flex items-start gap-2">
              <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand-strong" />
              Muscle groups ({ADMIN_MUSCLE_GROUPS.length}) are normalised for the fitness catalogue.
            </li>
          </ul>
          <div className="mt-4 flex flex-wrap gap-1.5">
            {Array.from(cuisines).map((cuisine) => (
              <Pill key={cuisine} tone="neutral">
                {cuisine}
              </Pill>
            ))}
          </div>
        </SectionCard>
      </div>
    </>
  );
}
