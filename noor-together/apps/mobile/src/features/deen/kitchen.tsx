/** Ramadan Kitchen: shared weekly meal calendar, recipes, groceries, prep tasks and leftovers. */
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, Dialog, ErrorState, Icon, IconButton, Loading, Pill, Row, Segmented, Select, Stack, Text, TextField, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import type { MealPlanDto, RecipeDto } from '@noor-together/types';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenSection, todayIso, useDeenColors } from './shared';

const dayName = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' });
function weekOf(day: string): string[] {
  const d = new Date(`${day}T00:00:00Z`);
  const offset = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - offset);
  return Array.from({ length: 7 }, (_, i) => new Date(d.getTime() + i * 86_400_000).toISOString().slice(0, 10));
}
const splitLines = (v: string) => v.split('\n').map((x) => x.trim()).filter(Boolean);
const splitCommas = (v: string) => v.split(',').map((x) => x.trim()).filter(Boolean);

export function RamadanKitchenScreen() {
  const c = useDeenColors();
  const toast = useToast();
  const me = useMe();
  const [day, setDay] = useState<string | null>(todayIso());
  const [meal, setMeal] = useState<'suhoor' | 'iftar'>('iftar');
  const [title, setTitle] = useState('');
  const [recipeKey, setRecipeKey] = useState<string | null>(null);
  const [servings, setServings] = useState('2');
  const [guests, setGuests] = useState('0');
  const [assignedTo, setAssignedTo] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [leftoverPlan, setLeftoverPlan] = useState('');
  const [prepText, setPrepText] = useState('');
  const [grocery, setGrocery] = useState('');
  const [groceryQty, setGroceryQty] = useState('');
  const [collection, setCollection] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [showNewRecipe, setShowNewRecipe] = useState(false);
  const [newRecipe, setNewRecipe] = useState({ title: '', meal: 'both' as RecipeDto['meal'], collection: 'family', summary: '', ingredients: '', steps: '', allergens: '', foodSafety: '' });
  const [confirmDeleteRecipe, setConfirmDeleteRecipe] = useState<string | null>(null);

  const selectedDay = day ?? todayIso();
  const week = useMemo(() => weekOf(selectedDay), [selectedDay]);
  const meals = useQuery({ queryKey: ['deen', 'meals'], queryFn: () => api.deen.meals.list() });
  const recipes = useQuery({ queryKey: ['deen', 'meals', 'recipes', collection, term], queryFn: () => api.deen.meals.recipes({ collection: collection ?? undefined, search: term || undefined }) });
  const partner = me.data?.couple?.partner;

  const createMeal = useAction(async () => api.deen.meals.create({
    day: selectedDay, meal, title: title.trim(), recipeKey, servings: Math.max(1, Math.min(50, Number(servings) || 2)),
    guestCount: Math.max(0, Math.min(100, Number(guests) || 0)), assignedTo: assignedTo || null, notes: notes.trim() || null,
    leftoverPlan: leftoverPlan.trim() || null, prepTasks: splitLines(prepText).map((label, i) => ({ id: `t-${Date.now()}-${i}`, label, done: false })),
  }), {
    invalidate: [['deen', 'meals']],
    onDone: () => { setTitle(''); setNotes(''); setLeftoverPlan(''); setPrepText(''); setGuests('0'); setRecipeKey(null); toast({ message: 'Meal added to your shared plan.', tone: 'success' }); },
  });
  const updateMeal = useAction(async ({ id, patch }: { id: string; patch: Partial<MealPlanDto> }) => api.deen.meals.update(id, patch as never), { invalidate: [['deen', 'meals']] });
  const removeMeal = useAction(async (id: string) => api.deen.meals.remove(id), { invalidate: [['deen', 'meals']] });
  const addGrocery = useAction(async () => api.deen.meals.addGrocery({ label: grocery.trim(), quantity: groceryQty.trim() || null }), { invalidate: [['deen', 'meals']], onDone: () => { setGrocery(''); setGroceryQty(''); } });
  const checkGrocery = useAction(async ({ id, checked }: { id: string; checked: boolean }) => api.deen.meals.updateGrocery(id, { checked }), { invalidate: [['deen', 'meals']] });
  const removeGrocery = useAction(async (id: string) => api.deen.meals.removeGrocery(id), { invalidate: [['deen', 'meals']] });
  const favorite = useAction(async ({ key, on }: { key: string; on: boolean }) => (on ? api.deen.meals.unfavoriteRecipe(key) : api.deen.meals.favoriteRecipe(key)), { invalidate: [['deen', 'meals', 'recipes']] });
  const createRecipe = useAction(async () => api.deen.meals.createRecipe({
    title: newRecipe.title.trim(), meal: newRecipe.meal, collection: newRecipe.collection, summary: newRecipe.summary.trim(),
    ingredients: splitLines(newRecipe.ingredients), steps: splitLines(newRecipe.steps), allergens: splitCommas(newRecipe.allergens), foodSafety: newRecipe.foodSafety.trim(),
  }), {
    invalidate: [['deen', 'meals', 'recipes']],
    onDone: () => { setShowNewRecipe(false); setNewRecipe({ title: '', meal: 'both', collection: 'family', summary: '', ingredients: '', steps: '', allergens: '', foodSafety: '' }); toast({ message: 'Recipe saved for your household.', tone: 'success' }); },
  });
  const removeRecipe = useAction(async (id: string) => api.deen.meals.deleteRecipe(id), { invalidate: [['deen', 'meals', 'recipes']], onDone: () => toast({ message: 'Recipe removed.', tone: 'success' }) });

  if (meals.isLoading || recipes.isLoading) return <Loading layout="cards" />;
  if (meals.isError || !meals.data || recipes.isError || !recipes.data) return <ErrorState message={errorText(meals.error ?? recipes.error)} onRetry={() => { void meals.refetch(); void recipes.refetch(); }} />;
  const dayMeals = meals.data.items.filter((m) => m.day === selectedDay);
  const dayCount = new Map<string, number>();
  for (const m of meals.data.items) dayCount.set(m.day, (dayCount.get(m.day) ?? 0) + 1);
  const recipeChoices = [{ value: '', label: 'No linked recipe' }, ...recipes.data.items.map((r) => ({ value: r.key, label: `${r.title}${r.userRecipe ? ' (ours)' : ''}`, description: r.meal === 'both' ? 'Suhoor or iftar' : r.meal }))];
  const collections = [{ key: '', title: 'All recipes' }, ...recipes.data.collections];

  return (
    <Stack gap={space.lg}>
      <DeenHero variant="ramadan" eyebrow="SHARED TABLE" title="Ramadan Kitchen" body="Plan the week gently: suhoor, iftar, guests, groceries, prep tasks and leftovers." />
      <DeenNotice>Meal plans, groceries and household recipes are shared with your spouse. Allergen and food-safety notes are general reminders, not medical or nutritional advice. Check labels and adapt to your household.</DeenNotice>

      <DeenSection title="Weekly meal calendar" subtitle="Tap a day to see and plan its meals.">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 2 }}>
          {week.map((d) => {
            const active = d === selectedDay;
            const count = dayCount.get(d) ?? 0;
            return (
              <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: active }} accessibilityLabel={`${dayName(d)} ${d}, ${count} meals planned`} onPress={() => setDay(d)}
                style={[styles.dayChip, { backgroundColor: active ? '#245447' : c.card, borderColor: active ? '#D6B477' : c.border }]}>
                <Text variant="caption" color={active ? '#D6B477' : c.muted}>{dayName(d)}</Text>
                <Text variant="headline" color={active ? '#FAF7EF' : c.text}>{Number(d.slice(8))}</Text>
                <View style={styles.dots}>{[0, 1, 2].map((i) => <View key={i} style={[styles.dot, { backgroundColor: i < Math.min(2, count) ? (active ? '#D6B477' : c.emerald) : 'transparent', borderColor: active ? 'rgba(250,247,239,0.35)' : c.border }]} />)}</View>
              </Pressable>
            );
          })}
        </ScrollView>
        {dayMeals.length === 0 ? <Text variant="small" muted>No meals planned for {selectedDay} yet. Keep it simple.</Text> : dayMeals.map((m) => (
          <DeenCard key={m.id}>
            <Stack gap={space.xs}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="label" color={m.meal === 'suhoor' ? c.emerald : c.gold}>{m.meal.toUpperCase()}</Text>
                  <Text variant="cardTitle">{m.title}</Text>
                  <Text variant="caption" muted>{m.servings} servings{m.guestCount ? ` · ${m.guestCount} guests` : ''}{m.assignedTo ? ` · ${m.assignedTo === me.data?.user.id ? 'Me' : partner?.displayName ?? 'Spouse'}` : ''}</Text>
                  {m.notes ? <Text variant="small" muted>{m.notes}</Text> : null}
                  {m.leftoverPlan ? <Text variant="caption" color={c.emerald}>Leftovers: {m.leftoverPlan}</Text> : null}
                </Stack>
                <IconButton icon="trash-outline" size={36} label={`Remove ${m.title}`} onPress={() => removeMeal.mutate(m.id)} />
              </Row>
              {m.prepTasks.length ? (
                <Stack gap={4}>
                  {m.prepTasks.map((t) => (
                    <Pressable key={t.id} accessibilityRole="checkbox" accessibilityState={{ checked: t.done }} accessibilityLabel={`Prep task: ${t.label}`} onPress={() => updateMeal.mutate({ id: m.id, patch: { prepTasks: m.prepTasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)) } })}
                      style={styles.taskRow}>
                      <View style={[styles.check, { borderColor: t.done ? c.emerald : c.border, backgroundColor: t.done ? c.emerald : 'transparent' }]}>{t.done ? <Icon name="checkmark" size={13} color="#FFFDF7" /> : null}</View>
                      <Text variant="small" color={t.done ? c.muted : c.text} style={{ textDecorationLine: t.done ? 'line-through' : 'none', flex: 1 }}>{t.label}</Text>
                    </Pressable>
                  ))}
                </Stack>
              ) : null}
            </Stack>
          </DeenCard>
        ))}
      </DeenSection>

      <DeenSection title="Add a meal" subtitle="Both spouses can edit the shared plan.">
        <DeenCard>
          <Stack gap={space.sm}>
            <TextField label="Meal title" value={title} onChangeText={setTitle} placeholder="Lentil soup, dates and flatbread" maxLength={120} />
            <Segmented value={meal} onChange={setMeal} label="Meal" options={[{ value: 'suhoor', label: 'Suhoor', icon: 'cafe-outline' }, { value: 'iftar', label: 'Iftar', icon: 'restaurant-outline' }]} />
            <Select label="Linked recipe (optional)" value={recipeKey} onChange={(v) => { const k = v || null; setRecipeKey(k); const r = recipes.data.items.find((x) => x.key === k); if (r && !title.trim()) setTitle(r.title); }} options={recipeChoices} />
            <Row gap={space.sm}>
              <View style={{ flex: 1 }}><TextField label="Servings" value={servings} onChangeText={setServings} keyboardType="number-pad" /></View>
              <View style={{ flex: 1 }}><TextField label="Guests" value={guests} onChangeText={setGuests} keyboardType="number-pad" /></View>
            </Row>
            {partner ? <Select label="Who is preparing?" value={assignedTo} onChange={setAssignedTo} options={[{ value: '', label: 'Either of us' }, { value: me.data!.user.id, label: 'Me' }, { value: partner.id, label: partner.displayName ?? 'My spouse' }]} /> : null}
            <TextField label="Notes (optional)" value={notes} onChangeText={setNotes} placeholder="Allergies, timing, shopping notes…" multiline maxLength={600} />
            <TextField label="Leftover plan (optional)" value={leftoverPlan} onChangeText={setLeftoverPlan} placeholder="Freeze half the soup for tomorrow" maxLength={300} />
            <TextField label="Prep tasks (one per line, optional)" value={prepText} onChangeText={setPrepText} placeholder={'Soak lentils\nChop vegetables\nSet table'} multiline maxLength={800} />
            <Button label="Save meal plan" icon="restaurant-outline" loading={createMeal.isPending} disabled={!title.trim()} onPress={() => createMeal.mutate(undefined as never)} />
          </Stack>
        </DeenCard>
      </DeenSection>

      <DeenSection title="Shared grocery list" subtitle="Updates sync with your spouse.">
        <DeenCard>
          <Stack gap={space.sm}>
            <Row gap={space.sm}>
              <View style={{ flex: 2 }}><TextField label="Grocery item" value={grocery} onChangeText={setGrocery} placeholder="Red lentils" /></View>
              <View style={{ flex: 1 }}><TextField label="Qty" value={groceryQty} onChangeText={setGroceryQty} placeholder="1 kg" /></View>
            </Row>
            <Button size="sm" variant="secondary" label="Add item" icon="add-circle-outline" loading={addGrocery.isPending} disabled={!grocery.trim()} onPress={() => addGrocery.mutate(undefined as never)} />
            {meals.data.groceries.length === 0 ? <Text variant="small" muted>No groceries yet.</Text> : meals.data.groceries.map((g) => (
              <Row key={g.id} gap={space.xs} style={[styles.groceryRow, { borderColor: c.border, backgroundColor: c.card }]}>
                <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: g.checked }} accessibilityLabel={`${g.label}${g.quantity ? `, ${g.quantity}` : ''}`} onPress={() => checkGrocery.mutate({ id: g.id, checked: !g.checked })}
                  style={[styles.check, { borderColor: g.checked ? c.emerald : c.border, backgroundColor: g.checked ? c.emerald : 'transparent' }]}>
                  {g.checked ? <Icon name="checkmark" size={14} color="#FFFDF7" /> : null}
                </Pressable>
                <Text style={{ flex: 1, textDecorationLine: g.checked ? 'line-through' : 'none' }} color={g.checked ? c.muted : c.text}>{g.label}{g.quantity ? ` · ${g.quantity}` : ''}</Text>
                <IconButton icon="close-outline" size={32} label={`Remove ${g.label}`} onPress={() => removeGrocery.mutate(g.id)} />
              </Row>
            ))}
          </Stack>
        </DeenCard>
      </DeenSection>

      <DeenSection title="Recipe collections" subtitle="Original NOOR recipes plus recipes you add. Regional collections never assume one cuisine." action={<Button size="sm" variant="tertiary" label={showNewRecipe ? 'Close' : 'Add recipe'} onPress={() => setShowNewRecipe((v) => !v)} />}>
        {showNewRecipe ? (
          <DeenCard>
            <Stack gap={space.sm}>
              <Text variant="cardTitle">Add a household recipe</Text>
              <TextField label="Recipe title" value={newRecipe.title} onChangeText={(v) => setNewRecipe({ ...newRecipe, title: v })} maxLength={120} />
              <Row gap={space.sm}>
                <View style={{ flex: 1 }}><Select label="Meal" value={newRecipe.meal} onChange={(v) => setNewRecipe({ ...newRecipe, meal: v as RecipeDto['meal'] })} options={[{ value: 'both', label: 'Suhoor or iftar' }, { value: 'suhoor', label: 'Suhoor' }, { value: 'iftar', label: 'Iftar' }]} /></View>
                <View style={{ flex: 1 }}><Select label="Collection" value={newRecipe.collection} onChange={(v) => setNewRecipe({ ...newRecipe, collection: v })} options={recipes.data.collections.map((x) => ({ value: x.key, label: x.title }))} /></View>
              </Row>
              <TextField label="Short summary" value={newRecipe.summary} onChangeText={(v) => setNewRecipe({ ...newRecipe, summary: v })} maxLength={300} />
              <TextField label="Ingredients (one per line)" value={newRecipe.ingredients} onChangeText={(v) => setNewRecipe({ ...newRecipe, ingredients: v })} multiline maxLength={2000} />
              <TextField label="Steps (one per line)" value={newRecipe.steps} onChangeText={(v) => setNewRecipe({ ...newRecipe, steps: v })} multiline maxLength={3000} />
              <TextField label="Allergens (comma separated)" value={newRecipe.allergens} onChangeText={(v) => setNewRecipe({ ...newRecipe, allergens: v })} placeholder="Dairy, gluten" />
              <TextField label="Food safety note" value={newRecipe.foodSafety} onChangeText={(v) => setNewRecipe({ ...newRecipe, foodSafety: v })} placeholder="Cook thoroughly; refrigerate within 2 hours…" multiline maxLength={600} />
              <Button label="Save household recipe" icon="save-outline" loading={createRecipe.isPending} disabled={!newRecipe.title.trim()} onPress={() => createRecipe.mutate(undefined as never)} />
            </Stack>
          </DeenCard>
        ) : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.xs, paddingVertical: 2 }}>
          {collections.map((col) => <Chip key={col.key} label={col.title} selected={(collection ?? '') === col.key} onPress={() => setCollection(col.key || null)} />)}
        </ScrollView>
        <Row gap={space.sm}>
          <View style={{ flex: 1 }}><TextField label="Search recipes" value={search} onChangeText={setSearch} placeholder="soup, dates, lentils…" /></View>
          <Button size="md" variant="secondary" label="Search" icon="search-outline" onPress={() => setTerm(search.trim())} />
        </Row>
        {recipes.data.items.length === 0 ? <Text variant="small" muted>No recipes match this filter.</Text> : recipes.data.items.map((r) => {
          const open = expanded === r.key;
          const userId = r.userRecipe ? r.key.slice(5) : null;
          return (
            <DeenCard key={r.key}>
              <Stack gap={space.xs}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="label" color={c.gold}>{recipes.data.collections.find((x) => x.key === r.collection)?.title.toUpperCase() ?? 'RECIPE'} · {r.region ?? 'Original'}</Text>
                    <Text variant="cardTitle">{r.title}</Text>
                  </Stack>
                  <IconButton icon={r.favorite ? 'heart' : 'heart-outline'} size={36} label={r.favorite ? 'Remove from favourites' : 'Favourite recipe'} onPress={() => favorite.mutate({ key: r.key, on: Boolean(r.favorite) })} />
                </Row>
                <Text variant="small" muted>{r.summary}</Text>
                <Row wrap gap={space.xs}>
                  <Pill label={r.meal === 'both' ? 'Suhoor or iftar' : r.meal} tone="surface" />
                  <Pill label={`Allergens: ${r.allergens.length ? r.allergens.join(', ') : 'none highlighted'}`} tone="rewardSoft" />
                  {r.userRecipe ? <Pill label="Our household recipe" tone="primarySoft" /> : null}
                </Row>
                <Row wrap gap={space.xs}>
                  <Button size="sm" variant="secondary" label={open ? 'Hide recipe' : 'View recipe'} onPress={() => setExpanded(open ? null : r.key)} />
                  <Button size="sm" variant="secondary" icon="add-circle-outline" label="Use in meal plan" onPress={() => { setRecipeKey(r.key); setTitle(r.title); toast({ message: 'Recipe selected — choose the day and save your meal.', tone: 'info' }); }} />
                  {userId ? <Button size="sm" variant="outline" icon="trash-outline" label="Delete recipe" onPress={() => setConfirmDeleteRecipe(userId)} /> : null}
                </Row>
                {open ? (
                  <Stack gap={space.xs}>
                    <Text variant="label" color={c.emerald}>INGREDIENTS</Text>
                    {r.ingredients.map((i) => <Text key={i} variant="small" color={c.text}>• {i}</Text>)}
                    <Text variant="caption" muted>Adjust ingredient quantities proportionally for the servings in your meal plan; a base recipe usually serves two to four.</Text>
                    <Text variant="label" color={c.emerald}>STEPS</Text>
                    {r.steps.map((s, i) => <Text key={s} variant="small" color={c.text}>{i + 1}. {s}</Text>)}
                    <Text variant="caption" color={c.gold}>Allergens: {r.allergens.length ? r.allergens.join(', ') : 'None highlighted — check labels.'}</Text>
                    <Text variant="caption" muted>Food safety: {r.foodSafety}</Text>
                  </Stack>
                ) : null}
              </Stack>
            </DeenCard>
          );
        })}
        <DeenNotice>{recipes.data.notice}</DeenNotice>
      </DeenSection>
      <DeenNotice tone="gold">Phase 8 household management will build on these shared meal, grocery, leftover and prep-task records. No bank, delivery or nutrition-tracking integration is included.</DeenNotice>
      <Dialog visible={Boolean(confirmDeleteRecipe)} title="Delete this household recipe?" body="It will be removed from the shared recipe collection for both spouses." confirmLabel="Delete recipe" destructive loading={removeRecipe.isPending} onConfirm={() => { if (confirmDeleteRecipe) removeRecipe.mutate(confirmDeleteRecipe); setConfirmDeleteRecipe(null); }} onClose={() => setConfirmDeleteRecipe(null)} />
    </Stack>
  );
}

const styles = StyleSheet.create({
  dayChip: { width: 62, borderRadius: radius.lg, borderWidth: 1, paddingVertical: space.xs, alignItems: 'center', gap: 2 },
  dots: { flexDirection: 'row', gap: 3, marginTop: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, borderWidth: StyleSheet.hairlineWidth },
  taskRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 32 },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  groceryRow: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: space.sm, minHeight: 48 },
});
