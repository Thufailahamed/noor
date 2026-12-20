import { formatCurrency } from '@sunnahfit/shared';
import { ADMIN_DEMO_GROWTH, ADMIN_DEMO_METRICS, ADMIN_PLAN_SUMMARY } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';
import { BarChart, TrendChart } from '@/components/charts';
import { CircleDollarSign, Crown, Repeat, TrendingUp } from 'lucide-react';

export const metadata = { title: 'Revenue' };

export default async function RevenuePage() {
  const session = await requireAdmin('revenue:read');
  if (!session) return <AccessDenied permission="revenue:read" />;
  const metrics = ADMIN_DEMO_METRICS;
  const mrr = metrics.monthlyRecurringRevenueCents;
  const arr = mrr * 12;
  const arpu = Math.round(mrr / Math.max(1, metrics.premiumSubscribers));

  return (
    <>
      <PageHeader title="Revenue" description="Demonstration revenue analytics. No real payments, invoices or store settlements are connected." />
      <DemoNotice>
        All values are fictional demonstration data stored in integer cents. Production revenue reporting must use validated store/server subscription events, never client-side state.
      </DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Monthly recurring revenue" value={formatCurrency(mrr, 'USD')} change="+12.8%" hint="vs last month" icon={CircleDollarSign} tone="brand" />
        <StatCard label="Annual run rate" value={formatCurrency(arr, 'USD')} hint="MRR × 12 (demo)" icon={TrendingUp} />
        <StatCard label="Premium subscribers" value={metrics.premiumSubscribers.toLocaleString()} icon={Crown} tone="gold" />
        <StatCard label="Monthly ARPU (paid)" value={formatCurrency(arpu, 'USD')} hint="Demonstration blended value" icon={Repeat} />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <SectionCard title="Monthly recurring revenue" subtitle="USD · last six months" action={<Pill tone="neutral">Demo data</Pill>}>
          <TrendChart
            data={ADMIN_DEMO_GROWTH.map((month) => ({ label: month.label, value: Math.round(month.mrrCents / 100) }))}
            height={240}
            color="var(--gold)"
            formatValue={(value) => formatCurrency(value * 100, 'USD')}
            ariaLabel="Monthly recurring revenue from July to December"
          />
        </SectionCard>
        <div className="space-y-4">
          <SectionCard title="Subscriber mix by plan" subtitle="Demonstration active plans">
            <BarChart
              data={[
                { label: 'Monthly', value: 1120 },
                { label: 'Annual', value: 1684 },
                { label: 'Ramadan', value: 368 },
              ]}
              height={170}
              color="var(--brand)"
              ariaLabel="Subscribers by plan"
            />
          </SectionCard>
          <SectionCard title="Plan pricing">
            <ul className="space-y-2 text-xs">
              {ADMIN_PLAN_SUMMARY.filter((plan) => plan.id !== 'free').map((plan) => (
                <li key={plan.id} className="flex items-center justify-between border-b border-line pb-2 last:border-b-0 last:pb-0">
                  <span className="text-secondary">{plan.name}</span>
                  <span className="font-semibold text-ink">
                    {plan.price} <span className="font-normal text-muted">{plan.interval}</span>
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      </div>
    </>
  );
}
