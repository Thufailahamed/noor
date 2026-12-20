/** Our Life dashboard: actionable Today view, personalised sections, module shortcuts and dashboard customization. */
import { formatDate } from '@noor-together/localization';
import { radius, space } from '@noor-together/design-tokens';
import { Button, Icon, Loading, OurLifeArt, Pill, Row, Screen, Sheet, Stack, Surface, Text, Toggle, useTheme, type LifeArtCategory } from '@noor-together/ui';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { LifeCard, LifeError, LifeHero, LifeNotice, LifeSection, Money, PrivacyPill, shortDay, useLifeColors } from './shared';

const shortcuts: Array<{ key: string; title: string; route: string; art: LifeArtCategory; variant: number }> = [
  { key: 'calendar', title: 'Calendar', route: '/future/calendar', art: 'calendar', variant: 0 },
  { key: 'tasks', title: 'Tasks', route: '/future/tasks', art: 'planning', variant: 1 },
  { key: 'shopping', title: 'Shopping', route: '/future/shopping', art: 'shopping', variant: 0 },
  { key: 'meals', title: 'Meals', route: '/future/meals', art: 'food', variant: 1 },
  { key: 'finances', title: 'Finances', route: '/future/finances', art: 'finance', variant: 0 },
  { key: 'savings', title: 'Savings', route: '/future/savings', art: 'savings', variant: 1 },
  { key: 'dreams', title: 'Our Dreams', route: '/future/dreams', art: 'dream', variant: 0 },
  { key: 'travel', title: 'Travel', route: '/future/travel', art: 'travel', variant: 1 },
  { key: 'dates', title: 'Date Planner', route: '/future/dates', art: 'date', variant: 0 },
  { key: 'household', title: 'Household', route: '/future/household', art: 'household', variant: 1 },
  { key: 'family', title: 'Family', route: '/future/family', art: 'family', variant: 0 },
  { key: 'review', title: 'Weekly Review', route: '/future/review', art: 'weekly_review', variant: 0 },
];

function sectionCardTitle(key: string): string {
  switch (key) {
    case 'schedule': return 'Today';
    case 'appointments': return 'Upcoming appointments';
    case 'reminders': return 'Reminders';
    case 'responsibilities': return 'Household';
    case 'shopping': return 'Shopping list';
    case 'meal': return "Today's meal";
    case 'date': return 'Date plans';
    case 'savings': return 'Savings highlights';
    case 'goals': return 'Shared goals';
    case 'trips': return 'Upcoming trips';
    case 'family': return 'Family events';
    case 'weekly-review': return 'Weekly planning';
    default: return key;
  }
}

export function LifeDashboardScreen() {
  const me = useMe().data;
  const c = useLifeColors('calendar');
  const { colors } = useTheme();
  const [customize, setCustomize] = useState(false);
  const dashboard = useQuery({ queryKey: ['life', 'dashboard'], queryFn: api.life.dashboard });
  const prefs = useQuery({ queryKey: ['life', 'dashboard', 'preferences'], queryFn: api.life.dashboardPreferences });
  const savePrefs = useAction(api.life.updateDashboardPreferences, { invalidate: [['life', 'dashboard']] });
  if (dashboard.isLoading) return <Loading layout="cards" />;
  if (dashboard.isError || !dashboard.data) return <LifeError message={errorText(dashboard.error)} onRetry={() => void dashboard.refetch()} />;
  const d = dashboard.data;
  const hidden = new Set(prefs.data?.hiddenSections ?? d.sections.filter((s) => s.hidden).map((s) => s.key));
  const toggleSection = (key: string) => {
    const next = hidden.has(key) ? [...hidden].filter((k) => k !== key) : [...hidden, key];
    savePrefs.mutate({ hiddenSections: next });
  };
  const visible = (key: string) => !hidden.has(key);

  return (
    <Screen title="Our Life" subtitle="Your shared everyday, in one calm place." onBack={() => (router.canGoBack() ? router.back() : router.replace('/journey'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="calendar" eyebrow={`${d.greeting}${me?.profile.displayName ? `, ${me.profile.displayName}` : ''}`} title="Our Life" body={`${formatDate(d.localDate, { weekday: 'long', day: 'numeric', month: 'long' })} · ${d.schedule.length ? `${d.schedule.length} thing${d.schedule.length === 1 ? '' : 's'} today` : 'A clear day today'}`} art="planning" variant={2}>
          <Row wrap gap={space.xs}>
            <Button size="sm" variant="secondary" label={d.compact ? 'Today view' : 'Compact Today view'} icon="today-outline" loading={savePrefs.isPending} onPress={() => savePrefs.mutate({ compactMode: !d.compact })} />
            <Button size="sm" variant="tertiary" label="Customize" icon="options-outline" onPress={() => setCustomize(true)} />
            <Button size="sm" variant="tertiary" label={`Inbox${d.unreadActivity ? ` (${d.unreadActivity})` : ''}`} icon="mail-unread-outline" onPress={() => router.push('/future/inbox')} />
            <Button size="sm" variant="tertiary" label="Command Center" icon="grid-outline" onPress={() => router.push('/future/command-center')} />
            <Button size="sm" variant="tertiary" label="Quick capture" icon="add-circle-outline" onPress={() => router.push('/future/quick-capture')} />
          </Row>
        </LifeHero>

        {d.compact ? (
          <Stack gap={space.sm}>
            {visible('schedule') ? <TodayCard d={d} /> : null}
            {visible('reminders') && d.reminders.length ? <LifeCardList title="Reminders" route="/future/reminders" rows={d.reminders.slice(0, 3).map((r) => ({ id: r.id, title: r.title, detail: shortDay(new Date(r.dueAt).toISOString().slice(0, 10)) }))} /> : null}
            {visible('shopping') ? <ShoppingPreview d={d} /> : null}
            {visible('responsibilities') ? <ResponsibilityPreview d={d} /> : null}
          </Stack>
        ) : (
          <Stack gap={space.lg}>
            {visible('schedule') ? <TodayCard d={d} /> : null}
            {visible('reminders') ? (
              <LifeSection title="Reminders" action={<Button size="sm" variant="tertiary" label="All" onPress={() => router.push('/future/reminders')} />}>
                {d.reminders.length === 0 ? <LifeNotice>No active reminders. Add one from any module when you want a gentle nudge.</LifeNotice> : d.reminders.map((r) => (
                  <Surface key={r.id} onPress={() => router.push('/future/reminders')} label={`Reminder: ${r.title}`}>
                    <Row gap={space.sm}><Icon name="notifications-outline" size={18} color={c.pal.primary} /><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{r.title}</Text><Text variant="caption" muted>{r.category.replace('_', ' ')} · {formatDate(r.dueAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</Text></Stack></Row>
                  </Surface>
                ))}
              </LifeSection>
            ) : null}
            {visible('responsibilities') ? <ResponsibilityPreview d={d} /> : null}
            {visible('shopping') ? <ShoppingPreview d={d} /> : null}
            {visible('meal') ? (
              <LifeSection title="Today's meal" action={<Button size="sm" variant="tertiary" label="Plan meals" onPress={() => router.push('/future/meals')} />}>
                {d.meal ? (
                  <LifeCard onPress={() => router.push('/future/meals')} label={`Planned meal: ${d.meal.title}`}>
                    <Row gap={space.sm}><OurLifeArt category="food" variant={1} size={58} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text variant="label" color={c.pal.primary}>{d.meal.meal.toUpperCase()}</Text><Text variant="cardTitle">{d.meal.title}</Text><Text variant="small" muted>{d.meal.servings} servings</Text></Stack></Row>
                  </LifeCard>
                ) : <LifeNotice>No meal planned for today. Keep it simple and add one whenever you like.</LifeNotice>}
              </LifeSection>
            ) : null}
            {visible('date') ? (
              <LifeSection title="Upcoming date" action={<Button size="sm" variant="tertiary" label="Plan one" onPress={() => router.push('/future/dates')} />}>
                {d.datePlan ? (
                  <LifeCard onPress={() => router.push('/future/dates')} label={`Date plan: ${d.datePlan.title}`}>
                    <Row gap={space.sm}><OurLifeArt category="date" variant={0} size={52} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle">{d.datePlan.title}</Text><Text variant="small" muted>{d.datePlan.plannedFor ? formatDate(d.datePlan.plannedFor) : 'Date to be chosen'} · {d.datePlan.status}</Text></Stack></Row>
                  </LifeCard>
                ) : <LifeNotice>No date plans yet. A short tea together counts.</LifeNotice>}
              </LifeSection>
            ) : null}
            {visible('savings') ? (
              <LifeSection title="Savings highlights" action={<Button size="sm" variant="tertiary" label="Goals" onPress={() => router.push('/future/savings')} />}>
                {d.savings.length === 0 ? <LifeNotice>No shared savings goal yet. Create one when you are ready.</LifeNotice> : d.savings.map((g) => (
                  <LifeCard key={g.id} onPress={() => router.push('/future/savings')} label={`Savings goal: ${g.name}`}>
                    <Row gap={space.sm} align="center">
                      <OurLifeArt category="savings" variant={2} size={52} rounded={radius.md} />
                      <Stack gap={4} style={{ flex: 1 }}>
                        <Text variant="cardTitle">{g.name}</Text>
                        <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, Math.max(0, Math.round((g.savedMinor * 100) / g.targetMinor)))}%`, height: 8, backgroundColor: c.pal.accent }} /></View>
                        <Text variant="caption" muted>{Math.round((g.savedMinor * 100) / g.targetMinor)}% of target</Text>
                      </Stack>
                      <Money minor={g.savedMinor} currency={g.currency} variant="small" />
                    </Row>
                  </LifeCard>
                ))}
              </LifeSection>
            ) : null}
            {visible('goals') ? (
              <LifeSection title="Shared goals" action={<Button size="sm" variant="tertiary" label="All goals" onPress={() => router.push('/future/goals')} />}>
                {d.goals.length === 0 ? <LifeNotice>No shared goals yet. You can also keep personal goals private.</LifeNotice> : d.goals.map((g) => (
                  <Surface key={g.id} onPress={() => router.push('/future/goals')} label={`Goal: ${g.title}, ${g.progress}%`}>
                    <Stack gap={space.xs}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold" style={{ flex: 1 }}>{g.title}</Text><Pill label={`${g.progress}%`} tone="primarySoft" /></Row><Text variant="caption" muted>{g.horizon.replaceAll('_', ' ')}{g.targetDate ? ` · ${formatDate(g.targetDate)}` : ''}</Text><View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceMuted, overflow: 'hidden' }}><View style={{ width: `${Math.min(100, g.progress)}%`, height: 6, backgroundColor: c.pal.accent }} /></View></Stack>
                  </Surface>
                ))}
              </LifeSection>
            ) : null}
            {visible('trips') ? (
              <LifeSection title="Upcoming trips" action={<Button size="sm" variant="tertiary" label="Travel" onPress={() => router.push('/future/travel')} />}>
                {d.trips.length === 0 ? <LifeNotice>No trips planned yet.</LifeNotice> : d.trips.map((trip) => (
                  <LifeCard key={trip.id} onPress={() => router.push({ pathname: '/future/trip', params: { id: trip.id } })} label={`Trip: ${trip.title}`}>
                    <Row gap={space.sm}><OurLifeArt category="travel" variant={0} size={52} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle">{trip.title}</Text><Text variant="small" muted>{trip.destination ?? 'Destination to decide'}{trip.startDate ? ` · ${formatDate(trip.startDate)}` : ''}</Text></Stack><Icon name="chevron-forward" size={17} color={c.muted} /></Row>
                  </LifeCard>
                ))}
              </LifeSection>
            ) : null}
            {visible('appointments') ? (
              <LifeSection title="Upcoming appointments">
                {d.appointments.length === 0 ? <LifeNotice>No shared appointments in the next two weeks.</LifeNotice> : d.appointments.map((a) => (
                  <Surface key={a.id} onPress={() => router.push('/future/calendar')} label={a.title ?? 'Busy time'}>
                    <Row gap={space.sm}><Icon name="calendar-outline" size={18} color={c.pal.primary} /><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{a.masked ? 'Busy' : a.title}</Text><Text variant="caption" muted>{formatDate(a.startAt, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{a.location ? ` · ${a.location}` : ''}</Text></Stack></Row>
                  </Surface>
                ))}
              </LifeSection>
            ) : null}
            {visible('family') ? (
              <LifeSection title="Family events" action={<Button size="sm" variant="tertiary" label="Family" onPress={() => router.push('/future/family')} />}>
                {d.familyEvents.length === 0 ? <LifeNotice>No family occasions saved yet.</LifeNotice> : d.familyEvents.map((f) => (
                  <Surface key={f.id} onPress={() => router.push('/future/family')} label={f.title}>
                    <Row gap={space.sm}><Icon name="gift-outline" size={18} color={c.pal.primary} /><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{f.title}</Text><Text variant="caption" muted>{f.occasionType} · {formatDate(f.occasionDate)}</Text></Stack></Row>
                  </Surface>
                ))}
              </LifeSection>
            ) : null}
            {visible('weekly-review') ? (
              <LifeCard tone={c.soft} onPress={() => router.push('/future/review')} label="Start weekly planning">
                <Row gap={space.sm}><OurLifeArt category="weekly_review" variant={0} size={58} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text variant="cardTitle">Weekly planning</Text><Text variant="small" muted>A gentle 8-section review for {formatDate(d.weeklyReview.periodStart)} – {formatDate(d.weeklyReview.periodEnd)}. Skip any part.</Text></Stack><Icon name="arrow-forward-circle" size={30} color={c.pal.primary} /></Row>
              </LifeCard>
            ) : null}
          </Stack>
        )}

        <LifeSection title="Everyday tools" subtitle="Everything opens from here — no new tab to learn.">
          <Row wrap gap={space.xs}>
            {shortcuts.map((s) => (
              <Pressable key={s.key} accessibilityRole="button" accessibilityLabel={s.title} onPress={() => router.push(s.route as never)} style={{ width: '31.5%', minWidth: 98 }}>
                <Surface padded={false} style={{ backgroundColor: colors.surface }}>
                  <Stack gap={4} style={{ padding: space.xs, alignItems: 'center' }}>
                    <OurLifeArt category={s.art} variant={s.variant} width={74} height={60} rounded={radius.sm} />
                    <Text variant="caption" weight="semibold" center>{s.title}</Text>
                  </Stack>
                </Surface>
              </Pressable>
            ))}
          </Row>
        </LifeSection>
        <LifeSection title="Intelligent Life" subtitle="Planning, automation, food and finance helpers.">
          <Row wrap gap={space.xs}>
            {([
              ['Command Center', '/future/command-center'], ['Daily Planner', '/future/planner'], ['Morning Briefing', '/future/morning-briefing'],
              ['Evening Review', '/future/evening-review'], ['Quick Capture', '/future/quick-capture'], ['Find Time Together', '/future/find-time'],
              ['Automation Studio', '/future/automation'], ['Household Autopilot', '/future/autopilot'], ['Grocery Assistant', '/future/grocery-assistant'],
              ['Meal Suggestions', '/future/meal-recommendations'], ['Leftovers', '/future/leftovers'], ['Financial Dashboard', '/future/financial-dashboard'],
              ['Cash Flow Forecast', '/future/forecast'], ['Future Simulator', '/future/future-simulator'], ['Calculators', '/future/calculators'],
              ['Life Projects', '/future/projects'], ['Moving Home', '/future/moving-home'], ['Renovation', '/future/renovation'],
              ['Celebrations', '/future/celebrations'], ['Gifts', '/future/gifts'], ['Emergency Reference', '/future/emergency'],
              ['Family Organizer', '/future/family-organizer'], ['Planning Templates', '/future/templates'], ['Smart Inbox', '/future/inbox'],
              ['Search Our Life', '/future/search'], ['Suggested for Us', '/future/recommendations'], ['Weekly Review 2.0', '/future/weekly-review'],
              ['Annual Planning', '/future/annual-planning'], ['Plan Together', '/future/plan-together'], ['Planning Room 2.0', '/future/room-v2'],
            ] as Array<[string, string]>).map(([title, route]) => <Button key={route} size="sm" variant="secondary" label={title} onPress={() => router.push(route as never)} />)}
          </Row>
        </LifeSection>
        <LifeNotice tone="privacy">Everything here is private by default. Share a calendar, transaction, document or goal only when you explicitly choose.</LifeNotice>
      </Stack>

      <Sheet visible={customize} title="Customize Our Life" subtitle="Hide sections you do not need right now. Nothing is deleted." onClose={() => setCustomize(false)}>
        <Stack gap={space.sm}>
          {d.sections.map((s) => (
            <Toggle key={s.key} label={sectionCardTitle(s.key)} hint={hidden.has(s.key) ? 'Hidden' : 'Shown'} value={!hidden.has(s.key)} onChange={() => toggleSection(s.key)} />
          ))}
          <Button label="Done" onPress={() => setCustomize(false)} />
        </Stack>
      </Sheet>
    </Screen>
  );
}

function TodayCard({ d }: { d: Awaited<ReturnType<typeof api.life.dashboard>> }) {
  const c = useLifeColors('calendar');
  return (
    <LifeSection title="Today's shared schedule" action={<Button size="sm" variant="tertiary" label="Open calendar" onPress={() => router.push('/future/calendar')} />}>
      {d.schedule.length === 0 ? <LifeNotice>No shared events today. Ordinary days are welcome too.</LifeNotice> : d.schedule.map((e) => (
        <Surface key={`${e.id}-${e.startAt}`} onPress={() => router.push('/future/calendar')} label={e.masked ? 'Busy time' : `${e.title ?? 'Event'} at ${formatDate(e.startAt, { hour: '2-digit', minute: '2-digit' })}`}>
          <Row gap={space.sm} align="flex-start">
            <View style={[styles.time, { backgroundColor: c.soft }]}><Text variant="caption" weight="bold" color={c.pal.primary}>{e.allDay ? 'All day' : formatDate(e.startAt, { hour: '2-digit', minute: '2-digit' })}</Text></View>
            <Stack gap={2} style={{ flex: 1 }}>
              <Text weight="semibold">{e.masked ? 'Busy' : e.title}</Text>
              <Text variant="caption" muted>{e.masked ? 'Availability only — details stay private' : [e.category?.replaceAll('_', ' '), e.location].filter(Boolean).join(' · ') || 'Shared event'}</Text>
              {e.visibility === 'busy' ? <PrivacyPill visibility="private" /> : null}
            </Stack>
          </Row>
        </Surface>
      ))}
    </LifeSection>
  );
}

function ResponsibilityPreview({ d }: { d: Awaited<ReturnType<typeof api.life.dashboard>> }) {
  return (
    <LifeSection title="Household" action={<Button size="sm" variant="tertiary" label="Open" onPress={() => router.push('/future/household')} />}>
      {d.responsibilities.length === 0 ? <LifeNotice>No household responsibilities yet.</LifeNotice> : d.responsibilities.map((r) => (
        <Surface key={r.id} onPress={() => router.push('/future/household')} label={r.title}>
          <Row gap={space.sm}><Icon name="home-outline" size={18} color="#8C6B45" /><Stack gap={1} style={{ flex: 1 }}><Text weight="semibold">{r.title}</Text><Text variant="caption" muted>{r.category.replaceAll('_', ' ')}{r.nextDueDate ? ` · due ${shortDay(r.nextDueDate)}` : ''}</Text></Stack></Row>
        </Surface>
      ))}
    </LifeSection>
  );
}

function ShoppingPreview({ d }: { d: Awaited<ReturnType<typeof api.life.dashboard>> }) {
  return (
    <LifeSection title="Shopping list" action={<Button size="sm" variant="tertiary" label="Open" onPress={() => router.push('/future/shopping')} />}>
      {d.shopping.items.length === 0 ? <LifeNotice>Your shared list is clear.</LifeNotice> : (
        <LifeCard onPress={() => router.push('/future/shopping')} label={`${d.shopping.remainingCount} items remaining`}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{d.shopping.listName ?? 'Shared list'}</Text><Pill label={`${d.shopping.remainingCount} left`} tone="primarySoft" /></Row>
            {d.shopping.items.map((i) => <Text key={i.id} variant="small" muted>• {i.name}{i.quantity ? ` · ${i.quantity}${i.unit ? ` ${i.unit}` : ''}` : ''}</Text>)}
          </Stack>
        </LifeCard>
      )}
    </LifeSection>
  );
}

function LifeCardList({ title, route, rows }: { title: string; route: string; rows: Array<{ id: string; title: string; detail: string }> }) {
  return (
    <LifeSection title={title} action={<Button size="sm" variant="tertiary" label="Open" onPress={() => router.push(route as never)} />}>
      {rows.map((r) => <Surface key={r.id} onPress={() => router.push(route as never)} label={r.title}><Row style={{ justifyContent: 'space-between' }}><Text weight="semibold">{r.title}</Text><Text variant="caption" muted>{r.detail}</Text></Row></Surface>)}
    </LifeSection>
  );
}

const styles = StyleSheet.create({
  time: { borderRadius: radius.sm, paddingHorizontal: space.xs, paddingVertical: 4, minWidth: 58, alignItems: 'center' },
});
