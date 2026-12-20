/** Year-round meal planner, recipe library and step-by-step cooking mode (offline recipe cache). */
import { radius, space } from '@noor-together/design-tokens';
import { scaleIngredients } from '@noor-together/life';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, EmptyState, Icon, IconButton, Pill, Row, Screen, SearchField, Segmented, Select, Stack, Surface, Text, TextField, useTheme, useToast, OurLifeArt } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe, useOffline } from '../../lib/hooks';
import { readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';
import { DayStrip, LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, addDays, dayAndWeekday, shortDay, todayIso, useLifeColors, weekOf } from './shared';

const mealLabels: Record<string, string> = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snack: 'Snack', suhoor: 'Suhoor', iftar: 'Iftar', custom: 'Custom' };

export function LifeMealsScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('meal');
  const { colors } = useTheme();
  const [anchor, setAnchor] = useState(todayIso());
  const [selectedDay, setSelectedDay] = useState(todayIso());
  const week = weekOf(anchor);
  const plan = useQuery({ queryKey: ['life', 'meals', 'plan', week[0], week[6]], queryFn: () => api.life.meals.plan({ from: week[0], to: week[6] }) });
  const recipes = useQuery({ queryKey: ['life', 'recipes', 'picker'], queryFn: () => api.life.meals.recipes({ limit: 100 }) });
  const [meal, setMeal] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack' | 'suhoor' | 'iftar' | 'custom'>('dinner');
  const [title, setTitle] = useState(''); const [recipeId, setRecipeId] = useState(''); const [servings, setServings] = useState('2'); const [notes, setNotes] = useState(''); const [leftovers, setLeftovers] = useState(''); const [prep, setPrep] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const createMeal = useAction(async () => api.life.meals.createMeal({ day: selectedDay, meal, customMeal: meal === 'custom' ? title : null, title: title.trim(), recipeId: recipeId || null, servings: Math.max(1, Math.min(50, Number(servings) || 2)), notes: notes.trim() || null, leftoverPlan: leftovers.trim() || null, prepTasks: prep.split('\n').map((x) => x.trim()).filter(Boolean) }), { invalidate: [['life']], onDone: () => { setTitle(''); setNotes(''); setLeftovers(''); setPrep(''); setFormOpen(false); } });
  const updateMeal = useAction(async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.life.meals.updateMeal(id, patch), { invalidate: [['life']] });
  const removeMeal = useAction(async (id: string) => api.life.meals.removeMeal(id), { invalidate: [['life']] });
  const generate = useAction(async () => api.life.meals.generateShopping({ from: week[0]!, to: week[6]! }), { onDone: (res) => { toast({ message: `${res.added} ingredient${res.added === 1 ? '' : 's'} added to your shopping list.`, tone: 'success' }); void plan.refetch(); } });
  if (plan.isLoading) return <LifeLoading />;
  if (plan.isError || !plan.data) return <LifeError message={errorText(plan.error)} onRetry={() => void plan.refetch()} />;
  const dayMeals = plan.data.byDay[selectedDay] ?? [];
  const recipeOptions = [{ value: '', label: 'No linked recipe' }, ...(recipes.data?.items ?? []).map((r) => ({ value: r.id, label: r.title }))];
  return (
    <Screen title="Meals & Recipes" subtitle="Plan gently, cook together, and turn the plan into groceries." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="meal" eyebrow="OUR TABLE" title="Meal planning" body="Year-round planning for every meal and every household — including suhoor and iftar, without assuming one cuisine." art="food" variant={0}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label="Recipes" icon="book-outline" onPress={() => router.push('/future/recipes')} />
            <Button size="sm" variant="secondary" label="Generate shopping list" icon="cart-outline" loading={generate.isPending} onPress={() => generate.mutate(undefined as never)} />
            <Button size="sm" variant="tertiary" label="Ramadan Kitchen" icon="moon-outline" onPress={() => router.push('/deen/kitchen')} />
          </Row>
        </LifeHero>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton icon="chevron-back" label="Previous week" onPress={() => setAnchor(addDays(anchor, -7))} />
          <Text variant="cardTitle">{shortDay(week[0]!)} – {shortDay(week[6]!)}</Text>
          <IconButton icon="chevron-forward" label="Next week" onPress={() => setAnchor(addDays(anchor, 7))} />
        </Row>
        <DayStrip value={selectedDay} anchor={week[0]} onChange={(d) => { setSelectedDay(d); }} days={7} />
        <Row wrap gap={space.xs} style={{ justifyContent: 'space-between' }}>
          <Text variant="headline">{dayAndWeekday(selectedDay)}</Text>
          <Button size="sm" variant="secondary" label={formOpen ? 'Close' : 'Add meal'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} />
        </Row>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Meal title" value={title} onChangeText={setTitle} placeholder="Lentil soup, oats, family dinner…" />
              <Select label="Meal" value={meal} onChange={setMeal} options={(plan.data.mealSlots ?? Object.keys(mealLabels)).map((m) => ({ value: m as typeof meal, label: mealLabels[m] ?? m }))} />
              <Select label="Recipe (optional)" value={recipeId} onChange={(v) => { setRecipeId(v); const r = recipes.data?.items.find((x) => x.id === v); if (r && !title.trim()) setTitle(r.title); }} options={recipeOptions} />
              <Row gap={space.sm}><View style={{ flex: 1 }}><TextField label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" /></View></Row>
              <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} multiline />
              <TextField label="Leftover plan (optional)" value={leftovers} onChangeText={setLeftovers} placeholder="Freeze half for Thursday" />
              <TextField label="Prep tasks (one per line)" value={prep} onChangeText={setPrep} multiline placeholder={'Soak lentils\nChop vegetables'} />
              <Button label="Save meal plan" loading={createMeal.isPending} disabled={!title.trim()} onPress={() => createMeal.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        {dayMeals.length === 0 ? <LifeNotice>No meals planned for this day. Keep it simple, or leave it open.</LifeNotice> : dayMeals.map((entry) => (
          <LifeCard key={entry.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Row wrap gap={4}><Pill label={mealLabels[entry.meal] ?? entry.customMeal ?? entry.meal} tone="primarySoft" /><Pill label={`${entry.servings} servings`} tone="surfaceMuted" />{entry.status === 'prepared' ? <Pill label="Prepared" tone="successSoft" icon="checkmark-circle-outline" /> : null}</Row>
                  <Text variant="cardTitle">{entry.title}</Text>
                  {entry.notes ? <Text variant="small" muted>{entry.notes}</Text> : null}
                  {entry.leftoverPlan ? <Text variant="caption" muted>Leftovers: {entry.leftoverPlan}</Text> : null}
                </Stack>
                <IconButton size={34} icon="trash-outline" label={`Remove ${entry.title}`} onPress={() => removeMeal.mutate(entry.id)} />
              </Row>
              {entry.prepTasks.length ? entry.prepTasks.map((task) => (
                <Pressable key={task.id} accessibilityRole="checkbox" accessibilityState={{ checked: task.done }} onPress={() => updateMeal.mutate({ id: entry.id, patch: { prepTasks: entry.prepTasks.map((t) => t.id === task.id ? { ...t, done: !t.done } : t) } })} style={styles.taskRow}>
                  <View style={[styles.check, { borderColor: task.done ? c.pal.primary : c.line, backgroundColor: task.done ? c.pal.primary : 'transparent' }]}>{task.done ? <Icon name="checkmark" size={12} color="#FFFFFF" /> : null}</View>
                  <Text variant="small" style={{ textDecorationLine: task.done ? 'line-through' : 'none' }} color={task.done ? c.muted : undefined}>{task.label}</Text>
                </Pressable>
              )) : null}
              <Row wrap gap={space.xs}>
                {entry.recipeId ? <Button size="sm" variant="secondary" label="Cooking mode" icon="flame-outline" onPress={() => router.push({ pathname: '/future/cooking', params: { id: entry.recipeId!, mealEntryId: entry.id } })} /> : null}
                {entry.status !== 'prepared' ? <Button size="sm" variant="secondary" label="Mark prepared" icon="checkmark-outline" onPress={() => updateMeal.mutate({ id: entry.id, patch: { status: 'prepared' } })} /> : null}
              </Row>
              {entry.recipeId && recipes.data?.items.some((r) => r.id === entry.recipeId) ? <Text variant="caption" muted>Linked recipe: {recipes.data.items.find((r) => r.id === entry.recipeId)?.title}</Text> : null}
            </Stack>
          </LifeCard>
        ))}
        <LifeSection title="Week at a glance">
          <Row wrap gap={space.xs}>
            {week.map((d) => {
              const list = plan.data.byDay[d] ?? [];
              return <Pressable key={d} accessibilityRole="button" accessibilityLabel={`${dayAndWeekday(d)}, ${list.length} meals`} onPress={() => setSelectedDay(d)} style={{ width: '31.5%' }}><Surface padded={false} style={{ backgroundColor: d === selectedDay ? c.soft : colors.surface }}><Stack gap={2} style={{ padding: space.xs }}><Text variant="caption" muted>{dayAndWeekday(d)}</Text><Text variant="small" weight="semibold" numberOfLines={2}>{list.length ? list.map((m) => m.title).join(' · ') : 'Open'}</Text></Stack></Surface></Pressable>;
            })}
          </Row>
        </LifeSection>
        <LifeNotice tone="privacy">Allergen notes are general reminders, not medical advice. Check labels and adapt to your household. {me?.couple ? 'Meal plans are shared with your spouse.' : ''}</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeRecipesScreen() {
  const toast = useToast();
  const c = useLifeColors('meal');
  const [collection, setCollection] = useState('');
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [favorite, setFavorite] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState(''); const [summary, setSummary] = useState(''); const [servings, setServings] = useState('4'); const [ingredients, setIngredients] = useState(''); const [steps, setSteps] = useState(''); const [allergens, setAllergens] = useState('');
  const recipes = useQuery({ queryKey: ['life', 'recipes', collection, term, favorite], queryFn: () => api.life.meals.recipes({ collection: collection || undefined, q: term || undefined, favorite: favorite ? '1' : undefined }) });
  const collections = useQuery({ queryKey: ['life', 'recipe-collections'], queryFn: api.life.meals.collections });
  const fav = useAction(async ({ id, on }: { id: string; on: boolean }) => (on ? api.life.meals.unfavoriteRecipe(id) : api.life.meals.favoriteRecipe(id)), { invalidate: [['life', 'recipes']] });
  const create = useAction(async () => {
    const parsedIngredients = ingredients.split('\n').map((line) => line.trim()).filter(Boolean).map((line) => {
      const match = /^(\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s*(.*)$/.exec(line);
      if (match && match[3]) return { quantity: Number(match[1]), unit: match[2] ?? null, name: match[3] };
      return { name: line, quantity: null, unit: null };
    });
    return api.life.meals.createRecipe({ title: title.trim(), description: summary.trim() || null, servings: Math.max(1, Math.min(100, Number(servings) || 4)), mealSlots: ['dinner'], visibility: 'couple', ingredients: parsedIngredients.length ? parsedIngredients : [{ name: 'Ingredient', quantity: null, unit: null }], steps: steps.split('\n').map((x) => x.trim()).filter(Boolean).map((instruction) => ({ instruction })), allergens: allergens.split(',').map((x) => x.trim()).filter(Boolean), collections: collection ? [collection] : ['family-meals'] });
  }, { invalidate: [['life']], onDone: () => { toast({ message: 'Household recipe saved.', tone: 'success' }); setTitle(''); setSummary(''); setIngredients(''); setSteps(''); setAllergens(''); setFormOpen(false); } });
  if (recipes.isLoading) return <LifeLoading />;
  if (recipes.isError || !recipes.data) return <LifeError message={errorText(recipes.error)} onRetry={() => void recipes.refetch()} />;
  return (
    <Screen title="Recipe Library" subtitle="Original NOOR recipes and your own household recipes." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/meals'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="meal" eyebrow="RECIPE LIBRARY" title="What we love to cook" body="Ten collections, from quick and budget-friendly to Ramadan suhoor, iftar and traditional regional kitchens." art="food" variant={3}>
          <Row wrap gap={space.xs}><Button size="sm" label={formOpen ? 'Close' : 'Add household recipe'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} /><Button size="sm" variant="secondary" label="Favourites only" icon="heart-outline" onPress={() => setFavorite((v) => !v)} /></Row>
        </LifeHero>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">Add a household recipe</Text>
              <TextField label="Title" value={title} onChangeText={setTitle} />
              <TextField label="Short description" value={summary} onChangeText={setSummary} />
              <TextField label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" />
              <TextField label="Ingredients (one per line, e.g. 200 g lentils)" value={ingredients} onChangeText={setIngredients} multiline />
              <TextField label="Steps (one per line)" value={steps} onChangeText={setSteps} multiline />
              <TextField label="Allergens (comma separated)" value={allergens} onChangeText={setAllergens} placeholder="Dairy, gluten" />
              <Button label="Save household recipe" loading={create.isPending} disabled={!title.trim() || !ingredients.trim() || !steps.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          <Chip label="All recipes" selected={!collection} onPress={() => setCollection('')} />
          {(collections.data?.items ?? []).map((col) => <Chip key={col.key} label={col.title} count={col.count} selected={collection === col.key} onPress={() => setCollection(col.key)} />)}
        </ScrollView>
        <Row gap={space.xs}><View style={{ flex: 1 }}><SearchField value={search} onChangeText={setSearch} placeholder="Search recipes or cuisine" /></View><Button size="md" variant="secondary" label="Search" onPress={() => setTerm(search.trim())} /></Row>
        <Stack gap={space.sm}>
          {recipes.data.items.length === 0 ? <EmptyState icon="restaurant-outline" title="No recipes match" body="Try another collection or search term." /> : recipes.data.items.map((r, i) => (
            <LifeCard key={r.id} onPress={() => router.push({ pathname: '/future/cooking', params: { id: r.id } })} label={`Open recipe ${r.title}`}>
              <Row gap={space.sm} align="flex-start">
                <OurLifeArt category="food" variant={i} size={72} rounded={radius.md} />
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="cardTitle">{r.title}</Text>
                  <Text variant="small" muted numberOfLines={2}>{r.description}</Text>
                  <Row wrap gap={4}><Pill label={`${r.prepMinutes + r.cookMinutes} min`} tone="surfaceMuted" icon="time-outline" /><Pill label={`${r.servings} servings`} tone="surfaceMuted" />{r.cuisine ? <Pill label={r.cuisine} tone="surfaceMuted" /> : null}{r.userCreated ? <Pill label="Our household" tone="primarySoft" /> : null}</Row>
                  {r.allergens.length ? <Text variant="caption" color={c.muted}>Allergens: {r.allergens.join(', ')}</Text> : null}
                </Stack>
                <IconButton size={36} icon={r.favorite ? 'heart' : 'heart-outline'} label={r.favorite ? 'Remove favourite' : 'Favourite'} onPress={() => fav.mutate({ id: r.id, on: r.favorite })} />
              </Row>
            </LifeCard>
          ))}
        </Stack>
        <LifeNotice>Recipes are editorial household ideas, not medical, nutritional or halal-certification advice. Check labels and adapt to your needs.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifeCookingScreen() {
  const { id = '', mealEntryId } = useLocalSearchParams<{ id?: string; mealEntryId?: string }>();
  const me = useMe().data;
  const offline = useOffline();
  const toast = useToast();
  const c = useLifeColors('meal');
  const [servings, setServings] = useState<number | null>(null);
  const [cached, setCached] = useState<Awaited<ReturnType<typeof api.life.meals.recipe>>['recipe'] | null>(null);
  const [step, setStep] = useState(0);
  const [checked, setChecked] = useState<Set<number>>(new Set());
  const [timerLeft, setTimerLeft] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const recipe = useQuery({ queryKey: ['life', 'recipe', id], queryFn: () => api.life.meals.recipe(id), enabled: Boolean(id) });
  const cook = useQuery({ queryKey: ['life', 'cook', id, servings], queryFn: () => api.life.meals.cook(id, { servings: servings ?? undefined }), enabled: Boolean(id) && servings !== null });
  const cacheKey = `noor.life.recipe.v1.${me?.user.id ?? 'anon'}.${id}`;
  useEffect(() => { if (me?.user.id && recipe.data) void saveSecureDraft(cacheKey, recipe.data); }, [me?.user.id, cacheKey, recipe.data]);
  useEffect(() => { if (!recipe.data && me?.user.id) void readSecureDraft<Awaited<ReturnType<typeof api.life.meals.recipe>>>(cacheKey).then((v) => { if (v) setCached(v.recipe); }); }, [recipe.data, me?.user.id, cacheKey]);
  useEffect(() => { if (!timerRunning || timerLeft <= 0) return; const t = setInterval(() => setTimerLeft((s) => { if (s <= 1) { setTimerRunning(false); return 0; } return s - 1; }), 1000); return () => clearInterval(t); }, [timerRunning, timerLeft]);
  if (recipe.isLoading && !cached) return <LifeLoading />;
  const data = recipe.data?.recipe ?? cached;
  if (!data) return <Screen title="Cooking mode"><LifeError message={errorText(recipe.error)} onRetry={() => void recipe.refetch()} /></Screen>;
  const currentServings = servings ?? data.servings;
  const cookData = cook.data;
  const steps = cookData?.steps ?? data.steps ?? [];
  const localScaled = cookData?.ingredients ?? scaleIngredients((data.ingredients ?? []).map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, note: i.note, category: i.category })), data.servings, currentServings);
  const ingredients = localScaled;
  const timer = steps[step]?.timerSeconds ?? 0;
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const markPrepared = async () => {
    try { await api.life.meals.cook(id, { servings: currentServings, markPrepared: true, mealEntryId }); toast({ message: 'Meal marked as prepared.', tone: 'success' }); }
    catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };
  return (
    <Screen title="Cooking Mode" subtitle={`${data.title}${offline ? ' · offline recipe' : ''}`} onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/meals'))} offline={offline}>
      <Stack gap={space.md}>
        <LifeCard tone={c.soft}>
          <Row gap={space.sm}><OurLifeArt category="food" variant={data.title.length} size={68} rounded={radius.md} /><Stack gap={2} style={{ flex: 1 }}><Text variant="editorial">{data.title}</Text><Text variant="small" muted>{data.prepMinutes + data.cookMinutes} min · serves {currentServings}{data.cuisine ? ` · ${data.cuisine}` : ''}</Text><Text variant="caption" muted>{data.sourceAttribution ?? 'Household recipe'}</Text></Stack></Row>
        </LifeCard>
        <Surface>
          <Stack gap={space.sm}>
            <Text variant="label" muted>SERVINGS</Text>
            <Row gap={space.sm} align="center">
              <IconButton icon="remove-outline" variant="tonal" label="Fewer servings" onPress={() => setServings(Math.max(1, currentServings - 1))} />
              <Text variant="headline" style={{ minWidth: 40, textAlign: 'center' }}>{currentServings}</Text>
              <IconButton icon="add-outline" variant="tonal" label="More servings" onPress={() => setServings(Math.min(100, currentServings + 1))} />
              <Text variant="small" muted style={{ flex: 1 }}>Ingredients adjust automatically.</Text>
            </Row>
          </Stack>
        </Surface>
        {data.allergens.length ? <LifeNotice tone="gentle">Allergens to check: {data.allergens.join(', ')}. Use your own judgement and seek medical advice if needed.</LifeNotice> : null}
        <LifeSection title="Ingredients" subtitle={`Tap an ingredient to mark it ready. ${offline ? 'Scaled quantities use your last chosen servings.' : ''}`}>
          <LifeCard>
            <Stack gap={space.xs}>
              {ingredients.map((ing, i) => (
                <Pressable key={`${ing.name}-${i}`} accessibilityRole="checkbox" accessibilityState={{ checked: checked.has(i) }} accessibilityLabel={`${ing.quantity ?? ''} ${ing.unit ?? ''} ${ing.name}`} onPress={() => setChecked((prev) => { const next = new Set(prev); if (next.has(i)) next.delete(i); else next.add(i); return next; })} style={styles.ingredientRow}>
                  <View style={[styles.check, { borderColor: checked.has(i) ? c.pal.primary : c.line, backgroundColor: checked.has(i) ? c.pal.primary : 'transparent' }]}>{checked.has(i) ? <Icon name="checkmark" size={13} color="#FFFFFF" /> : null}</View>
                  <Text variant="body" style={{ flex: 1, textDecorationLine: checked.has(i) ? 'line-through' : 'none' }} color={checked.has(i) ? c.muted : undefined}>{ing.quantity !== null ? `${ing.quantity}${ing.unit ? ` ${ing.unit}` : ''} ` : ''}{ing.name}{ing.note ? ` — ${ing.note}` : ''}</Text>
                </Pressable>
              ))}
            </Stack>
          </LifeCard>
        </LifeSection>
        <LifeSection title={`Step ${step + 1} of ${steps.length}`} subtitle="Take your time. Use the buttons below to move through the recipe.">
          <LifeCard tone={c.soft}>
            <Stack gap={space.md}>
              <Text variant="headline">{steps[step]?.instruction ?? 'No step content.'}</Text>
              {timer > 0 ? (
                <Surface tone="surfaceMuted">
                  <Row gap={space.sm}>
                    <Icon name="timer-outline" size={22} color={c.pal.primary} />
                    <Text variant="headline" style={{ flex: 1 }}>{timerLeft > 0 ? fmt(timerLeft) : fmt(timer)}</Text>
                    <Button size="sm" variant="secondary" label={timerRunning ? 'Pause' : 'Start timer'} onPress={() => { if (timerLeft <= 0) setTimerLeft(timer); setTimerRunning((v) => !v); }} />
                    <Button size="sm" variant="tertiary" label="Reset" onPress={() => { setTimerRunning(false); setTimerLeft(0); }} />
                  </Row>
                </Surface>
              ) : null}
              <Row gap={space.xs}>
                <Button size="md" variant="secondary" label="Previous" icon="chevron-back-outline" disabled={step === 0} onPress={() => { setTimerRunning(false); setTimerLeft(0); setStep((s) => Math.max(0, s - 1)); }} />
                <View style={{ flex: 1 }}><Button size="md" label={step >= steps.length - 1 ? 'Finish' : 'Next step'} trailingIcon={step >= steps.length - 1 ? 'checkmark-done-outline' : 'chevron-forward-outline'} disabled={step >= steps.length - 1} onPress={() => { setTimerRunning(false); setTimerLeft(0); setStep((s) => Math.min(steps.length - 1, s + 1)); }} /></View>
              </Row>
              {steps.length > 1 ? <Row wrap gap={6}>{steps.map((_, i) => <Pressable key={i} accessibilityRole="button" accessibilityLabel={`Go to step ${i + 1}`} onPress={() => { setTimerRunning(false); setTimerLeft(0); setStep(i); }} style={[styles.stepDot, { backgroundColor: i === step ? c.pal.primary : i < step ? c.pal.accent : c.line }]}><Text variant="caption" color={i <= step ? '#FFFFFF' : c.muted} weight="bold">{i + 1}</Text></Pressable>)}</Row> : null}
            </Stack>
          </LifeCard>
        </LifeSection>
        {mealEntryId ? <Button label="Mark this meal prepared" icon="checkmark-circle-outline" onPress={() => void markPrepared()} /> : null}
        <LifeNotice>Screen-awake follows your device auto-lock settings in this build. Recipes are cached securely on this device for offline cooking and cleared on sign-out.</LifeNotice>
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 32 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  ingredientRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  stepDot: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
