/* eslint-disable @typescript-eslint/no-explicit-any */
/** Phase 8.1 — Advanced financial dashboard, cash flow forecast, Future Simulator, calculators, Grocery Assistant, Meal Recommendations and Leftover planner. */
import { radius, space } from '@noor-together/design-tokens';
import { Button, Chip, Pill, ProgressBar, Row, Screen, Segmented, Select, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, Money, todayIso, useLifeColors } from './shared';

function back() { return router.canGoBack() ? router.back() : router.replace('/future/overview'); }
function minor(value: string) { const clean = value.trim().replace(/,/g, ''); if (!/^\d+(\.\d{1,2})?$/.test(clean)) return 0; const [w = '0', f = ''] = clean.split('.'); return Number(w) * 100 + Number(f.padEnd(2, '0')); }
function num(value: string, fallback = 0) { const n = Number(value.replace(/,/g, '')); return Number.isFinite(n) ? n : fallback; }
function addDaysIso(iso: string, days: number) { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); }

/* ---------------------------------------------------------------- Advanced Financial Dashboard ------------- */
export function LifeFinancialDashboardScreen() {
  const [period, setPeriod] = useState<'month' | 'year'>('month');
  const q = useQuery({ queryKey: ['life', 'finance-dashboard', period], queryFn: () => api.life.financePlus.dashboard({ period }) });
  const insights = useQuery({ queryKey: ['life', 'finance-insights'], queryFn: () => api.life.financePlus.insights() });
  const dismiss = useAction((arg: { insightKey: string; asOfDate: string; category: string }) => api.life.financePlus.dismissInsight(arg), { invalidate: [['life', 'finance-insights']] });
  const hide = useAction((v: boolean) => api.life.finances.updatePreferences({ hideAmounts: v }), { invalidate: [['life', 'finance-dashboard'], ['life', 'finances']] });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const hidden = Boolean(d.hideAmounts); const cur = d.currency ?? 'USD';
  const amount = (value: number) => hidden ? '••••' : `${cur} ${(value / 100).toFixed(2)}`;
  const maxFlow = Math.max(1, ...(d.cashflow ?? []).map((p: any) => Math.max(Math.abs(p.incomeMinor ?? 0), Math.abs(p.expenseMinor ?? 0), Math.abs(p.cumulativeMinor ?? 0))));
  return (
    <Screen title="Financial Dashboard" subtitle="Shared and personal financial organization without bank connections or judgement." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="HOUSEHOLD FINANCES" title="Clarity for our money" body={`${d.from} to ${d.to} · ${d.summary?.transactionCount ?? 0} authorized records · rounded integer arithmetic.`} art="finance" variant={0} />
        <Segmented value={period} onChange={setPeriod} label="Reporting period" options={[{ value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} />
        <LifeCard>
          <Stack gap={space.xs}>
            <Row wrap gap={space.xs}><Pill label="Income" tone="successSoft" /><Text weight="semibold">{amount(d.summary?.incomeMinor ?? 0)}</Text></Row>
            <Row wrap gap={space.xs}><Pill label="Expenses" tone="rewardSoft" /><Text weight="semibold">{amount(d.summary?.expenseMinor ?? 0)}</Text></Row>
            <Row wrap gap={space.xs}><Pill label="Net" tone="primarySoft" /><Text weight="semibold">{amount(d.summary?.netMinor ?? 0)}</Text></Row>
            <Row align="center" style={{ justifyContent: 'space-between' }}><Text variant="small" muted>Shared expenses only: {amount(d.summary?.sharedExpenseMinor ?? 0)}</Text><Button size="sm" variant="tertiary" label={hidden ? 'Show amounts' : 'Hide amounts'} onPress={() => hide.mutate(!hidden)} /></Row>
          </Stack>
        </LifeCard>
        <Row wrap gap={space.xs}>
          <Button size="sm" label="Cash flow forecast" onPress={() => router.push('/future/forecast')} />
          <Button size="sm" variant="secondary" label="Future Simulator" onPress={() => router.push('/future/future-simulator')} />
          <Button size="sm" variant="secondary" label="Calculators" onPress={() => router.push('/future/calculators')} />
          <Button size="sm" variant="tertiary" label="Grocery Assistant" onPress={() => router.push('/future/grocery-assistant')} />
        </Row>
        <LifeSection title="Cash flow">
          {(d.cashflow ?? []).slice(-12).map((p: any) => (
            <LifeCard key={p.date}><Stack gap={4}><Row style={{ justifyContent: 'space-between' }}><Text variant="small" weight="semibold">{p.date}</Text><Text variant="small" muted>{hidden ? '••••' : `${amount(p.netMinor)} net`}</Text></Row><View style={{ height: 6, borderRadius: 4, backgroundColor: p.cumulativeMinor >= 0 ? '#286B68' : '#C26868', width: `${Math.max(4, Math.min(100, Math.abs(p.cumulativeMinor) / maxFlow * 100))}%` }} /></Stack></LifeCard>
          ))}
        </LifeSection>
        <LifeSection title="By category">
          {(d.byCategory ?? []).map((cat: any) => <LifeCard key={cat.category}><Stack gap={4}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{String(cat.category).replaceAll('_', ' ')}</Text><Text variant="small" muted>{hidden ? '••••' : amount(cat.amountMinor)} · {(cat.shareBasisPoints / 100).toFixed(1)}%</Text></Row><ProgressBar value={(cat.shareBasisPoints ?? 0) / 10000} /></Stack></LifeCard>)}
        </LifeSection>
        <LifeSection title="Budgets">{(d.budgets ?? []).length === 0 ? <LifeNotice>No budgets for this period yet.</LifeNotice> : (d.budgets ?? []).map((b: any) => <LifeCard key={b.id}><Stack gap={4}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{b.name}</Text><Pill label={b.visibility} tone={b.visibility === 'shared' ? 'primarySoft' : 'surfaceMuted'} /></Row><ProgressBar value={(b.utilizationBasisPoints ?? 0) / 10000} label={`${hidden ? '••••' : `${amount(b.actualMinor)} of ${amount(b.plannedMinor)}`}`} /><Row style={{ justifyContent: 'space-between' }}><Text variant="caption" muted>Remaining {hidden ? '••••' : amount(b.remainingMinor)}</Text><Button size="sm" variant="tertiary" label="Open budgets" onPress={() => router.push('/future/budgets')} /></Row></Stack></LifeCard>)}</LifeSection>
        <LifeSection title="Upcoming shared bills">{(d.upcomingBills ?? []).length === 0 ? <LifeNotice>No shared bills due in the next 30 days.</LifeNotice> : (d.upcomingBills ?? []).map((b: any) => <LifeCard key={b.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{b.title}</Text><Text variant="small" muted>Due {b.dueDate} · {b.category}</Text></Stack><Text weight="semibold">{hidden ? '••••' : amount(b.amountMinor)}</Text></Row></LifeCard>)}</LifeSection>
        <LifeSection title="Savings & goals">
          {(d.savingsGoals ?? []).map((g: any) => <LifeCard key={g.id} onPress={() => router.push({ pathname: '/future/savings-visual', params: { id: g.id } } as never)} label={`Open savings visual ${g.name}`}><Stack gap={4}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{g.name}</Text><Pill label={g.visibility} tone="surfaceMuted" /></Row><ProgressBar value={(g.progressBasisPoints ?? 0) / 10000} label={`${(g.progressBasisPoints / 100).toFixed(0)}%`} /></Stack></LifeCard>)}
          {(d.goals ?? []).map((g: any) => <LifeCard key={g.id}><Row style={{ justifyContent: 'space-between' }}><Text>{g.title}</Text><Pill label={`${g.progress ?? 0}%`} tone="primarySoft" /></Row></LifeCard>)}
        </LifeSection>
        <LifeSection title="Financial insights" subtitle="Transparent rule-based observations with calculations behind each one.">
          {(insights.data?.items ?? []).length === 0 ? <LifeNotice>No insights right now.</LifeNotice> : (insights.data?.items ?? []).map((i: any) => (
            <LifeCard key={i.key}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{i.title}</Text><Pill label={String(i.category).replaceAll('_', ' ')} tone="primarySoft" /></Row><Text variant="small" muted>{i.explanation}</Text><Text variant="caption" muted>Calculation: {i.calculation}</Text><Row wrap gap={space.xs}><Button size="sm" variant="tertiary" label="Dismiss" onPress={() => dismiss.mutate({ insightKey: i.key, asOfDate: i.asOfDate ?? todayIso(), category: i.category })} />{i.category === 'bill' || i.category === 'subscription' ? <Button size="sm" variant="tertiary" label="Open bills" onPress={() => router.push('/future/recurring')} /> : null}</Row></Stack></LifeCard>
          ))}
          <LifeNotice tone="privacy">{insights.data?.notice ?? 'Insights are not scores or financial advice.'}</LifeNotice>
        </LifeSection>
        <LifeNotice tone="privacy">{d.privacyNotice}</LifeNotice>
        <LifeNotice>{d.definitionsNote}</LifeNotice>
        <LifeSection title="Annual overview">
          {(d.annualOverview?.months ?? []).map((m: any) => <LifeCard key={m.month}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{m.month}</Text><Text variant="small" muted>{hidden ? '••••' : `${amount(m.incomeMinor)} in · ${amount(m.expenseMinor)} out`}</Text></Row></LifeCard>)}
        </LifeSection>
        <LifeSection title="Manual accounts">
          {(d.accounts ?? []).length === 0 ? <LifeNotice>No manual accounts yet. NOOR Together never connects to banks.</LifeNotice> : (d.accounts ?? []).map((a: any) => <LifeCard key={a.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{a.name}</Text><Text variant="small" muted>{a.kind} · {a.visibility}</Text></Stack><Text weight="semibold">{a.currency} {a.openingBalanceMinor / 100}</Text></Row></LifeCard>)}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Cash Flow Forecast ----------------------- */
export function LifeForecastScreen() {
  const toast = useToast(); const [horizon, setHorizon] = useState<'30d' | '90d' | '6m' | '12m'>('30d'); const [opening, setOpening] = useState(''); const [incomeLabel, setIncomeLabel] = useState(''); const [incomeAmount, setIncomeAmount] = useState(''); const [incomeDate, setIncomeDate] = useState(addDaysIso(todayIso(), 5)); const [result, setResult] = useState<any>(null);
  const q = useQuery({ queryKey: ['life', 'forecast', 'snapshots'], queryFn: api.life.financePlus.forecastSnapshots });
  const run = useAction(async () => {
    const expectedIncomes = incomeLabel.trim() && minor(incomeAmount) > 0 ? [{ label: incomeLabel.trim(), amountMinor: minor(incomeAmount), date: incomeDate, certainty: 'estimated' as const }] : [];
    const res = await api.life.financePlus.forecast({ horizon, openingBalanceMinor: opening.trim() ? minor(opening) : undefined, expectedIncomes });
    setResult(res); return res;
  }, { invalidate: [['life', 'forecast']], onDone: () => toast({ message: 'Forecast calculated deterministically.', tone: 'success' }) });
  const f: any = result?.forecast;
  return (
    <Screen title="Cash Flow Forecast" subtitle="Distinguishes recorded transactions, confirmed obligations, planned items and estimated future amounts." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="FORECAST" title="A clearer view ahead" body="Built only from your authorized records and assumptions. Projections are not guaranteed future balances." art="finance" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Select label="Horizon" value={horizon} onChange={setHorizon} options={[{ value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: '6m', label: '6 months' }, { value: '12m', label: '12 months' }]} />
            <TextField label="Opening balance (optional — else manual accounts sum)" value={opening} onChangeText={setOpening} placeholder="e.g. 5000.00" />
            <TextField label="Expected income label (optional)" value={incomeLabel} onChangeText={setIncomeLabel} placeholder="Salary" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Amount (e.g. 5000.00)" value={incomeAmount} onChangeText={setIncomeAmount} /></View><View style={{ flex: 1 }}><TextField label="Expected date" value={incomeDate} onChangeText={setIncomeDate} /></View></Row>
            <LifeNotice>Expected income is always treated as estimated — never assumed received.</LifeNotice>
            <Button label="Calculate forecast" icon="trending-up-outline" loading={run.isPending} onPress={() => run.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {f ? (
          <LifeSection title={`Forecast ${result.forecast.startDate} → ${result.forecast.endDate}`}>
            <LifeCard><Stack gap={4}>
              <Row style={{ justifyContent: 'space-between' }}><Text>Recorded balance</Text><Text weight="semibold">{(f.endingBalances.recordedMinor / 100).toFixed(2)}</Text></Row>
              <Row style={{ justifyContent: 'space-between' }}><Text>Committed (recorded + confirmed)</Text><Text weight="semibold">{(f.endingBalances.committedMinor / 100).toFixed(2)}</Text></Row>
              <Row style={{ justifyContent: 'space-between' }}><Text>Planned balance</Text><Text weight="semibold">{(f.endingBalances.plannedMinor / 100).toFixed(2)}</Text></Row>
              <Row style={{ justifyContent: 'space-between' }}><Text>Projected balance (incl. estimates)</Text><Text weight="semibold">{(f.endingBalances.projectedMinor / 100).toFixed(2)}</Text></Row>
              <Text variant="small" muted>Lowest projected balance: {(f.lowestProjectedBalanceMinor / 100).toFixed(2)} on {f.lowestProjectedDate}{f.firstNegativeDate ? ` · first negative on ${f.firstNegativeDate}` : ' · no negative projected balance'}</Text>
            </Stack></LifeCard>
            <LifeSection title="Occurrences">
              {(f.occurrences ?? []).slice(0, 20).map((o: any) => <LifeCard key={`${o.date}:${o.sourceId}:${o.signedAmountMinor}`}><Row wrap gap={space.xs} align="center"><Pill label={o.certainty} tone={o.certainty === 'recorded' ? 'successSoft' : o.certainty === 'confirmed' ? 'primarySoft' : 'surfaceMuted'} /><Text weight="semibold" style={{ flex: 1 }}>{o.label}</Text><Text variant="small" muted>{o.date} · {o.signedAmountMinor >= 0 ? '+' : ''}{(o.signedAmountMinor / 100).toFixed(2)}</Text></Row></LifeCard>)}
            </LifeSection>
            <LifeNotice>{f.disclaimer}</LifeNotice>
            <LifeNotice tone="privacy">{f.assumptions?.join(' ')}</LifeNotice>
            {result.excludedCurrencyRecords ? <LifeNotice>Excluded {result.excludedCurrencyRecords} records in other currencies.</LifeNotice> : null}
          </LifeSection>
        ) : null}
        <LifeSection title="Saved snapshots">
          {(q.data?.items ?? []).length === 0 ? <LifeNotice>No saved snapshots yet.</LifeNotice> : (q.data?.items ?? []).map((s: any) => <LifeCard key={s.id}><Row style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{s.currency} · {s.horizon_days} days from {s.start_date}</Text><Text variant="small" muted>Projected end {(Number(s.ending_projected_minor ?? 0) / 100).toFixed(2)}</Text></Stack><Pill label="Private" tone="surfaceMuted" /></Row></LifeCard>)}
        </LifeSection>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Future Simulator ------------------------- */
export function LifeFutureSimulatorScreen() {
  const toast = useToast(); const [name, setName] = useState(''); const [initial, setInitial] = useState('0'); const [income, setIncome] = useState('0'); const [expenses, setExpenses] = useState('0'); const [contributions, setContributions] = useState('0'); const [horizon, setHorizon] = useState('12'); const [returnBp, setReturnBp] = useState('0'); const [selected, setSelected] = useState<string[]>([]); const [comparison, setComparison] = useState<any>(null); const [override, setOverride] = useState('');
  const q = useQuery({ queryKey: ['life', 'scenarios'], queryFn: () => api.life.financePlus.scenarios({}) });
  const create = useAction(async () => {
    const res = await api.life.financePlus.createScenario({ name: name.trim(), visibility: 'shared', currency: 'USD', horizonMonths: Math.max(1, Math.min(240, num(horizon, 12))), assumptions: { initialSavingsMinor: minor(initial), monthlyIncomeMinor: minor(income), monthlyExpensesMinor: minor(expenses), monthlyContributionsMinor: minor(contributions), annualReturnBasisPoints: Math.max(0, Math.min(3000, num(returnBp, 0))), oneTimeEvents: [], goals: [] } });
    return res;
  }, { invalidate: [['life', 'scenarios']], onDone: () => { setName(''); toast({ message: 'Scenario saved. Default return is zero unless you entered a hypothetical rate.', tone: 'success' }); } });
  const compare = useAction(async () => {
    if (selected.length < 2) throw new Error('Choose two scenarios to compare');
    const res = await api.life.financePlus.compareScenarios({ baseScenarioId: selected[0], scenarioIds: [selected[1]] });
    setComparison(res); return res;
  }, { onDone: () => toast({ message: 'Scenarios compared.', tone: 'success' }) });
  const simulate = useAction(async (id: string) => api.life.financePlus.simulateScenario(id, override.trim() ? { overrides: { monthlyContributionsMinor: minor(override) } } : {}), { onDone: () => toast({ message: 'Preview simulated. Nothing was saved.', tone: 'success' }) });
  const items: any[] = (q.data as any)?.items ?? [];
  return (
    <Screen title="Future Simulator" subtitle="Model hypothetical life scenarios with fixed-precision calculations and explicit assumptions." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="FUTURE SIMULATOR" title="What if we…" body="Move home, buy a vehicle, increase savings, plan Hajj or Umrah, fund education. Default return is 0%; no products are recommended." art="dream" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">New scenario</Text>
            <TextField label="Scenario name" value={name} onChangeText={setName} placeholder="Move into a new home" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Initial savings" value={initial} onChangeText={setInitial} /></View><View style={{ flex: 1 }}><TextField label="Monthly income" value={income} onChangeText={setIncome} /></View></Row>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Monthly expenses" value={expenses} onChangeText={setExpenses} /></View><View style={{ flex: 1 }}><TextField label="Monthly savings contribution" value={contributions} onChangeText={setContributions} /></View></Row>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Horizon (months)" value={horizon} onChangeText={setHorizon} /></View><View style={{ flex: 1 }}><TextField label="Hypothetical annual return (basis points, 0 = none)" value={returnBp} onChangeText={setReturnBp} /></View></Row>
            <Button label="Save scenario" loading={create.isPending} disabled={!name.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title={`Saved scenarios (${items.length})`}>
          {items.length === 0 ? <LifeNotice>No scenarios yet. Create one above to compare futures.</LifeNotice> : items.map((s: any) => {
            const ending = s.result?.summary?.endingBalanceMinor ?? 0; const isSel = selected.includes(s.id);
            const startMinor = Number(s.assumptions?.initialSavingsMinor ?? 0);
            const contributedMinor = startMinor + Number(s.assumptions?.monthlyContributionsMinor ?? 0) * Number(s.horizonMonths ?? 0);
            const progress = contributedMinor > 0 ? Math.max(0, Math.min(1, ending / contributedMinor)) : ending > 0 ? 1 : 0;
            return (
              <LifeCard key={s.id}>
                <Stack gap={space.xs}>
                  <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{s.name}</Text><Pill label={s.visibility} tone={s.visibility === 'shared' ? 'primarySoft' : 'surfaceMuted'} /><Pill label={`${s.horizonMonths} months`} tone="surfaceMuted" /></Row>
                  <Text variant="small" muted>Starting savings {Number(s.assumptions?.initialSavingsMinor ?? 0) / 100} · monthly contribution {Number(s.assumptions?.monthlyContributionsMinor ?? 0) / 100} · return {Number(s.assumptions?.annualReturnBasisPoints ?? 0) / 100}%</Text>
                  <ProgressBar value={progress} label={`Estimated ending savings ${(ending / 100).toFixed(2)}`} />
                  {(s.result?.goalEstimates ?? []).map((g: any) => <Text key={g.name} variant="small" muted>{g.name}: {g.estimatedMonth === null ? 'not reached within horizon' : `estimated month ${g.estimatedMonth}`}{g.shortfallAtTargetMonthMinor ? ` · shortfall ${(g.shortfallAtTargetMonthMinor / 100).toFixed(2)}` : ''}</Text>)}
                  <Text variant="caption" muted>{s.result?.assumptions?.note}</Text>
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant={isSel ? 'primary' : 'secondary'} label={isSel ? 'Selected' : 'Select for compare'} onPress={() => setSelected(isSel ? selected.filter((x) => x !== s.id) : [...selected.filter((x) => x === selected[0] || selected.length < 1), s.id].slice(0, 2))} />
                    <Button size="sm" variant="tertiary" label="Preview contribution change" loading={simulate.isPending} onPress={() => simulate.mutate(s.id)} />
                  </Row>
                </Stack>
              </LifeCard>
            );
          })}
          <TextField label="Preview override: new monthly contribution" value={override} onChangeText={setOverride} placeholder="e.g. 800.00" />
          <Button label="Compare selected scenarios" icon="git-compare-outline" loading={compare.isPending} disabled={selected.length < 2} onPress={() => compare.mutate(undefined as never)} />
        </LifeSection>
        {comparison ? (
          <LifeSection title="Comparison">
            <LifeCard><Stack gap={4}><Text weight="semibold">Base: {(comparison.comparison.base.summary.endingBalanceMinor / 100).toFixed(2)} ending</Text>{(comparison.comparison.scenarios ?? []).map((s: any) => <Text key={s.name} variant="small">• {s.name}: {(s.summary.endingBalanceMinor / 100).toFixed(2)} ending · difference {s.differenceFromBaseEndingBalanceMinor >= 0 ? '+' : ''}{(s.differenceFromBaseEndingBalanceMinor / 100).toFixed(2)}</Text>)}<Text variant="caption" muted>{comparison.comparison.disclaimer}</Text></Stack></LifeCard>
          </LifeSection>
        ) : null}
        <LifeNotice>Illustrative only. Return assumptions are hypothetical and not guaranteed; no financial products are recommended.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Financial Calculators -------------------- */
const CALC_FIELDS: Record<string, Array<{ key: string; label: string; placeholder?: string }>> = {
  savings_target: [{ key: 'targetMinor', label: 'Target (cents/minor units)' }, { key: 'currentMinor', label: 'Current savings (minor units)' }, { key: 'monthlyContributionMinor', label: 'Monthly contribution (minor units)' }, { key: 'annualReturnBasisPoints', label: 'Hypothetical annual return (bp, optional)' }],
  monthly_contribution: [{ key: 'targetMinor', label: 'Target (minor units)' }, { key: 'currentMinor', label: 'Current savings (minor units)' }, { key: 'months', label: 'Months' }, { key: 'annualReturnBasisPoints', label: 'Hypothetical return (bp, optional)' }],
  household_affordability: [{ key: 'monthlyNetIncomeMinor', label: 'Monthly net income (minor units)' }, { key: 'monthlyEssentialExpensesMinor', label: 'Essential expenses (minor units)' }, { key: 'monthlyDebtPaymentsMinor', label: 'Existing debt payments (minor units)' }, { key: 'proposedNewPaymentMinor', label: 'Proposed new payment (minor units)' }],
  expense_allocation: [{ key: 'totalMinor', label: 'Total (minor units)' }, { key: 'mode', label: 'Mode (equal/percentage/custom)' }, { key: 'participantCount', label: 'Participants' }, { key: 'percentages', label: 'Percentages JSON array (bp)', placeholder: '[6000,4000]' }, { key: 'amounts', label: 'Amounts JSON array', placeholder: '[600,400]' }],
  emergency_fund: [{ key: 'monthlyEssentialExpensesMinor', label: 'Monthly essentials (minor units)' }, { key: 'months', label: 'Months of cover' }, { key: 'currentSavingsMinor', label: 'Current savings (minor units)' }],
  trip_budget: [{ key: 'travelers', label: 'Travelers' }, { key: 'nights', label: 'Nights' }, { key: 'transportMinorPerPerson', label: 'Transport per person (minor units)' }, { key: 'accommodationMinorPerNight', label: 'Accommodation per night (minor units)' }, { key: 'foodMinorPerPersonPerDay', label: 'Food per person per day (minor units)' }, { key: 'activitiesMinorPerPerson', label: 'Activities per person (minor units)' }, { key: 'bufferBasisPoints', label: 'Buffer (bp)' }],
  renovation_budget: [{ key: 'rooms', label: 'Rooms JSON array', placeholder: '[{"room":"Kitchen","materialsMinor":500000,"labourMinor":300000}]' }, { key: 'permitFeesMinor', label: 'Permit fees (minor units)' }],
  subscription_costs: [{ key: 'subscriptions', label: 'Subscriptions JSON array', placeholder: '[{"title":"Streaming","amountMinor":5000,"frequency":"monthly"}]' }],
  annual_household_expenses: [{ key: 'monthlyExpenses', label: 'Monthly expenses JSON array', placeholder: '[{"category":"rent","amountMinor":100000}]' }, { key: 'annualOneOffs', label: 'Annual one-offs JSON array', placeholder: '[{"category":"insurance","amountMinor":60000}]' }],
  debt_repayment_schedule: [{ key: 'principalMinor', label: 'Principal (minor units)' }, { key: 'annualInterestBasisPoints', label: 'Hypothetical annual interest (bp)' }, { key: 'monthlyPaymentMinor', label: 'Monthly payment (minor units)' }],
};

export function LifeCalculatorsScreen() {
  const toast = useToast(); const [key, setKey] = useState('emergency_fund'); const [values, setValues] = useState<Record<string, string>>({}); const [result, setResult] = useState<any>(null); const [presetName, setPresetName] = useState('');
  const q = useQuery({ queryKey: ['life', 'calculators'], queryFn: api.life.financePlus.calculators });
  const run = useAction(async () => {
    const fields = CALC_FIELDS[key] ?? [];
    const input: Record<string, unknown> = {};
    for (const field of fields) {
      const raw = (values[field.key] ?? '').trim(); if (!raw) continue;
      if (raw.startsWith('[') || raw.startsWith('{')) input[field.key] = JSON.parse(raw);
      else if (field.key === 'mode') input[field.key] = raw;
      else input[field.key] = Number(raw);
    }
    const res = await api.life.financePlus.runCalculator(key, input); setResult(res); return res;
  }, { onDone: () => toast({ message: 'Educational calculation complete.', tone: 'success' }) });
  const savePreset = useAction(async () => {
    const fields = CALC_FIELDS[key] ?? []; const input: Record<string, unknown> = {};
    for (const field of fields) { const raw = (values[field.key] ?? '').trim(); if (!raw) continue; input[field.key] = raw.startsWith('[') ? JSON.parse(raw) : field.key === 'mode' ? raw : Number(raw); }
    return api.life.financePlus.saveCalculatorPreset({ calculatorKey: key, name: presetName.trim(), inputs: input });
  }, { invalidate: [['life', 'calculators']], onDone: () => { setPresetName(''); toast({ message: 'Scenario saved.', tone: 'success' }); } });
  const removePreset = useAction((id: string) => api.life.financePlus.deleteCalculatorPreset(id), { invalidate: [['life', 'calculators']] });
  const defs: any[] = (q.data as any)?.items ?? []; const presets: any[] = (q.data as any)?.presets ?? [];
  return (
    <Screen title="Financial Calculators" subtitle="Reusable educational calculators with formulas and assumptions clearly shown." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="finance" eyebrow="CALCULATORS" title="Understand the numbers" body="Savings targets, emergency funds, trip and renovation budgets, subscriptions, annual expenses and hypothetical repayment schedules." art="finance" variant={2} />
        <Select label="Calculator" value={key} onChange={(v) => { setKey(v); setResult(null); setValues({}); }} options={defs.map((d: any) => ({ value: d.key, label: d.title }))} />
        <LifeCard><Stack gap={space.sm}>{(CALC_FIELDS[key] ?? []).map((f) => <TextField key={f.key} label={f.label} placeholder={f.placeholder} value={values[f.key] ?? ''} onChangeText={(v) => setValues({ ...values, [f.key]: v })} />)}<Button label="Calculate" icon="calculator-outline" loading={run.isPending} onPress={() => run.mutate(undefined as never)} /></Stack></LifeCard>
        {result ? (
          <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">{defs.find((d: any) => d.key === key)?.title ?? key}</Text>{Object.entries(result.result ?? {}).filter(([, v]) => typeof v !== 'object').map(([k, v]) => <Row key={k} style={{ justifyContent: 'space-between' }}><Text variant="small">{k.replaceAll('_', ' ')}</Text><Text weight="semibold">{String(v)}</Text></Row>)}<Text variant="caption" muted>Formulas:</Text>{(result.formula ?? []).map((line: string, i: number) => <Text key={i} variant="small" muted>• {line}</Text>)}<Text variant="caption" muted>Assumptions: {(result.assumptions ?? []).join(' ')}</Text><LifeNotice>{result.notice}</LifeNotice></Stack></LifeCard>
        ) : null}
        <LifeCard><Stack gap={space.sm}><Text variant="cardTitle">Save this scenario</Text><TextField label="Scenario name" value={presetName} onChangeText={setPresetName} placeholder="Emergency fund check" /><Button size="sm" variant="secondary" label="Save scenario" loading={savePreset.isPending} disabled={!presetName.trim()} onPress={() => savePreset.mutate(undefined as never)} /></Stack></LifeCard>
        <LifeSection title="Saved scenarios">{presets.length === 0 ? <LifeNotice>No saved calculator scenarios yet.</LifeNotice> : presets.map((p: any) => <LifeCard key={p.id}><Row align="center" style={{ justifyContent: 'space-between' }}><Stack gap={2}><Text weight="semibold">{p.name}</Text><Text variant="small" muted>{String(p.calculatorKey).replaceAll('_', ' ')} · {p.visibility}</Text></Stack><Button size="sm" variant="tertiary" label="Delete" onPress={() => removePreset.mutate(p.id)} /></Row></LifeCard>)}</LifeSection>
        <LifeNotice>Educational planning only — not financial, legal, tax or investment advice. No loans, investments or payments are offered.</LifeNotice>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Grocery Assistant ------------------------ */
export function LifeGroceryAssistantScreen() {
  const toast = useToast(); const [from, setFrom] = useState(todayIso()); const [to, setTo] = useState(addDaysIso(todayIso(), 6)); const [pantry, setPantry] = useState<any[]>([]); const [confirmed, setConfirmed] = useState<string[]>([]); const [preview, setPreview] = useState<any>(null);
  const lists = useQuery({ queryKey: ['life', 'shopping', 'lists'], queryFn: api.life.shopping.lists });
  const pantryQuery = useQuery({ queryKey: ['life', 'pantry'], queryFn: () => api.life.pantry.list({}) });
  const [listId, setListId] = useState('');
  const generate = useAction(async () => {
    const res = await api.life.grocery.generate({ from, to, listId: listId || undefined, pantryConfirmedIds: confirmed });
    setPreview(res); setPantry(res.pantryNeedsConfirmation ?? []); return res;
  }, { onDone: (res: any) => toast({ message: res.items?.length ? `${res.items.length} aggregated items ready to review.` : 'Nothing new to add — check warnings.', tone: 'success' }) });
  const confirm = useAction(async () => api.life.grocery.confirm(preview.recordId, { items: preview.items?.map((i: any) => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: i.category, estimatedPriceMinor: i.estimatedPriceMinor })) }), { invalidate: [['life']], onDone: () => { toast({ message: 'Items added to the shopping list without duplicates.', tone: 'success' }); setPreview(null); } });
  const listsItems: any[] = (lists.data as any)?.items ?? [];
  return (
    <Screen title="Grocery Assistant" subtitle="Turn planned recipes into one clean list with ingredient aggregation, unit conversion and confirmed pantry deduction." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="shopping" eyebrow="GROCERY ASSISTANT" title="From meal plan to market list" body="Compatible units merge; incompatible units stay separate. Pantry quantities are deducted only when you confirm them." art="shopping" variant={0} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="From date" value={from} onChangeText={setFrom} /></View><View style={{ flex: 1 }}><TextField label="To date" value={to} onChangeText={setTo} /></View></Row>
            <Select label="Target shopping list" value={listId} onChange={setListId} options={[{ value: '', label: 'Default shared list' }, ...listsItems.map((l: any) => ({ value: l.id, label: `${l.name}${l.kind === 'shared' ? ' · shared' : ' · personal'}` }))]} />
            <Text variant="small" muted>Confirm pantry quantities to deduct (optional):</Text>
            <Row wrap gap={space.xs}>{(pantryQuery.data?.items ?? []).slice(0, 12).map((p: any) => <Chip key={p.id} label={`${p.name}${p.quantity !== null ? ` (${p.quantity} ${p.unit ?? ''})` : ''}`} selected={confirmed.includes(p.id)} onPress={() => setConfirmed(confirmed.includes(p.id) ? confirmed.filter((x) => x !== p.id) : [...confirmed, p.id])} />)}</Row>
            <Button label="Generate grocery preview" icon="cart-outline" loading={generate.isPending} onPress={() => generate.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {preview ? (
          <LifeSection title={`Preview (${preview.items?.length ?? 0} items)`} subtitle={`Estimated total ${(preview.estimatedTotalMinor / 100).toFixed(2)} ${preview.currency ?? ''}`}>
            {(preview.items ?? []).map((item: any) => <LifeCard key={item.normalizedName ?? item.name}><Stack gap={2}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{item.name}</Text><Text variant="small" muted>{item.displayQuantity ?? `${item.quantity ?? ''} ${item.unit ?? ''}`}</Text></Row><Text variant="caption" muted>{String(item.category ?? '').replaceAll('_', ' ')} · {item.sources?.length ?? 0} recipe source(s){item.pantryDeductedFrom ? ` · pantry: ${item.pantryDeductedFrom}` : ''}</Text>{item.shortfall ? <Text variant="small" muted>{item.shortfall}</Text> : null}</Stack></LifeCard>)}
            {(preview.duplicatesSkipped ?? []).length ? <LifeNotice>Already on list (skipped): {(preview.duplicatesSkipped ?? []).map((d: any) => d.name).join(', ')}</LifeNotice> : null}
            {(preview.incompatible ?? []).length ? <LifeNotice>Incompatible units kept separate for review: {(preview.incompatible ?? []).map((x: any) => x.name).join(', ')}</LifeNotice> : null}
            {(preview.notices ?? []).map((n: string, i: number) => <LifeNotice key={i}>{n}</LifeNotice>)}
            <Button label="Confirm & add to shopping list" icon="checkmark-outline" loading={confirm.isPending} onPress={() => confirm.mutate(undefined as never)} />
            <LifeNotice tone="privacy">Nothing is purchased automatically. Review quantities, allergens and suitability yourself.</LifeNotice>
          </LifeSection>
        ) : null}
        <LifeSection title="Pantry needs confirmation">
          {pantry.length === 0 ? <LifeNotice>No unconfirmed pantry quantities in the current preview.</LifeNotice> : pantry.map((p: any) => <LifeCard key={p.pantryId}><Row align="center" style={{ justifyContent: 'space-between' }}><Text>{p.name}: {p.quantity} {p.unit ?? ''}</Text><Button size="sm" variant="secondary" label="Confirm deduction" onPress={() => { setConfirmed([...confirmed, p.pantryId]); toast({ message: 'Confirmed for the next preview generation.', tone: 'success' }); }} /></Row></LifeCard>)}
        </LifeSection>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Open shopping lists" onPress={() => router.push('/future/shopping')} /><Button size="sm" variant="tertiary" label="Meal recommendations" onPress={() => router.push('/future/meal-recommendations')} /><Button size="sm" variant="tertiary" label="Leftovers" onPress={() => router.push('/future/leftovers')} /></Row>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Meal Recommendations --------------------- */
export function LifeMealRecommendationsScreen() {
  const toast = useToast(); const [weekStart, setWeekStart] = useState(todayIso()); const [runId, setRunId] = useState(''); const [suggestions, setSuggestions] = useState<any[]>([]);
  const prefs = useQuery({ queryKey: ['life', 'meal-preferences'], queryFn: api.life.grocery.mealPreferences });
  const [cuisines, setCuisines] = useState(''); const [dietary, setDietary] = useState(''); const [allergies, setAllergies] = useState(''); const [servings, setServings] = useState('2'); const [ramadan, setRamadan] = useState(false);
  const savePrefs = useAction(async () => api.life.grocery.updateMealPreferences({ cuisines: cuisines.split(',').map((s) => s.trim()).filter(Boolean), dietary: dietary.split(',').map((s) => s.trim()).filter(Boolean), allergies: allergies.split(',').map((s) => s.trim()).filter(Boolean), servings: Math.max(1, num(servings, 2)), ramadanMode: ramadan }), { invalidate: [['life', 'meal-preferences']], onDone: () => toast({ message: 'Meal preferences saved.', tone: 'success' }) });
  const recommend = useAction(async () => { const res: any = await api.life.grocery.recommendMeals({ weekStart, days: 7 }); setRunId(res.runId); setSuggestions(res.suggestions ?? []); return res; }, { invalidate: [['life', 'meal-recommendations']], onDone: () => toast({ message: 'Deterministic weekly suggestions generated.', tone: 'success' }) });
  const accept = useAction((s: any) => api.life.grocery.acceptMeals({ runId, suggestions: [{ day: s.day, meal: s.meal, recipeId: s.recipeId }] }), { invalidate: [['life', 'meals']], onDone: () => toast({ message: 'Meal added to your shared plan.', tone: 'success' }) });
  const replace = useAction(async (s: any) => { const res: any = await api.life.grocery.replaceMeal({ day: s.day, slot: s.meal, replaceRecipeId: s.recipeId, currentSuggestions: suggestions }); setSuggestions(suggestions.map((x) => x.day === s.day && x.meal === s.meal ? res.suggestion : x)); return res; });
  const p: any = prefs.data;
  return (
    <Screen title="Meal Recommendations" subtitle="Deterministic suggestions from your explicit preferences, time, budget, pantry and variety — no AI inference." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="meal" eyebrow="WEEKLY MEALS" title="A gentle plan for the week" body="No medical or nutritional claims. Recommendations never guarantee allergen-free or halal-certified food — verify ingredients yourself." art="food" variant={1} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Recommendation preferences</Text>
            <TextField label="Cuisines (comma separated)" value={cuisines || (p?.cuisines ?? []).join(', ')} onChangeText={setCuisines} placeholder="Mediterranean, South Asian" />
            <TextField label="Dietary preferences (comma separated)" value={dietary || (p?.dietary ?? []).join(', ')} onChangeText={setDietary} placeholder="vegetarian" />
            <TextField label="Allergies to filter out (comma separated)" value={allergies || (p?.allergies ?? []).join(', ')} onChangeText={setAllergies} placeholder="peanut, dairy" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Servings" value={servings || String(p?.servings ?? 2)} onChangeText={setServings} /></View><View style={{ flex: 1 }}><TextField label="Week start" value={weekStart} onChangeText={setWeekStart} /></View></Row>
            <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Save preferences" loading={savePrefs.isPending} onPress={() => savePrefs.mutate(undefined as never)} /><Button size="sm" variant={ramadan ? 'primary' : 'tertiary'} label="Ramadan mode (suhoor & iftar)" onPress={() => setRamadan(!ramadan)} /></Row>
            <Button label="Suggest 7 days of meals" icon="sparkles-outline" loading={recommend.isPending} onPress={() => recommend.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        {suggestions.length ? (
          <LifeSection title="Weekly suggestions" subtitle="Review reasons and warnings; replace or accept individually.">
            {suggestions.map((s: any) => (
              <LifeCard key={`${s.day}:${s.meal}`}>
                <Stack gap={4}>
                  <Row wrap gap={space.xs}><Text variant="cardTitle" style={{ flex: 1 }}>{s.title}</Text><Pill label={s.meal} tone="primarySoft" /><Pill label={s.day} tone="surfaceMuted" /></Row>
                  <Text variant="small" muted>{(s.reasons ?? []).join(' · ')}</Text>
                  {(s.warnings ?? []).map((w: string, i: number) => <Text key={i} variant="caption" muted>Warning: {w}</Text>)}
                  <Row wrap gap={space.xs}>
                    {s.recipeId ? <Button size="sm" label="Add to meal plan" onPress={() => accept.mutate(s)} /> : null}
                    {s.recipeId ? <Button size="sm" variant="secondary" label="Replace" loading={replace.isPending} onPress={() => replace.mutate(s)} /> : null}
                  </Row>
                </Stack>
              </LifeCard>
            ))}
            <LifeNotice>Suggestions are not medical or nutritional advice and do not guarantee allergen-free or halal-certified food. Check ingredients and suitability yourself.</LifeNotice>
          </LifeSection>
        ) : null}
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Grocery Assistant" onPress={() => router.push('/future/grocery-assistant')} /><Button size="sm" variant="tertiary" label="Leftover planner" onPress={() => router.push('/future/leftovers')} /></Row>
      </Stack>
    </Screen>
  );
}

/* ---------------------------------------------------------------- Leftovers & Meal Prep -------------------- */
export function LifeLeftoversScreen() {
  const toast = useToast(); const [title, setTitle] = useState(''); const [quantity, setQuantity] = useState(''); const [unit, setUnit] = useState(''); const [location, setLocation] = useState<'fridge' | 'freezer' | 'pantry' | 'other'>('fridge'); const [useBy, setUseBy] = useState(addDaysIso(todayIso(), 2)); const [prep, setPrep] = useState<any>(null); const [reuse, setReuse] = useState<any>(null);
  const q = useQuery({ queryKey: ['life', 'leftovers'], queryFn: () => api.life.grocery.leftovers({}) });
  const create = useAction(async () => api.life.grocery.createLeftover({ title: title.trim(), quantity: quantity.trim() ? num(quantity) : null, unit: unit.trim() || null, storageLocation: location, useBy: useBy.trim() || null }), { invalidate: [['life', 'leftovers']], onDone: () => { setTitle(''); setQuantity(''); setUnit(''); toast({ message: 'Leftover recorded. Assess storage and freshness yourself.', tone: 'success' }); } });
  const update = useAction((arg: { id: string; body: Record<string, unknown> }) => api.life.grocery.updateLeftover(arg.id, arg.body), { invalidate: [['life', 'leftovers']] });
  const getPrep = useAction(async () => api.life.grocery.prepPlan({ weekStart: todayIso(), days: 7 }), { onDone: (res: any) => setPrep(res) });
  const getReuse = useAction(async () => api.life.grocery.reuseSuggestions({ includeLeftovers: true }), { onDone: (res: any) => setReuse(res) });
  const items: any[] = (q.data as any)?.items ?? [];
  return (
    <Screen title="Leftovers & Meal Prep" subtitle="Optional batch cooking, freezer inventory and ingredient reuse — with no food-safety guarantees." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="meal" eyebrow="LEFTOVERS & PREP" title="Waste less, plan gently" body="Record leftovers manually, plan batch cooking and reuse ingredients across meals. Always assess storage conditions and food suitability yourself." art="food" variant={2} />
        <LifeCard>
          <Stack gap={space.sm}>
            <Text variant="cardTitle">Record a leftover or freezer portion</Text>
            <TextField label="Title" value={title} onChangeText={setTitle} placeholder="Lentil soup" />
            <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Quantity" value={quantity} onChangeText={setQuantity} /></View><View style={{ flex: 1 }}><TextField label="Unit" value={unit} onChangeText={setUnit} placeholder="bowl" /></View></Row>
            <Select label="Storage" value={location} onChange={(v) => setLocation(v as any)} options={[{ value: 'fridge', label: 'Fridge' }, { value: 'freezer', label: 'Freezer' }, { value: 'pantry', label: 'Pantry' }, { value: 'other', label: 'Other' }]} />
            <TextField label="Your use-by note (optional)" value={useBy} onChangeText={setUseBy} />
            <Button label="Record leftover" loading={create.isPending} disabled={!title.trim()} onPress={() => create.mutate(undefined as never)} />
          </Stack>
        </LifeCard>
        <LifeSection title={`Recorded items (${items.length})`}>
          <LifeNotice>{String(q.data?.notice ?? '')}</LifeNotice>
          {items.length === 0 ? <LifeNotice>No leftovers recorded.</LifeNotice> : items.map((item: any) => (
            <LifeCard key={item.id}><Stack gap={4}><Row wrap gap={space.xs}><Text weight="semibold" style={{ flex: 1 }}>{item.title}</Text><Pill label={item.storageLocation} tone="surfaceMuted" /><Pill label={item.status} tone={item.status === 'available' ? 'successSoft' : 'surfaceMuted'} /></Row><Text variant="small" muted>{item.quantity ?? ''} {item.unit ?? ''}{item.useBy ? ` · use-by note ${item.useBy}` : ''}</Text><Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Mark used" onPress={() => update.mutate({ id: item.id, body: { status: 'used' } })} /><Button size="sm" variant="tertiary" label="Move to freezer" onPress={() => update.mutate({ id: item.id, body: { storageLocation: 'freezer', isFrozen: true, status: 'frozen' } })} /><Button size="sm" variant="tertiary" label="Discard" onPress={() => update.mutate({ id: item.id, body: { status: 'discarded' } })} /></Row></Stack></LifeCard>
          ))}
        </LifeSection>
        <Row wrap gap={space.xs}><Button size="sm" variant="secondary" label="Build weekly prep plan" loading={getPrep.isPending} onPress={() => getPrep.mutate(undefined as never)} /><Button size="sm" variant="secondary" label="Suggest ingredient reuse" loading={getReuse.isPending} onPress={() => getReuse.mutate(undefined as never)} /></Row>
        {prep ? <LifeSection title="Meal preparation plan">{(prep.batches ?? []).map((b: any) => <LifeCard key={`${b.day}:${b.meal}:${b.recipeId}`}><Text weight="semibold">{b.title}</Text><Text variant="small" muted>{b.day} · {b.meal} · {b.prepMinutes} min · {b.servings} servings{b.reusesIngredients?.length ? ` · reuses ${b.reusesIngredients.join(', ')}` : ''}</Text></LifeCard>)}<LifeNotice>{prep.notice}</LifeNotice></LifeSection> : null}
        {reuse ? <LifeSection title="Reuse suggestions">{(reuse.suggestions ?? []).length === 0 ? <LifeNotice>No matching reuse suggestions right now.</LifeNotice> : (reuse.suggestions ?? []).map((s: any) => <LifeCard key={s.recipeId}><Text weight="semibold">{s.title}</Text><Text variant="small" muted>{(s.reasons ?? []).join(' · ')}</Text></LifeCard>)}<LifeNotice>{reuse.notice}</LifeNotice></LifeSection> : null}
      </Stack>
    </Screen>
  );
}


/* ---------------------------------------------------------------- Visual Savings Goal ------------------------ */
export function LifeSavingsVisualScreen() {
  const toast = useToast(); const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const q = useQuery({ queryKey: ['life', 'savings-visual', id], queryFn: () => api.life.financePlus.savingsVisual(id), enabled: Boolean(id) });
  const choose = useAction((environmentKey: string) => api.life.financePlus.updateSavingsVisual(id, { environmentKey }), { invalidate: [['life', 'savings-visual', id]], onDone: () => toast({ message: 'Visual environment updated.', tone: 'success' }) });
  if (q.isLoading) return <LifeLoading />;
  if (q.isError || !q.data) return <LifeError message={errorText(q.error)} onRetry={() => void q.refetch()} />;
  const d: any = q.data; const env = d.environment ?? {};
  return (
    <Screen title="Savings Visual" subtitle="A miniature environment that grows only as you manually record progress." onBack={back}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="savings" eyebrow="VISUAL GOAL" title={d.name} body={`${d.currency ?? ''} ${(Number(d.targetMinor ?? 0) / 100).toFixed(2)} target · ${(Number(d.savedMinor ?? 0) / 100).toFixed(2)} recorded`} art="savings" variant={2} />
        <LifeCard><Stack gap={space.xs}><Text variant="cardTitle">{env.title ?? 'Saved environment'}</Text><Text variant="small" muted>{env.description}</Text><ProgressBar value={(d.progressBasisPoints ?? 0) / 10000} label={`${Math.round((d.progressBasisPoints ?? 0) / 100)}% recorded progress`} /></Stack></LifeCard>
        <LifeSection title="Environment">
          <Row wrap gap={space.xs}>{[['future_home', 'Future home'], ['travel_together', 'Travel together'], ['dream_garden', 'Dream garden'], ['education_journey', 'Education journey'], ['business_dream', 'Business dream']].map(([key, label]) => <Chip key={String(key)} label={String(label ?? '')} selected={env.key === key} onPress={() => choose.mutate(String(key))} />)}</Row>
        </LifeSection>
        <LifeSection title="Unlocked stages">
          {(env.stages ?? []).map((st: any) => <LifeCard key={st.atBasisPoints}><Row wrap gap={space.xs} align="center"><Pill label={`${st.atBasisPoints / 100}%`} tone={st.unlocked ? 'successSoft' : 'surfaceMuted'} /><Text weight={st.unlocked ? 'semibold' : 'regular'} style={{ flex: 1 }}>{st.label}</Text><Text variant="caption" muted>{st.unlocked ? 'Unlocked' : 'Not yet'}</Text></Row></LifeCard>)}
        </LifeSection>
        {d.linkedDreamBoards?.length ? <LifeSection title="Linked dream boards"><Row wrap gap={space.xs}>{d.linkedDreamBoards.map((b: any) => <Pill key={b.id} label={b.title} tone="primarySoft" />)}</Row></LifeSection> : null}
        <LifeNotice tone="privacy">{d.disclaimer}</LifeNotice>
      </Stack>
    </Screen>
  );
}
