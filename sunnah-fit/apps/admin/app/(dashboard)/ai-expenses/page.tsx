import { CircleDollarSign, Coins, Receipt, TrendingDown } from 'lucide-react';
import { formatCurrency } from '@sunnahfit/shared';
import { ADMIN_DEMO_AI_USAGE, ADMIN_DEMO_GROWTH } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, SectionCard, StatCard } from '@/components/ui';
import { BarChart, TrendChart } from '@/components/charts';

export const metadata = { title: 'AI expenses' };

export default async function AiExpensesPage() {
  const session = await requireAdmin('ai:read');
  if (!session) return <AccessDenied permission="ai:read" />;
  const totalCostCents = ADMIN_DEMO_AI_USAGE.reduce((sum, item) => sum + item.costCents, 0);
  const totalRequests = ADMIN_DEMO_AI_USAGE.reduce((sum, item) => sum + item.requests, 0);
  const costPerRequestCents = totalCostCents / totalRequests;
  const lastMonth = ADMIN_DEMO_GROWTH[ADMIN_DEMO_GROWTH.length - 1]!;

  return (
    <>
      <PageHeader title="AI expenses" description="Demonstration AI unit economics and cost trend. Phase 1 uses a zero-cost mock provider." />
      <DemoNotice>No paid AI API keys are required or called in Phase 1. These projections illustrate how cost tracking and budget alerts will work once a real provider is connected server-side.</DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monthly AI cost" value={formatCurrency(totalCostCents, 'USD')} change="+16.5%" hint="vs last month (demo)" icon={Coins} tone="gold" />
        <StatCard label="Cost per request" value={`${costPerRequestCents.toFixed(2)}¢`} hint="Blended demonstration average" icon={Receipt} />
        <StatCard label="Cost as % of MRR" value={`${((totalCostCents / lastMonth.mrrCents) * 100).toFixed(1)}%`} hint="Target under 8%" icon={TrendingDown} tone="brand" />
        <StatCard label="Current provider cost" value="$0.00" hint="Mock provider in Phase 1" icon={CircleDollarSign} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <SectionCard title="AI cost trend" subtitle="USD · last six months · demonstration projection">
          <TrendChart
            data={ADMIN_DEMO_GROWTH.map((month) => ({ label: month.label, value: Math.round(month.aiCostCents / 100) }))}
            height={230}
            color="var(--gold)"
            formatValue={(value) => formatCurrency(value * 100, 'USD')}
            ariaLabel="Monthly AI cost projection from July to December"
          />
        </SectionCard>
        <SectionCard title="Cost by feature" subtitle="Monthly demonstration cost">
          <BarChart
            data={ADMIN_DEMO_AI_USAGE.map((item) => ({ label: item.feature.split(' ')[0] ?? item.feature, value: Math.round(item.costCents / 100) }))}
            height={210}
            color="var(--brand)"
            formatValue={(value) => formatCurrency(value * 100, 'USD')}
            ariaLabel="AI cost by feature"
          />
          <ul className="mt-3 space-y-1.5 text-xs">
            {ADMIN_DEMO_AI_USAGE.map((item) => (
              <li key={item.feature} className="flex items-center justify-between">
                <span className="text-secondary">{item.feature}</span>
                <span className="font-medium text-ink">{formatCurrency(item.costCents, 'USD')}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      </div>
    </>
  );
}
