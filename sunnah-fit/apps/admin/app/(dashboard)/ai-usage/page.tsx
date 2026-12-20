import { Activity, Bot, Clock, Coins, Image as ImageIcon } from 'lucide-react';
import { formatCurrency } from '@sunnahfit/shared';
import { ADMIN_DEMO_AI_USAGE } from '@/lib/demo-data';
import { requireAdmin } from '@/lib/auth';
import { AccessDenied, DemoNotice, PageHeader, Pill, SectionCard, StatCard } from '@/components/ui';
import { DemoTable } from '@/components/data-table';

export const metadata = { title: 'AI usage' };

export default async function AiUsagePage() {
  const session = await requireAdmin('ai:read');
  if (!session) return <AccessDenied permission="ai:read" />;
  const totalRequests = ADMIN_DEMO_AI_USAGE.reduce((sum, item) => sum + item.requests, 0);
  const totalCostCents = ADMIN_DEMO_AI_USAGE.reduce((sum, item) => sum + item.costCents, 0);
  const avgLatency = Math.round(ADMIN_DEMO_AI_USAGE.reduce((sum, item) => sum + item.avgLatencyMs * item.requests, 0) / totalRequests);

  return (
    <>
      <PageHeader title="AI usage" description="Demonstration metering by feature. Phase 1 uses a mock provider and makes no paid AI calls." />
      <DemoNotice>
        Usage rows are fictional projections. The real AI architecture records user id, feature, provider, model, input/output tokens, image count, estimated cost in micro-USD, latency and request status in D1.
      </DemoNotice>
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="AI requests" value={totalRequests.toLocaleString()} hint="This month (demo)" icon={Bot} tone="brand" />
        <StatCard label="Estimated cost" value={formatCurrency(totalCostCents, 'USD')} hint="Demonstration projection" icon={Coins} tone="gold" />
        <StatCard label="Avg latency" value={`${avgLatency.toLocaleString()} ms`} hint="Weighted by requests" icon={Clock} />
        <StatCard label="Image requests" value="18,420" hint="Food recognition only" icon={ImageIcon} />
      </div>
      <SectionCard padded={false} className="mb-5">
        <DemoTable
          tableId="ai-usage"
          rows={ADMIN_DEMO_AI_USAGE}
          searchKeys={['feature']}
          pageSize={8}
          columns={[
            { key: 'feature', header: 'Feature', render: (row) => <span className="font-medium text-ink">{String(row.feature)}</span> },
            { key: 'requests', header: 'Requests', render: (row) => Number(row.requests).toLocaleString() },
            { key: 'inputTokens', header: 'Input tokens', render: (row) => Number(row.inputTokens).toLocaleString() },
            { key: 'outputTokens', header: 'Output tokens', render: (row) => Number(row.outputTokens).toLocaleString() },
            { key: 'costCents', header: 'Est. cost', render: (row) => formatCurrency(Number(row.costCents), 'USD') },
            { key: 'avgLatencyMs', header: 'Avg latency', render: (row) => `${Number(row.avgLatencyMs).toLocaleString()} ms` },
          ]}
        />
      </SectionCard>
      <SectionCard title="Provider architecture">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[
            ['Provider abstraction', 'AIProvider, FoodRecognitionProvider, NutritionAnalysisProvider, MealPlanningProvider, WorkoutPlanningProvider, CoachingProvider'],
            ['Structured outputs', 'Zod schemas for recognized meals, ingredients, portions, nutrition estimates, confidence, meal plans, workout plans and coaching messages'],
            ['Safety', 'Deterministic guardrails block medical diagnosis, extreme restriction, self-harm language and religious-ruling requests before any provider call'],
            ['Tools & confirmation', 'State-changing tools such as log_meal and create_workout_plan require explicit user confirmation'],
            ['Usage & limits', 'Fixed-window rate limits, token and image metering, integer micro-USD cost estimates and latency tracking'],
            ['Model selection', 'Server-side selection only. Mobile never holds provider keys; no paid AI calls are made in Phase 1'],
          ].map(([title, body]) => (
            <div key={title} className="rounded-xl border border-line bg-surface2/60 p-3">
              <p className="text-xs font-semibold text-ink">{title}</p>
              <p className="mt-1 text-[11px] leading-relaxed text-secondary">{body}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 inline-flex items-center gap-2 text-[11px] text-muted">
          <Activity size={13} /> Current provider: mock · cost $0 · no external network calls
          <Pill tone="success">Phase 1</Pill>
        </p>
      </SectionCard>
    </>
  );
}
