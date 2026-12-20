/** Our Finances: private-by-default overview, transactions with exact splits, budgets, recurring bills, savings, reports and obligations. */
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Icon, IconButton, Pill, ProgressBar, Row, Screen, Segmented, Select, Sheet, Stack, Surface, Text, TextField, Toggle, useTheme, useToast, OurLifeArt } from '@noor-together/ui';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, Money, PrivacyPill, moneyInputMinor, monthOf, shortDay, todayIso, useLifeColors } from './shared';

const CURRENCIES = ['USD', 'AED', 'SAR', 'GBP', 'EUR', 'LKR', 'INR', 'PKR', 'MYR', 'IDR', 'CAD', 'AUD', 'SGD'];
const CURRENCY_OPTIONS = CURRENCIES.map((c) => ({ value: c, label: c }));
const EXPENSE_CATEGORIES = ['housing', 'groceries', 'utilities', 'transportation', 'healthcare', 'education', 'dining', 'entertainment', 'travel', 'family', 'gifts', 'charity', 'subscriptions', 'household_purchases', 'other'];
const SAVINGS_SKINS = ['jar', 'house', 'suitcase', 'garden', 'road', 'tree', 'umrah', 'hajj', 'car', 'education', 'business', 'emergency'];

function safeMinor(value: string): number {
  try { return moneyInputMinor(value); } catch { return 0; }
}

export function LifeFinancesScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('finance');
  const { colors } = useTheme();
  const partner = me?.couple?.partner;
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const m = monthOf(`${month}-01`);
  const overview = useQuery({ queryKey: ['life', 'finances', 'overview', month], queryFn: () => api.life.finances.overview({ month }) });
  const transactions = useQuery({ queryKey: ['life', 'finances', 'transactions', m.start, m.end], queryFn: () => api.life.finances.transactions({ from: m.start, to: m.end, limit: 100 }) });
  const [formOpen, setFormOpen] = useState(false);
  const [amount, setAmount] = useState(''); const [currency, setCurrency] = useState('USD'); const [description, setDescription] = useState(''); const [category, setCategory] = useState('groceries');
  const [occurredOn, setOccurredOn] = useState(todayIso()); const [visibility, setVisibility] = useState<'private' | 'shared'>('private'); const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [splitMode, setSplitMode] = useState<'equal' | 'percentage' | 'custom'>('equal'); const [myShare, setMyShare] = useState('60'); const [partnerShare, setPartnerShare] = useState('40'); const [myAmount, setMyAmount] = useState(''); const [partnerAmount, setPartnerAmount] = useState('');
  const create = useAction(async () => {
    const amountMinor = moneyInputMinor(amount);
    let allocation: Record<string, unknown> | undefined;
    if (visibility === 'shared' && partner) {
      if (splitMode === 'equal') allocation = { mode: 'equal', participantIds: [me!.user.id, partner.id] };
      else if (splitMode === 'percentage') allocation = { mode: 'percentage', participantIds: [me!.user.id, partner.id], percentages: [Math.round(Number(myShare) * 100), Math.round(Number(partnerShare) * 100)] };
      else allocation = { mode: 'custom', participantIds: [me!.user.id, partner.id], amounts: [safeMinor(myAmount), safeMinor(partnerAmount)] };
    }
    return api.life.finances.createTransaction({ kind, amountMinor, currency, occurredOn, category, description: description.trim(), visibility, allocation, paidByUserId: me!.user.id });
  }, { invalidate: [['life']], onDone: () => { setAmount(''); setDescription(''); setFormOpen(false); toast({ message: 'Recorded privately on this device and account. Shared only if you chose.', tone: 'success' }); } });
  const removeTx = useAction(async (id: string) => api.life.finances.deleteTransaction(id), { invalidate: [['life']] });
  if (overview.isLoading || transactions.isLoading) return <LifeLoading />;
  if (overview.isError || !overview.data || transactions.isError || !transactions.data) return <LifeError message={errorText(overview.error ?? transactions.error)} onRetry={() => { void overview.refetch(); void transactions.refetch(); }} />;
  const d = overview.data;
  const offense = d.monthly.currency;
  return (
    <Screen title="Our Finances" subtitle="A manual planning tool — not a bank and never connected to accounts." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="CLARITY" title="Our finances" body="Organize shared and personal money privately. No amounts, balances or transactions are ever disclosed to your spouse unless you explicitly share that record." art="finance" variant={0}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label="Add transaction" icon="add-outline" onPress={() => setFormOpen(true)} />
            <Button size="sm" variant="secondary" label="Budgets" icon="pie-chart-outline" onPress={() => router.push('/future/budgets')} />
            <Button size="sm" variant="tertiary" label="Savings" icon="trending-up-outline" onPress={() => router.push('/future/savings')} />
          </Row>
        </LifeHero>
        <LifeNotice tone="privacy">Financial privacy is on by default. Shared budgets and reports only aggregate transactions you both explicitly marked shared. Private income, savings and debts stay yours.</LifeNotice>
        <Row gap={space.xs} align="center">
          <IconButton icon="chevron-back" label="Previous month" onPress={() => { const [y, mo] = month.split('-').map(Number) as [number, number]; const prev = new Date(Date.UTC(y, mo - 2, 1)); setMonth(prev.toISOString().slice(0, 7)); }} />
          <Text variant="cardTitle" style={{ flex: 1, textAlign: 'center' }}>{formatDate(`${month}-01`, { month: 'long', year: 'numeric' })}</Text>
          <IconButton icon="chevron-forward" label="Next month" onPress={() => { const [y, mo] = month.split('-').map(Number) as [number, number]; const next = new Date(Date.UTC(y, mo, 1)); setMonth(next.toISOString().slice(0, 7)); }} />
        </Row>
        <Row wrap gap={space.sm}>
          <Surface style={{ flex: 1, minWidth: 140 }}><Stack gap={2}><Text variant="label" muted>INCOME</Text><Money minor={d.monthly.incomeMinor} currency={offense} variant="heading" color={c.pal.primary} /><Text variant="caption" muted>Visible records</Text></Stack></Surface>
          <Surface style={{ flex: 1, minWidth: 140 }}><Stack gap={2}><Text variant="label" muted>SPENDING</Text><Money minor={d.monthly.expenseMinor} currency={offense} variant="heading" /><Text variant="caption" muted>Shared: {(d.monthly.sharedExpenseMinor / 100).toFixed(2)} {offense}</Text></Stack></Surface>
        </Row>
        <Row wrap gap={space.xs}>
          <Button size="sm" variant="secondary" label="Recurring bills" icon="repeat-outline" onPress={() => router.push('/future/recurring')} />
          <Button size="sm" variant="secondary" label="Reports & CSV" icon="document-text-outline" onPress={() => router.push('/future/financial-reports')} />
          <Button size="sm" variant="secondary" label="Debt organizer" icon="clipboard-outline" onPress={() => router.push('/future/obligations')} />
        </Row>

        {d.categories.length ? (
          <LifeSection title="Spending by category" subtitle="Accessible tabular breakdown">
            <LifeCard>
              <Stack gap={space.sm}>
                {d.categories.map((cat) => (
                  <Stack key={cat.category} gap={4}>
                    <Row style={{ justifyContent: 'space-between' }}><Text variant="small" weight="semibold">{cat.category.replaceAll('_', ' ')}</Text><Text variant="small" muted>{(cat.percentBasisPoints / 100).toFixed(1)}% · {offense} {(cat.amountMinor / 100).toFixed(2)}</Text></Row>
                    <ProgressBar value={cat.percentBasisPoints / 10000} label={`${cat.category} spending share`} color={c.pal.primary} />
                  </Stack>
                ))}
              </Stack>
            </LifeCard>
          </LifeSection>
        ) : null}

        {d.budgets.length ? (
          <LifeSection title="Budgets" action={<Button size="sm" variant="tertiary" label="Manage" onPress={() => router.push('/future/budgets')} />}>
            {d.budgets.map((budget) => {
              const ratio = budget.plannedMinor > 0 ? budget.actualMinor / (budget.plannedMinor + (budget.remainingMinor < 0 ? 0 : 0)) : 0;
              return (
                <LifeCard key={budget.id} onPress={() => router.push('/future/budgets')} label={`Budget ${budget.name}`}>
                  <Stack gap={space.xs}>
                    <Row style={{ justifyContent: 'space-between' }}><Stack gap={1}><Text weight="semibold">{budget.name}</Text><Text variant="caption" muted>{budget.periodStart} – {budget.periodEnd} · {budget.visibility === 'shared' ? 'Shared budget' : 'Personal budget'}</Text></Stack><PrivacyPill visibility={budget.visibility === 'shared' ? 'shared' : 'private'} mine /></Row>
                    <ProgressBar value={Math.min(1, ratio)} label={`${budget.name} used`} color={budget.actualMinor > budget.plannedMinor ? c.gold : c.pal.primary} />
                    <Text variant="small" muted>{offense} {(budget.plannedMinor / 100).toFixed(2)} planned · {(budget.actualMinor / 100).toFixed(2)} recorded · {budget.remainingMinor >= 0 ? `${(budget.remainingMinor / 100).toFixed(2)} remaining` : `${Math.abs(budget.remainingMinor) / 10000 > 0 ? `${(Math.abs(budget.remainingMinor) / 100).toFixed(2)} over planned` : ''}`}</Text>
                  </Stack>
                </LifeCard>
              );
            })}
          </LifeSection>
        ) : null}

        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">Record a transaction</Text>
              <Segmented value={visibility} onChange={setVisibility} label="Who can see this record?" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
              <Segmented value={kind} onChange={setKind} label="Kind" options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />
              <Row gap={space.sm}><View style={{ flex: 2 }}><TextField label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="42.50" /></View><View style={{ flex: 1 }}><Select label="Currency" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS.map((x) => ({ value: x.value, label: x.value }))} /></View></Row>
              <TextField label="Description" value={description} onChangeText={setDescription} placeholder="Weekly shop, salary…" />
              <Select label="Category" value={category} onChange={setCategory} options={EXPENSE_CATEGORIES.map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
              <TextField label="Date (YYYY-MM-DD)" value={occurredOn} onChangeText={setOccurredOn} placeholder={todayIso()} />
              {visibility === 'shared' && partner ? (
                <Stack gap={space.xs}>
                  <Select label="Split between us" value={splitMode} onChange={setSplitMode} options={[{ value: 'equal', label: 'Equal split' }, { value: 'percentage', label: 'Percentage split' }, { value: 'custom', label: 'Custom amounts' }]} />
                  {splitMode === 'percentage' ? <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="You %" value={myShare} onChangeText={setMyShare} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Spouse %" value={partnerShare} onChangeText={setPartnerShare} keyboardType="decimal-pad" /></View></Row> : null}
                  {splitMode === 'custom' ? <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="You owe" value={myAmount} onChangeText={setMyAmount} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Spouse owes" value={partnerAmount} onChangeText={setPartnerAmount} keyboardType="decimal-pad" /></View></Row> : null}
                  <Text variant="small" muted>Clear breakdown: total {currency} {amount || '0'} is allocated exactly in minor units. Settlement records are voluntary and never send payment reminders.</Text>
                </Stack>
              ) : null}
              <Button label="Save transaction" loading={create.isPending} disabled={!safeMinor(amount) || !description.trim()} onPress={() => create.mutate(undefined as never)} />
              <Button variant="tertiary" label="Cancel" onPress={() => setFormOpen(false)} />
            </Stack>
          </LifeCard>
        ) : null}

        <LifeSection title="Transactions" subtitle={`${transactions.data.total} in ${formatDate(`${month}-01`, { month: 'long' })}`}>
          {transactions.data.items.length === 0 ? <LifeNotice>No transactions recorded this month.</LifeNotice> : transactions.data.items.map((tx) => (
            <LifeCard key={tx.id}>
              <Stack gap={space.xs}>
                <Row gap={space.sm} align="flex-start">
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Row wrap gap={4}><PrivacyPill visibility={tx.visibility} mine={tx.mine} /><Pill label={tx.kind} tone={tx.kind === 'income' ? 'successSoft' : 'surfaceMuted'} /></Row>
                    <Text weight="semibold">{tx.description}</Text>
                    <Text variant="caption" muted>{tx.category.replaceAll('_', ' ')} · {shortDay(tx.occurredOn)} · {tx.currency}</Text>
                  </Stack>
                  <Money minor={tx.kind === 'refund' ? -tx.amountMinor : tx.amountMinor} currency={tx.currency} />
                  {tx.visibility === 'private' && tx.mine ? <IconButton size={34} icon="trash-outline" label={`Delete ${tx.description}`} onPress={() => removeTx.mutate(tx.id)} /> : null}
                </Row>
                {tx.visibility === 'shared' && tx.allocations.length ? (
                  <Surface tone="surfaceMuted" padded={false}>
                    <Stack gap={2} style={{ padding: space.xs }}>
                      <Text variant="caption" muted>Allocation ({tx.splitMode})</Text>
                      {tx.allocations.map((a) => <Row key={a.userId} style={{ justifyContent: 'space-between' }}><Text variant="small">{a.userId === me?.user.id ? 'You' : partner?.displayName ?? 'Spouse'}</Text><Text variant="small" weight="semibold">{tx.currency} {(a.shareMinor / 100).toFixed(2)}{a.percentageBp !== null ? ` · ${a.percentageBp / 100}%` : ''}</Text></Row>)}
                    </Stack>
                  </Surface>
                ) : null}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        <LifeNotice>This is an organization tool. NOOR Together does not hold, transfer, invest or connect to bank accounts, and does not provide investment advice.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeBudgetsScreen() {
  const c = useLifeColors('finance');
  const toast = useToast();
  const m = monthOf(todayIso());
  const [name, setName] = useState(''); const [start, setStart] = useState(m.start); const [end, setEnd] = useState(m.end); const [visibility, setVisibility] = useState<'shared' | 'personal'>('shared'); const [rollover, setRollover] = useState(false);
  const [selected, setSelected] = useState<string | null>(null); const [cat, setCat] = useState('groceries'); const [planned, setPlanned] = useState('');
  const budgets = useQuery({ queryKey: ['life', 'budgets'], queryFn: () => api.life.finances.budgets({}) });
  const create = useAction(async () => api.life.finances.createBudget({ name: name.trim(), periodStart: start, periodEnd: end, currency: 'USD', visibility, rollover }), { invalidate: [['life']], onDone: (b) => { setName(''); setSelected(b.id); toast({ message: 'Budget created.', tone: 'success' }); } });
  const setCategory = useAction(async () => api.life.finances.setBudgetCategory(selected!, cat, { category: cat, plannedMinor: moneyInputMinor(planned) }), { invalidate: [['life']], onDone: () => setPlanned('') });
  if (budgets.isLoading) return <LifeLoading />;
  if (budgets.isError || !budgets.data) return <LifeError message={errorText(budgets.error)} onRetry={() => void budgets.refetch()} />;
  const active = budgets.data.items.find((b) => b.id === selected);
  return (
    <Screen title="Budgets" subtitle="Gentle planning, clear numbers and no shame-based warnings." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/finances'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="PLANNED VS ACTUAL" title="Monthly budgets" body="Set a shared household budget or a private personal one. Shared budgets only ever count explicitly shared transactions." art="finance" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">New budget</Text>
            <TextField label="Budget name" value={name} onChangeText={setName} placeholder="Our monthly home budget" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Start (YYYY-MM-DD)" value={start} onChangeText={setStart} /></View><View style={{ flex: 1 }}><TextField label="End (YYYY-MM-DD)" value={end} onChangeText={setEnd} /></View></Row>
            <Segmented value={visibility} onChange={setVisibility} label="Budget visibility" options={[{ value: 'shared', label: 'Shared budget', icon: 'people-outline' }, { value: 'personal', label: 'Personal budget', icon: 'lock-closed-outline' }]} />
            <Toggle label="Optional rollover" hint="Carry remaining category amounts from the previous matching budget." value={rollover} onChange={setRollover} />
            <Button label="Create budget" loading={create.isPending} disabled={!name.trim() || end < start} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Our budgets">
          {budgets.data.items.length === 0 ? <LifeNotice>No budgets yet. Start with one or two categories you actually use.</LifeNotice> : budgets.data.items.map((b) => (
            <LifeCard key={b.id} onPress={() => setSelected(selected === b.id ? null : b.id)} label={`Open budget ${b.name}`}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="cardTitle">{b.name}</Text><Text variant="caption" muted>{b.periodStart} – {b.periodEnd} · {b.currency}</Text></Stack><PrivacyPill visibility={b.visibility === 'shared' ? 'shared' : 'private'} mine /></Row>
                <Row style={{ justifyContent: 'space-between' }}><Money minor={b.plannedMinor} currency={b.currency} /><Text variant="small" muted>recorded {b.currency} {(b.actualMinor / 100).toFixed(2)} · {b.remainingMinor >= 0 ? `${b.currency} ${(b.remainingMinor / 100).toFixed(2)} remaining` : `${b.currency} ${(Math.abs(b.remainingMinor) / 100).toFixed(2)} over planned`}</Text></Row>
                {b.categories.map((line) => (
                  <Stack key={line.category} gap={4}>
                    <Row style={{ justifyContent: 'space-between' }}><Text variant="small" weight="semibold">{line.category.replaceAll('_', ' ')}</Text><Text variant="caption" muted>{b.currency} {(line.actualMinor / 100).toFixed(2)} / {(line.plannedMinor / 100).toFixed(2)}{line.overBudget ? ' · over planned' : ''}</Text></Row>
                    <ProgressBar value={line.plannedMinor > 0 ? Math.min(1, line.actualMinor / line.plannedMinor) : line.actualMinor > 0 ? 1 : 0} label={`${line.category} budget used`} color={line.overBudget ? c.gold : c.pal.primary} />
                  </Stack>
                ))}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
        {active ? (
          <LifeSection title={`Plan a category in ${active.name}`}>
            <LifeCard>
              <Stack gap={space.sm}>
                <Select label="Category" value={cat} onChange={setCat} options={EXPENSE_CATEGORIES.map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
                <TextField label={`Planned amount (${active.currency})`} value={planned} onChangeText={setPlanned} keyboardType="decimal-pad" placeholder="400.00" />
                <Button label="Save category plan" loading={setCategory.isPending} disabled={!safeMinor(planned)} onPress={() => setCategory.mutate(undefined as never)} />
              </Stack>
            </LifeCard>
          </LifeSection>
        ) : null}
      </Stack>
    </Screen>
  );
}

export function LifeRecurringScreen() {
  const toast = useToast();
  const c = useLifeColors('finance');
  const [title, setTitle] = useState(''); const [amount, setAmount] = useState(''); const [frequency, setFrequency] = useState<'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'semiannual' | 'annual'>('monthly'); const [nextDue, setNextDue] = useState(todayIso()); const [category, setCategory] = useState('housing'); const [visibility, setVisibility] = useState<'private' | 'shared'>('private');
  const recurring = useQuery({ queryKey: ['life', 'recurring'], queryFn: api.life.finances.recurring });
  const create = useAction(async () => api.life.finances.createRecurring({ title: title.trim(), amountMinor: moneyInputMinor(amount), currency: 'USD', frequency, nextDueDate: nextDue, category, visibility, reminderEnabled: true }), { invalidate: [['life']], onDone: () => { setTitle(''); setAmount(''); } });
  const pay = useAction(async (id: string) => api.life.finances.payRecurring(id, { createTransaction: true }), { invalidate: [['life']], onDone: () => toast({ message: 'Payment confirmed and recorded.', tone: 'success' }) });
  if (recurring.isLoading) return <LifeLoading />;
  if (recurring.isError || !recurring.data) return <LifeError message={errorText(recurring.error)} onRetry={() => void recurring.refetch()} />;
  return (
    <Screen title="Recurring Bills" subtitle="A bill is never marked paid just because its date passed." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/finances'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="BILLS & SUBSCRIPTIONS" title="Recurring expenses" body="Track rent, utilities and subscriptions. Monthly and annual estimates are simple projections from what you entered." art="finance" variant={2} />
        <LifeNotice>Confirm each payment yourself. Duplicate confirmations for the same due date are prevented. Private bills stay invisible to your spouse.</LifeNotice>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add recurring bill</Text>
            <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Rent, electricity, streaming…" />
            <TextField label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="120.00" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><Select label="Frequency" value={frequency} onChange={setFrequency} options={[{ value: 'weekly', label: 'Weekly' }, { value: 'biweekly', label: 'Biweekly' }, { value: 'monthly', label: 'Monthly' }, { value: 'quarterly', label: 'Quarterly' }, { value: 'semiannual', label: 'Every 6 months' }, { value: 'annual', label: 'Annual' }]} /></View></Row>
            <TextField label="Next due date (YYYY-MM-DD)" value={nextDue} onChangeText={setNextDue} />
            <Select label="Category" value={category} onChange={setCategory} options={EXPENSE_CATEGORIES.map((k) => ({ value: k, label: k.replaceAll('_', ' ') }))} />
            <Segmented value={visibility} onChange={setVisibility} label="Visibility" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Shared', icon: 'people-outline' }]} />
            <Button label="Save recurring bill" loading={create.isPending} disabled={!title.trim() || !safeMinor(amount)} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Bills & subscriptions">
          {recurring.data.items.length === 0 ? <LifeNotice>No recurring bills yet.</LifeNotice> : recurring.data.items.map((r) => (
            <LifeCard key={r.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text weight="semibold">{r.title}</Text>
                    <Text variant="caption" muted>{r.category.replaceAll('_', ' ')} · {r.frequency} · next {shortDay(r.nextDueDate)}</Text>
                    <Row wrap gap={4}><PrivacyPill visibility={r.visibility} mine /><Pill label={`≈ ${(r.estimatedMonthlyMinor / 100).toFixed(2)} / mo`} tone="surfaceMuted" /><Pill label={`≈ ${(r.estimatedAnnualMinor / 100).toFixed(2)} / yr`} tone="surfaceMuted" />{r.overdue ? <Pill label="Date passed — not assumed paid" tone="rewardSoft" /> : r.dueSoon ? <Pill label="Due soon" tone="rewardSoft" /> : null}</Row>
                  </Stack>
                  <Money minor={r.amountMinor} currency={r.currency} />
                </Row>
                <Row wrap gap={space.xs}>
                  <Button size="sm" label="Confirm payment" icon="checkmark-circle-outline" loading={pay.isPending} disabled={r.status !== 'active'} onPress={() => pay.mutate(r.id)} />
                  <Button size="sm" variant="tertiary" label={r.status === 'paused' ? 'Resume' : 'Pause'} onPress={async () => { await api.life.finances.updateRecurring(r.id, { status: r.status === 'paused' ? 'active' : 'paused' }); await recurring.refetch(); }} />
                </Row>
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

export function LifeSavingsScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('savings');
  const { colors } = useTheme();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState(''); const [target, setTarget] = useState(''); const [current, setCurrent] = useState(''); const [monthly, setMonthly] = useState(''); const [targetDate, setTargetDate] = useState(''); const [skin, setSkin] = useState('jar'); const [visibility, setVisibility] = useState<'shared' | 'private'>('shared');
  const [contribution, setContribution] = useState(''); const [subtract, setSubtract] = useState(false); const [contributeNote, setContributeNote] = useState('');
  const [returnBp, setReturnBp] = useState('0'); const [scenarioA, setScenarioA] = useState(''); const [scenarioB, setScenarioB] = useState('');
  const goals = useQuery({ queryKey: ['life', 'savings-goals'], queryFn: api.life.finances.savingsGoals });
  const selected = goals.data?.items.find((g) => g.id === selectedId) ?? goals.data?.items[0] ?? null;
  const projection = useQuery({ queryKey: ['life', 'savings-projection', selected?.id, returnBp, scenarioA, scenarioB], queryFn: () => api.life.finances.projection({ goalId: selected!.id, monthlyReturnBasisPoints: Math.max(0, Math.min(2000, Math.round(Number(returnBp) * 100) || 0)), scenarioMonthlyContributions: [safeMinor(scenarioA), safeMinor(scenarioB)].filter((v) => v > 0) }), enabled: Boolean(selected) });
  const create = useAction(async () => api.life.finances.createSavingsGoal({ name: name.trim(), targetMinor: moneyInputMinor(target), currentMinor: current.trim() ? moneyInputMinor(current) : 0, currency: 'USD', targetDate: targetDate.trim() || null, plannedMonthlyMinor: monthly.trim() ? moneyInputMinor(monthly) : null, illustrationKey: skin, visibility }), { invalidate: [['life']], onDone: (g) => { setName(''); setTarget(''); setCurrent(''); setMonthly(''); setTargetDate(''); setSelectedId(g.id); setFormOpen(false); toast({ message: 'Savings goal created. Progress reflects only amounts you record.', tone: 'success' }); } });
  const contribute = useAction(async () => api.life.finances.contribute(selected!.id, { amountMinor: (subtract ? -1 : 1) * moneyInputMinor(contribution), currency: selected!.currency, note: contributeNote.trim() || null }), { invalidate: [['life']], onDone: () => { setContribution(''); setContributeNote(''); setSubtract(false); toast({ message: 'Recorded. NOOR does not hold or move real money.', tone: 'success' }); } });
  if (goals.isLoading) return <LifeLoading />;
  if (goals.isError || !goals.data) return <LifeError message={errorText(goals.error)} onRetry={() => void goals.refetch()} />;
  const pct = selected ? Math.min(1, selected.savedMinor / selected.targetMinor) : 0;
  return (
    <Screen title="Savings Goals" subtitle="Visual progress for the future — from amounts you record by hand." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/finances'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="savings" eyebrow="GROWING" title="What we are saving for" body="A house, a journey, an emergency fund or a dream. The illustration grows only as you manually record progress." art="savings" variant={1}>
          <Button size="sm" label={formOpen ? 'Close' : 'New savings goal'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} />
        </LifeHero>
        <LifeNotice tone="privacy">These are manual records. NOOR Together never holds, transfers or invests money and does not connect to bank accounts. Shared goals and contributions are visible to your spouse only when you mark the goal shared.</LifeNotice>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Goal name" value={name} onChangeText={setName} placeholder="Family holiday, home deposit, Umrah…" />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Target amount" value={target} onChangeText={setTarget} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Already recorded" value={current} onChangeText={setCurrent} keyboardType="decimal-pad" /></View></Row>
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Planned monthly" value={monthly} onChangeText={setMonthly} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Target date (optional)" value={targetDate} onChangeText={setTargetDate} placeholder="2027-12-31" /></View></Row>
              <Select label="Progress illustration" value={skin} onChange={setSkin} options={SAVINGS_SKINS.map((k) => ({ value: k, label: k === 'umrah' ? 'Pilgrimage fund (practical)' : k[0]!.toUpperCase() + k.slice(1) }))} />
              <Segmented value={visibility} onChange={setVisibility} label="Goal visibility" options={[{ value: 'shared', label: 'Shared goal', icon: 'people-outline' }, { value: 'private', label: 'Only me', icon: 'lock-closed-outline' }]} />
              <Button label="Create savings goal" loading={create.isPending} disabled={!name.trim() || !safeMinor(target)} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <Row wrap gap={space.xs}>
          {goals.data.items.map((g) => <Chip key={g.id} label={g.name} selected={selected?.id === g.id} onPress={() => setSelectedId(g.id)} />)}
        </Row>
        {selected ? (
          <>
            <LifeCard tone={c.soft}>
              <Stack gap={space.md}>
                <Row gap={space.md} align="center">
                  <OurLifeArt category="savings" variant={SAVINGS_SKINS.indexOf(selected.illustrationKey) >= 0 ? SAVINGS_SKINS.indexOf(selected.illustrationKey) : 0} size={112} rounded={radius.xl} accessibleLabel={`${selected.name} progress illustration`} />
                  <Stack gap={4} style={{ flex: 1 }}>
                    <Row style={{ justifyContent: 'space-between' }}><Text variant="headline" style={{ flex: 1 }}>{selected.name}</Text><PrivacyPill visibility={selected.visibility} mine={selected.mine} /></Row>
                    <Money minor={selected.savedMinor} currency={selected.currency} variant="numeric" color={c.pal.primary} />
                    <Text variant="small" muted>of {selected.currency} {(selected.targetMinor / 100).toFixed(2)} · {(selected.progressBasisPoints / 100).toFixed(1)}%</Text>
                    <ProgressBar value={pct} label={`${selected.name} progress`} color={c.pal.primary} height={12} />
                    {selected.targetDate ? <Text variant="caption" muted>Target date {formatDate(selected.targetDate)}</Text> : null}
                    {selected.status === 'achieved' ? <Pill label="Target reached — recorded progress" tone="successSoft" icon="sparkles-outline" /> : null}
                  </Stack>
                </Row>
                <Text variant="caption" muted>Illustration shows your manually recorded percentage only — not real money and never religious merit.</Text>
              </Stack>
            </LifeCard>
            <LifeSection title="Record a contribution">
              <LifeCard>
                <Stack gap={space.sm}>
                  <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label={`Amount (${selected.currency})`} value={contribution} onChangeText={setContribution} keyboardType="decimal-pad" placeholder="100.00" /></View></Row>
                  <Toggle label="Subtract an adjustment or withdrawal" value={subtract} onChange={setSubtract} />
                  <TextField label="Note (optional)" value={contributeNote} onChangeText={setContributeNote} placeholder="April savings" />
                  <Button label="Add to recorded savings" icon="add-circle-outline" loading={contribute.isPending} disabled={!safeMinor(contribution)} onPress={() => contribute.mutate(undefined as never)} />
                </Stack>
              </LifeCard>
            </LifeSection>
            <LifeSection title="Contribution history">
              {selected.contributions.length === 0 ? <LifeNotice>No contributions recorded yet.</LifeNotice> : selected.contributions.map((entry) => (
                <Surface key={entry.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={1} style={{ flex: 1 }}><Text variant="small" weight="semibold">{entry.note || (entry.amountMinor >= 0 ? 'Contribution' : 'Adjustment')}</Text><Text variant="caption" muted>{shortDay(entry.contributedOn)}{entry.userId === me?.user.id ? ' · You' : ' · Spouse'}</Text></Stack><Money minor={entry.amountMinor} currency={entry.currency} variant="small" color={entry.amountMinor < 0 ? colors.danger : undefined} /></Row></Surface>
              ))}
            </LifeSection>
            <LifeSection title="Savings projection calculator" subtitle="Deterministic estimates. Default assumption: 0% return.">
              <LifeCard>
                <Stack gap={space.sm}>
                  <TextField label="Hypothetical monthly return % (default 0)" value={returnBp} onChangeText={setReturnBp} keyboardType="decimal-pad" placeholder="0" />
                  <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Scenario A monthly" value={scenarioA} onChangeText={setScenarioA} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Scenario B monthly" value={scenarioB} onChangeText={setScenarioB} keyboardType="decimal-pad" /></View></Row>
                  {projection.data ? (
                    <Stack gap={space.xs}>
                      <Row wrap gap={space.xs}><Pill label={projection.data.assumption.label} tone={projection.data.assumption.monthlyReturnBasisPoints === 0 ? 'successSoft' : 'rewardSoft'} /><Pill label={projection.data.monthsToTarget !== null ? `${projection.data.monthsToTarget} months to target` : 'No completion at this contribution'} tone="surfaceMuted" /><Pill label={`Required / mo ${projection.data.requiredMonthlyContributionMinor !== null ? `${selected.currency} ${(projection.data.requiredMonthlyContributionMinor / 100).toFixed(2)}` : '—'}`} tone="primarySoft" /></Row>
                      <Text variant="small" muted>{projection.data.estimatedCompletionDate ? `Estimated completion ${formatDate(projection.data.estimatedCompletionDate)}.` : ''} Projected at target date {projection.data.projectedAtTargetDateMinor !== null ? `${selected.currency} ${(projection.data.projectedAtTargetDateMinor / 100).toFixed(2)}` : '—'}.</Text>
                      {projection.data.scenarios.map((s, i) => <Text key={i} variant="small" muted>Scenario {i === 0 ? 'A' : 'B'}: {selected.currency} {(s.monthlyContributionMinor / 100).toFixed(2)}/mo → {s.result.monthsToTarget ?? '—'} months{s.result.estimatedCompletionDate ? ` (${formatDate(s.result.estimatedCompletionDate)})` : ''}</Text>)}
                      {projection.data.formula.map((line, i) => <Text key={i} variant="caption" muted>• {line}</Text>)}
                    </Stack>
                  ) : null}
                  <Text variant="caption" muted>Any entered return is a hypothetical assumption, not a guarantee or recommendation of any financial product or investment. The default is zero return.</Text>
                </Stack>
              </LifeCard>
            </LifeSection>
          </>
        ) : <LifeNotice>No savings goals yet. Create one to begin tracking a hope by hand.</LifeNotice>}
      </Stack>
    </Screen>
  );
}

export function LifeReportsScreen() {
  const toast = useToast();
  const c = useLifeColors('finance');
  const m = monthOf(todayIso());
  const [from, setFrom] = useState(m.start); const [to, setTo] = useState(m.end); const [currency, setCurrency] = useState('USD'); const [includePrivate, setIncludePrivate] = useState(false);
  const report = useQuery({ queryKey: ['life', 'finance-report', from, to, currency, includePrivate], queryFn: () => api.life.finances.report({ from, to, currency, includePrivate: includePrivate ? '1' : undefined }) });
  const exportCsv = async () => {
    try { const csv = await api.life.finances.reportCsv({ from, to, currency, includePrivate: includePrivate ? '1' : undefined }); await Share.share({ title: 'NOOR finances export', message: csv }); }
    catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };
  const r = report.data as { from: string; to: string; reportingCurrency: string; includePrivate: boolean; shared: { incomeMinor: number; expenseMinor: number; netMinor: number; transactionCount: number; missingRates: number }; personal: { incomeMinor: number; expenseMinor: number; netMinor: number; transactionCount: number; missingRates: number } | null; missingRates: number; sharedCategories: Array<{ category: string; amountMinor: number; percentBasisPoints: number }>; personalCategories: Array<{ category: string; amountMinor: number; percentBasisPoints: number }> | null; savingsGoals: Array<{ id: string; name: string; targetMinor: number; savedMinor: number; currency: string; visibility: string }>; recurring: Array<{ id: string; title: string; amountMinor: number; currency: string; estimatedMonthlyMinor: number; estimatedAnnualMinor: number; visibility: string }>; householdPurchases: Array<{ id: string; occurredOn: string; description: string; amountMinor: number; currency: string }>; privacyNotice: string } | undefined;
  return (
    <Screen title="Financial Reports" subtitle="Clear shared summaries — private records only when you explicitly include them." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/finances'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="REPORTS & EXPORT" title="Understand the month" body="Shared and personal records are always clearly separated. Exports never include your spouse's private records." art="finance" variant={3} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="From (YYYY-MM-DD)" value={from} onChangeText={setFrom} /></View><View style={{ flex: 1 }}><TextField label="To (YYYY-MM-DD)" value={to} onChangeText={setTo} /></View></Row>
            <Select label="Reporting currency" value={currency} onChange={setCurrency} options={CURRENCY_OPTIONS.map((x) => ({ value: x.value, label: x.value }))} />
            <Toggle label="Include my own private records" hint="Your spouse's private records are never included." value={includePrivate} onChange={setIncludePrivate} />
            <Button label="Export CSV" icon="share-outline" onPress={() => void exportCsv()} />
          </Stack>
        </LifeCard>
        {report.isLoading ? <LifeLoading /> : report.isError || !r ? <LifeError message={errorText(report.error)} onRetry={() => void report.refetch()} /> : (
          <>
            <LifeNotice tone="privacy">{r.privacyNotice}</LifeNotice>
            <LifeSection title="Shared household summary" subtitle={`${r.from} → ${r.to} · ${r.reportingCurrency}`}>
              <LifeCard>
                <Stack gap={space.xs}>
                  <Row style={{ justifyContent: 'space-between' }}><Text>Shared income</Text><Money minor={r.shared.incomeMinor} currency={r.reportingCurrency} variant="small" /></Row>
                  <Row style={{ justifyContent: 'space-between' }}><Text>Shared spending</Text><Money minor={r.shared.expenseMinor} currency={r.reportingCurrency} variant="small" /></Row>
                  <Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">Shared net</Text><Money minor={r.shared.netMinor} currency={r.reportingCurrency} variant="small" /></Row>
                  <Text variant="caption" muted>{r.shared.transactionCount} shared records · {r.missingRates} record(s) without a historical exchange-rate snapshot (not converted with today's rate).</Text>
                </Stack>
              </LifeCard>
              {r.sharedCategories.length ? (
                <LifeTable rows={r.sharedCategories.map((cat) => ({ label: cat.category.replaceAll('_', ' '), value: `${r.reportingCurrency} ${(cat.amountMinor / 100).toFixed(2)} · ${(cat.percentBasisPoints / 100).toFixed(1)}%` }))} />
              ) : null}
            </LifeSection>
            {r.personal ? (
              <LifeSection title="Your private records" subtitle="Only ever your own private records">
                <LifeCard>
                  <Stack gap={space.xs}>
                    <Row style={{ justifyContent: 'space-between' }}><Text>My private income</Text><Money minor={r.personal.incomeMinor} currency={r.reportingCurrency} variant="small" /></Row>
                    <Row style={{ justifyContent: 'space-between' }}><Text>My private spending</Text><Money minor={r.personal.expenseMinor} currency={r.reportingCurrency} variant="small" /></Row>
                    <Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">My private net</Text><Money minor={r.personal.netMinor} currency={r.reportingCurrency} variant="small" /></Row>
                    <Text variant="caption" muted>{r.personal.transactionCount} private records included by your explicit choice.</Text>
                  </Stack>
                </LifeCard>
                {r.personalCategories?.length ? <LifeTable rows={r.personalCategories.map((cat) => ({ label: cat.category.replaceAll('_', ' '), value: `${r.reportingCurrency} ${(cat.amountMinor / 100).toFixed(2)}` }))} /> : null}
              </LifeSection>
            ) : null}
            {r.savingsGoals.length ? <LifeSection title="Savings progress"><LifeTable rows={r.savingsGoals.map((g) => ({ label: `${g.name}${g.visibility === 'shared' ? ' (shared)' : ' (personal)'}`, value: `${g.currency} ${(g.savedMinor / 100).toFixed(2)} / ${(g.targetMinor / 100).toFixed(2)}` }))} /></LifeSection> : null}
            {r.recurring.length ? <LifeSection title="Recurring obligations"><LifeTable rows={r.recurring.map((x) => ({ label: `${x.title}${x.visibility === 'shared' ? ' (shared)' : ' (personal)'}`, value: `${x.currency} ${(x.amountMinor / 100).toFixed(2)} · est. ${(x.estimatedAnnualMinor / 100).toFixed(2)}/yr` }))} /></LifeSection> : null}
            {r.householdPurchases.length ? <LifeSection title="Household purchases"><LifeTable rows={r.householdPurchases.map((x) => ({ label: `${x.description} · ${shortDay(x.occurredOn)}`, value: `${x.currency} ${(x.amountMinor / 100).toFixed(2)}` }))} /></LifeSection> : null}
            <LifeNotice>Charts always have tabular summaries beside them. Historical transactions use their stored exchange-rate snapshot; missing rates are flagged rather than silently converted.</LifeNotice>
          </>
        )}
      </Stack>
    </Screen>
  );
}

function LifeTable({ rows }: { rows: Array<{ label: string; value: string }> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.table, { borderColor: colors.border, backgroundColor: colors.surface }]}>
      {rows.map((row, i) => <View key={`${row.label}-${i}`} style={[styles.tableRow, i > 0 && { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth }]}><Text variant="small" style={{ flex: 1 }}>{row.label}</Text><Text variant="small" weight="semibold">{row.value}</Text></View>)}
    </View>
  );
}

export function LifeObligationsScreen() {
  const c = useLifeColors('finance');
  const [name, setName] = useState(''); const [original, setOriginal] = useState(''); const [remaining, setRemaining] = useState(''); const [due, setDue] = useState(''); const [visibility, setVisibility] = useState<'private' | 'shared'>('private'); const [notes, setNotes] = useState('');
  const [payFor, setPayFor] = useState<string | null>(null); const [payAmount, setPayAmount] = useState('');
  const obligations = useQuery({ queryKey: ['life', 'obligations'], queryFn: api.life.finances.obligations });
  const create = useAction(async () => api.life.finances.createObligation({ name: name.trim(), originalAmountMinor: moneyInputMinor(original), remainingAmountMinor: moneyInputMinor(remaining), currency: 'USD', nextDueDate: due.trim() || null, notes: notes.trim() || null, visibility }), { invalidate: [['life']], onDone: () => { setName(''); setOriginal(''); setRemaining(''); setDue(''); setNotes(''); } });
  const pay = useAction(async (id: string) => api.life.finances.payObligation(id, { amountMinor: moneyInputMinor(payAmount) }), { invalidate: [['life']], onDone: () => { setPayFor(null); setPayAmount(''); } });
  if (obligations.isLoading) return <LifeLoading />;
  if (obligations.isError || !obligations.data) return <LifeError message={errorText(obligations.error)} onRetry={() => void obligations.refetch()} />;
  return (
    <Screen title="Debt Organizer" subtitle="Optional, private and never disclosed automatically." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/finances'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="PRIVATE ORGANIZER" title="Obligations & debts" body="Model repayment schedules privately. No lending, refinancing, collection or financial health scores." art="finance" variant={4} />
        <LifeNotice tone="privacy">{obligations.data.notice}</LifeNotice>
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Add an obligation</Text>
            <TextField label="Name" value={name} onChangeText={setName} placeholder="Study loan, family loan…" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Original amount" value={original} onChangeText={setOriginal} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Remaining" value={remaining} onChangeText={setRemaining} keyboardType="decimal-pad" /></View></Row>
            <TextField label="Next due date (optional)" value={due} onChangeText={setDue} placeholder="2027-01-01" />
            <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />
            <Segmented value={visibility} onChange={setVisibility} label="Obligation visibility" options={[{ value: 'private', label: 'Only me', icon: 'lock-closed-outline' }, { value: 'shared', label: 'Share with spouse', icon: 'people-outline' }]} />
            <Button label="Save obligation" loading={create.isPending} disabled={!name.trim() || !safeMinor(original) || safeMinor(remaining) > safeMinor(original)} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title="Obligations">
          {obligations.data.items.length === 0 ? <LifeNotice>No obligations recorded.</LifeNotice> : obligations.data.items.map((o) => (
            <LifeCard key={o.id}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}><Stack gap={2} style={{ flex: 1 }}><Text weight="semibold">{o.name}</Text><Text variant="caption" muted>{o.currency} remaining {(o.remainingAmountMinor / 100).toFixed(2)} of {(o.originalAmountMinor / 100).toFixed(2)}{o.nextDueDate ? ` · next ${shortDay(o.nextDueDate)}` : ''}</Text><Row wrap gap={4}><PrivacyPill visibility={o.visibility} mine={o.mine} /><Pill label={o.status} tone={o.status === 'settled' ? 'successSoft' : 'surfaceMuted'} /></Row></Stack><Money minor={o.remainingAmountMinor} currency={o.currency} /></Row>
                {o.payments.map((p) => <Text key={p.id} variant="caption" muted>• {shortDay(p.paidOn)} — {o.currency} {(p.amountMinor / 100).toFixed(2)}{p.note ? ` · ${p.note}` : ''}</Text>)}
                {o.remainingAmountMinor > 0 ? <Row gap={space.xs}><Button size="sm" variant="secondary" label="Record repayment" onPress={() => setPayFor(payFor === o.id ? null : o.id)} /></Row> : null}
                {payFor === o.id ? <Row gap={space.xs}><View style={{ flex: 1 }}><TextField label="Repayment amount" value={payAmount} onChangeText={setPayAmount} keyboardType="decimal-pad" /></View><Button size="md" label="Save" loading={pay.isPending} disabled={!safeMinor(payAmount) || safeMinor(payAmount) > o.remainingAmountMinor} onPress={() => pay.mutate(o.id)} /></Row> : null}
              </Stack>
            </LifeCard>
          ))}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  table: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, overflow: 'hidden' },
  tableRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 44 },
});
