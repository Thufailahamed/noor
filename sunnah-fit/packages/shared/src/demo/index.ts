import type { MembershipTier, SubscriptionStatus } from '../types';

/** Admin dashboard demonstration dataset. Fictional and deterministic. */
export const ADMIN_DEMO_METRICS = {
  totalUsers: 28460,
  dailyActiveUsers: 6820,
  monthlyActiveUsers: 17340,
  premiumSubscribers: 3172,
  monthlyRecurringRevenueCents: 1_487_900,
  conversionRate: 11.1,
  churnRate: 3.4,
  aiRequests: 48_210,
  aiCostCents: 92_400,
  retention30Day: 42.8,
  retention90Day: 27.6,
  currency: 'USD',
} as const;

export const ADMIN_DEMO_GROWTH = [
  { label: 'Jul', users: 15200, premium: 1420, mrrCents: 702_400, aiRequests: 18200, aiCostCents: 31_200 },
  { label: 'Aug', users: 17800, premium: 1760, mrrCents: 842_100, aiRequests: 22600, aiCostCents: 38_900 },
  { label: 'Sep', users: 20100, premium: 2140, mrrCents: 996_500, aiRequests: 28900, aiCostCents: 49_100 },
  { label: 'Oct', users: 22900, premium: 2540, mrrCents: 1_142_300, aiRequests: 35100, aiCostCents: 64_800 },
  { label: 'Nov', users: 25600, premium: 2890, mrrCents: 1_318_700, aiRequests: 41800, aiCostCents: 79_300 },
  { label: 'Dec', users: 28460, premium: 3172, mrrCents: 1_487_900, aiRequests: 48210, aiCostCents: 92_400 },
] as const;

export const ADMIN_DEMO_USERS: Array<{
  id: string;
  name: string;
  email: string;
  country: string;
  plan: MembershipTier;
  status: 'active' | 'trial' | 'churned';
  joinedAt: string;
  workouts: number;
}> = [
  { id: 'usr_demo_001', name: 'Thufail Demo', email: 'thufail@demo.sunnahfit.example', country: 'Sri Lanka', plan: 'annual', status: 'active', joinedAt: '2026-08-14', workouts: 42 },
  { id: 'usr_demo_002', name: 'Aisha Rahman', email: 'aisha@demo.sunnahfit.example', country: 'Malaysia', plan: 'monthly', status: 'active', joinedAt: '2026-09-02', workouts: 31 },
  { id: 'usr_demo_003', name: 'Omar Haddad', email: 'omar@demo.sunnahfit.example', country: 'Jordan', plan: 'ramadan_pass', status: 'active', joinedAt: '2026-10-19', workouts: 18 },
  { id: 'usr_demo_004', name: 'Fatima Khan', email: 'fatima@demo.sunnahfit.example', country: 'United Kingdom', plan: 'annual', status: 'trial', joinedAt: '2026-11-28', workouts: 12 },
  { id: 'usr_demo_005', name: 'Yusuf Demir', email: 'yusuf@demo.sunnahfit.example', country: 'Türkiye', plan: 'free', status: 'active', joinedAt: '2026-11-04', workouts: 7 },
  { id: 'usr_demo_006', name: 'Nadia Putri', email: 'nadia@demo.sunnahfit.example', country: 'Indonesia', plan: 'monthly', status: 'churned', joinedAt: '2026-07-21', workouts: 22 },
  { id: 'usr_demo_007', name: 'Bilal Ahmed', email: 'bilal@demo.sunnahfit.example', country: 'Canada', plan: 'annual', status: 'active', joinedAt: '2026-06-11', workouts: 58 },
  { id: 'usr_demo_008', name: 'Maryam Sultana', email: 'maryam@demo.sunnahfit.example', country: 'India', plan: 'free', status: 'active', joinedAt: '2026-12-01', workouts: 4 },
];

export const ADMIN_DEMO_SUBSCRIPTIONS: Array<{
  id: string;
  user: string;
  plan: MembershipTier;
  status: SubscriptionStatus;
  provider: 'app_store' | 'play_store' | 'demo';
  amountCents: number;
  renewsAt: string;
}> = [
  { id: 'sub_demo_001', user: 'Thufail Demo', plan: 'annual', status: 'active', provider: 'app_store', amountCents: 3999, renewsAt: '2027-08-14' },
  { id: 'sub_demo_002', user: 'Aisha Rahman', plan: 'monthly', status: 'active', provider: 'play_store', amountCents: 799, renewsAt: '2027-01-02' },
  { id: 'sub_demo_003', user: 'Omar Haddad', plan: 'ramadan_pass', status: 'active', provider: 'app_store', amountCents: 999, renewsAt: '—' },
  { id: 'sub_demo_004', user: 'Fatima Khan', plan: 'annual', status: 'trialing', provider: 'app_store', amountCents: 3999, renewsAt: '2027-12-05' },
  { id: 'sub_demo_005', user: 'Nadia Putri', plan: 'monthly', status: 'canceled', provider: 'play_store', amountCents: 799, renewsAt: '—' },
  { id: 'sub_demo_006', user: 'Bilal Ahmed', plan: 'annual', status: 'active', provider: 'app_store', amountCents: 3999, renewsAt: '2027-06-11' },
];

export const ADMIN_DEMO_SUPPORT_TICKETS = [
  { id: 'ticket_1042', user: 'Aisha Rahman', subject: 'How do I switch to imperial units?', priority: 'Low', status: 'Open', updatedAt: '2026-12-18 09:12' },
  { id: 'ticket_1041', user: 'Yusuf Demir', subject: 'Prayer time calculation method request', priority: 'Medium', status: 'In progress', updatedAt: '2026-12-18 07:48' },
  { id: 'ticket_1040', user: 'Fatima Khan', subject: 'Trial shows in demo account', priority: 'High', status: 'Open', updatedAt: '2026-12-17 22:05' },
  { id: 'ticket_1039', user: 'Bilal Ahmed', subject: 'Cannot find saved custom workout', priority: 'Medium', status: 'Resolved', updatedAt: '2026-12-17 15:30' },
];

export const ADMIN_DEMO_AUDIT_LOGS = [
  { id: 'audit_9001', actor: 'System', role: 'Super Admin', action: 'demo.seed.refreshed', resource: 'demo_dataset', at: '2026-12-18 08:00' },
  { id: 'audit_9002', actor: 'Content Manager Demo', role: 'Content Manager', action: 'food.updated', resource: 'food_chicken_biryani', at: '2026-12-17 16:22' },
  { id: 'audit_9003', actor: 'Fitness Editor Demo', role: 'Fitness Editor', action: 'workout.published', resource: 'workout_ramadan_mobility', at: '2026-12-17 12:10' },
  { id: 'audit_9004', actor: 'Support Agent Demo', role: 'Support Agent', action: 'ticket.viewed', resource: 'ticket_1042', at: '2026-12-17 10:04' },
];

export const ADMIN_DEMO_AI_USAGE = [
  { feature: 'Food recognition', requests: 18420, inputTokens: 2_140_000, outputTokens: 612_000, costCents: 41_200, avgLatencyMs: 1840 },
  { feature: 'Coach chat', requests: 21960, inputTokens: 4_820_000, outputTokens: 1_460_000, costCents: 38_600, avgLatencyMs: 1260 },
  { feature: 'Meal planning', requests: 4320, inputTokens: 880_000, outputTokens: 540_000, costCents: 8_900, avgLatencyMs: 2210 },
  { feature: 'Workout planning', requests: 3510, inputTokens: 540_000, outputTokens: 410_000, costCents: 3_700, avgLatencyMs: 1980 },
];
