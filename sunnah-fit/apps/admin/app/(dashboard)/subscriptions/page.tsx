import { formatCurrency } from '@sunnahfit/shared';
import { ADMIN_DEMO_SUBSCRIPTIONS, ADMIN_PLAN_SUMMARY } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';
import { CircleDollarSign, Crown, RefreshCcw, Users } from 'lucide-react';

export const metadata = { title: 'Subscriptions' };

export default async function SubscriptionsPage() {
  const session = await requireAdmin('subscriptions:read');
  if (!session) return <AccessDenied permission="subscriptions:read" />;
  const active = ADMIN_DEMO_SUBSCRIPTIONS.filter((item) => item.status === 'active').length;
  const trialing = ADMIN_DEMO_SUBSCRIPTIONS.filter((item) => item.status === 'trialing').length;
  const mrrCents = ADMIN_DEMO_SUBSCRIPTIONS.filter((item) => item.status === 'active' || item.status === 'trialing').reduce(
    (sum, item) => sum + (item.plan === 'annual' ? Math.round(item.amountCents / 12) : item.plan === 'ramadan_pass' ? 0 : item.amountCents),
    0,
  );

  return (
    <>
      <PageHeader title="Subscriptions" description="Demonstration subscription records and plan catalogue. Store billing is not connected in Phase 1." />
      <DemoNotice>
        Subscription rows are fictional. Local mobile state never grants production premium access. Real entitlements must be verified server-side from validated store events.
      </DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Demo subscriptions" value={String(ADMIN_DEMO_SUBSCRIPTIONS.length)} icon={Users} tone="brand" />
        <StatCard label="Active" value={String(active)} icon={Crown} tone="gold" />
        <StatCard label="Trialing" value={String(trialing)} icon={RefreshCcw} />
        <StatCard label="Demo MRR from rows" value={formatCurrency(mrrCents, 'USD')} hint="Annual plans divided by 12" icon={CircleDollarSign} />
      </div>

      <SectionCard title="Subscription records" padded={false} className="mb-5">
        <DemoTable
          tableId="subscriptions"
          rows={ADMIN_DEMO_SUBSCRIPTIONS}
          searchKeys={['user', 'plan', 'status', 'provider']}
          pageSize={6}
          filters={[
            { key: 'plan', label: 'Plans', options: ['monthly', 'annual', 'ramadan_pass'].map((value) => ({ label: value.replace('_', ' '), value })) },
            { key: 'status', label: 'Statuses', options: ['active', 'trialing', 'canceled', 'expired', 'past_due'].map((value) => ({ label: value, value })) },
          ]}
          columns={[
            { key: 'id', header: 'ID', className: 'font-mono text-[11px]' },
            { key: 'user', header: 'User' },
            { key: 'plan', header: 'Plan', render: (row) => <Pill tone="gold">{String(row.plan).replace('_', ' ')}</Pill> },
            {
              key: 'status',
              header: 'Status',
              render: (row) => <Pill tone={row.status === 'active' ? 'success' : row.status === 'trialing' ? 'info' : 'warning'}>{String(row.status)}</Pill>,
            },
            { key: 'provider', header: 'Provider', render: (row) => String(row.provider).replace('_', ' ') },
            { key: 'amountCents', header: 'Amount', render: (row) => formatCurrency(Number(row.amountCents), 'USD') },
            { key: 'renewsAt', header: 'Renews' },
          ]}
        />
      </SectionCard>

      <SectionCard title="Plan catalogue" subtitle="Demonstration prices · production must use validated store products" padded={false}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-surface2/60 text-[11px] uppercase tracking-wide text-muted">
                <th className="px-5 py-2.5 font-semibold">Plan</th>
                <th className="px-5 py-2.5 font-semibold">Price</th>
                <th className="px-5 py-2.5 font-semibold">Interval</th>
                <th className="px-5 py-2.5 font-semibold">Benefits listed</th>
                <th className="px-5 py-2.5 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {ADMIN_PLAN_SUMMARY.map((plan) => (
                <tr key={plan.id} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-medium text-ink">{plan.name}</td>
                  <td className="px-5 py-3 text-secondary">{plan.price}</td>
                  <td className="px-5 py-3 text-secondary">{plan.interval}</td>
                  <td className="px-5 py-3 text-secondary">{plan.features}</td>
                  <td className="px-5 py-3">
                    <Pill tone="neutral">{plan.note}</Pill>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </>
  );
}
