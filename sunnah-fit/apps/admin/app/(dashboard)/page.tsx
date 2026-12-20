import {
  Activity,
  Bot,
  CircleDollarSign,
  CreditCard,
  Crown,
  DollarSign,
  Flame,
  HeartPulse,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatCurrency } from '@sunnahfit/shared';
import {
  ADMIN_DEMO_AI_USAGE,
  ADMIN_DEMO_GROWTH,
  ADMIN_DEMO_METRICS,
  ADMIN_DEMO_SUPPORT_TICKETS,
  ADMIN_DEMO_USERS,
} from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoBadge, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';
import { BarChart, TrendChart } from '@/components/charts';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'Overview' };

export default async function OverviewPage() {
  const session = await requireAdmin('overview:read');
  if (!session) return <AccessDenied permission="overview:read" />;

  const metrics = ADMIN_DEMO_METRICS;
  const mrr = formatCurrency(metrics.monthlyRecurringRevenueCents, metrics.currency);
  const aiCost = formatCurrency(metrics.aiCostCents, metrics.currency);
  const growth = ADMIN_DEMO_GROWTH;

  return (
    <>
      <PageHeader
        eyebrow="SynapX operations"
        title="Overview"
        description="A demonstration view of Sunnah Fit growth, subscription health, AI usage and support. Every number on this page is fictional Phase 1 data."
        actions={<DemoBadge />}
      />
      <DemoNotice>
        No real user health information, payment data or production analytics are connected in Phase 1. Metrics are deterministic demonstration values, and all admin pages enforce server-side role checks.
      </DemoNotice>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Total users" value={metrics.totalUsers.toLocaleString()} change="+11.2%" hint="vs last month" icon={Users} tone="brand" />
        <StatCard label="Daily active users" value={metrics.dailyActiveUsers.toLocaleString()} hint="24% of total users" icon={Activity} />
        <StatCard label="Monthly active users" value={metrics.monthlyActiveUsers.toLocaleString()} hint="61% of total users" icon={UserCheck} />
        <StatCard label="Premium subscribers" value={metrics.premiumSubscribers.toLocaleString()} change="+9.8%" hint="11.1% conversion" icon={Crown} tone="gold" />
        <StatCard label="Monthly recurring revenue" value={mrr} change="+12.8%" hint="Demonstration MRR" icon={CircleDollarSign} tone="brand" />
        <StatCard label="Conversion rate" value={`${metrics.conversionRate}%`} change="+0.4 pts" hint="Free to Premium" icon={TrendingUp} />
        <StatCard label="Monthly churn" value={`${metrics.churnRate}%`} hint="Target under 3.5%" icon={HeartPulse} tone="warning" />
        <StatCard label="AI requests" value={metrics.aiRequests.toLocaleString()} change="+15.3%" hint="This month" icon={Bot} />
        <StatCard label="AI costs" value={aiCost} hint="Mock provider is $0 in Phase 1" icon={DollarSign} />
        <StatCard label="30-day retention" value={`${metrics.retention30Day}%`} hint="90-day: 27.6%" icon={Flame} />
      </div>

      <div className="mb-5 grid gap-4 xl:grid-cols-[1.4fr_1fr]">
        <SectionCard title="User & subscriber growth" subtitle="Last six months · demonstration data" action={<Pill tone="neutral">Users vs Premium</Pill>}>
          <TrendChart
            data={growth.map((month) => ({ label: month.label, value: month.users }))}
            secondary={growth.map((month) => ({ label: month.label, value: month.premium }))}
            height={240}
            ariaLabel="Monthly users and premium subscribers from July to December"
          />
          <div className="mt-2 flex items-center gap-4 text-[11px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-brand" /> Total users
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-gold" /> Premium subscribers
            </span>
          </div>
        </SectionCard>
        <SectionCard title="AI usage & cost" subtitle="Requests (bars) vs cost in USD (gold bars)">
          <BarChart
            data={ADMIN_DEMO_AI_USAGE.map((item) => ({ label: item.feature.split(' ')[0] ?? item.feature, value: item.requests, secondary: item.costCents / 100 }))}
            height={220}
            formatValue={(value) => value.toLocaleString()}
            ariaLabel="AI requests by feature"
          />
          <div className="mt-3 space-y-1.5">
            {ADMIN_DEMO_AI_USAGE.map((item) => (
              <div key={item.feature} className="flex items-center justify-between text-xs">
                <span className="text-secondary">{item.feature}</span>
                <span className="font-medium text-ink">
                  {item.requests.toLocaleString()} · {formatCurrency(item.costCents, 'USD')}
                </span>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <SectionCard title="Recent users" subtitle="Fictional accounts for admin UI demonstration" padded={false}>
          <DemoTable
            tableId="overview-users"
            rows={ADMIN_DEMO_USERS}
            pageSize={5}
            searchKeys={['name', 'email', 'country']}
            columns={[
              {
                key: 'name',
                header: 'User',
                render: (row) => (
                  <div>
                    <p className="font-medium text-ink">{String(row.name)}</p>
                    <p className="text-[11px] text-muted">{String(row.email)}</p>
                  </div>
                ),
              },
              { key: 'country', header: 'Country' },
              {
                key: 'plan',
                header: 'Plan',
                render: (row) => <Pill tone={row.plan === 'free' ? 'neutral' : 'gold'}>{String(row.plan).replace('_', ' ')}</Pill>,
              },
              {
                key: 'status',
                header: 'Status',
                render: (row) => (
                  <Pill tone={row.status === 'active' ? 'success' : row.status === 'trial' ? 'info' : 'warning'}>{String(row.status)}</Pill>
                ),
              },
              { key: 'workouts', header: 'Workouts' },
            ]}
          />
        </SectionCard>
        <div className="space-y-4">
          <SectionCard title="Open support tickets" subtitle="Fictional queue" action={<Pill tone="warning">4 demo tickets</Pill>}>
            <ul className="space-y-3">
              {ADMIN_DEMO_SUPPORT_TICKETS.map((ticket) => (
                <li key={ticket.id} className="rounded-xl border border-line bg-surface2/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-ink">{ticket.subject}</p>
                    <Pill tone={ticket.priority === 'High' ? 'danger' : ticket.priority === 'Medium' ? 'warning' : 'neutral'}>{ticket.priority}</Pill>
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {ticket.user} · {ticket.status} · {ticket.updatedAt}
                  </p>
                </li>
              ))}
            </ul>
          </SectionCard>
          <SectionCard title="Phase 1 system status">
            <ul className="space-y-2.5 text-xs">
              {[
                ['Mobile app', 'Expo Router skeleton · local SQLite repositories'],
                ['API', 'Hono on Cloudflare Workers · D1 + Drizzle'],
                ['AI layer', 'Mock provider only · no paid keys required'],
                ['Billing', 'Store purchases not connected · no fake success'],
                ['Admin access', 'Server-side session + role permissions'],
              ].map(([label, value]) => (
                <li key={label} className="flex items-start justify-between gap-3 border-b border-line pb-2.5 last:border-b-0 last:pb-0">
                  <span className="text-muted">{label}</span>
                  <span className="text-right font-medium text-ink">{value}</span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      </div>
    </>
  );
}
