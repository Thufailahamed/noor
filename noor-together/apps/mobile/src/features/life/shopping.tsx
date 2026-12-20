/** Smart shopping lists, supermarket Shopping Mode with offline queue, and household pantry. */
import { ApiFailure } from '@noor-together/api-client';
import { estimateShoppingTotal, shoppingCategories, shoppingCategoryKeys, type ShoppingCategoryKey } from '@noor-together/life';
import { radius, space } from '@noor-together/design-tokens';
import { formatDate } from '@noor-together/localization';
import { Button, Chip, Icon, IconButton, Pill, Row, Screen, SearchField, Select, Stack, Surface, Text, TextField, Toggle, useTheme, useToast, OurLifeArt } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import { useAction, useMe, useOffline } from '../../lib/hooks';
import { cacheShoppingList, enqueueShoppingMutation, loadCachedShoppingList, loadShoppingQueue, newClientMutationId, saveShoppingQueue } from './offline-shopping';
import { LifeCard, LifeError, LifeHero, LifeLoading, LifeNotice, LifeSection, PrivacyPill, moneyInputMinor, shortDay, todayIso, useLifeColors } from './shared';

const CURRENCIES = ['USD', 'AED', 'SAR', 'GBP', 'EUR', 'LKR', 'INR', 'PKR', 'MYR', 'IDR', 'CAD', 'AUD', 'SGD'].map((c) => ({ value: c, label: c }));

export function LifeShoppingScreen() {
  const me = useMe().data;
  const toast = useToast();
  const c = useLifeColors('shopping');
  const { colors } = useTheme();
  const offline = useOffline();
  const queryClient = useQueryClient();
  const lists = useQuery({ queryKey: ['life', 'shopping', 'lists'], queryFn: api.life.shopping.lists });
  const [listId, setListId] = useState('');
  const activeId = listId || lists.data?.items[0]?.id || '';
  const detail = useQuery({ queryKey: ['life', 'shopping', 'list', activeId], queryFn: () => api.life.shopping.list(activeId), enabled: Boolean(activeId) });
  const templates = useQuery({ queryKey: ['life', 'shopping', 'templates'], queryFn: api.life.shopping.templates });
  const [name, setName] = useState(''); const [qty, setQty] = useState(''); const [unit, setUnit] = useState(''); const [price, setPrice] = useState('');
  const [newListName, setNewListName] = useState(''); const [listForm, setListForm] = useState(false);
  const [pending, setPending] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState('');
  useEffect(() => { if (me?.user.id) void loadShoppingQueue(me.user.id).then((q) => setPending(q.length)); }, [me?.user.id, detail.dataUpdatedAt]);
  useEffect(() => { if (me?.user.id && detail.data) void cacheShoppingList(me.user.id, activeId, detail.data); }, [me?.user.id, activeId, detail.data]);
  const createList = useAction(async (templateKey?: string) => api.life.shopping.createList({ name: newListName.trim() || 'New list', templateKey }), { invalidate: [['life']], onDone: (r) => { setNewListName(''); setListForm(false); setListId(r.id); } });
  const addItem = useAction(async () => api.life.shopping.addItem(activeId, { name: name.trim(), quantity: qty.trim() ? Number(qty) : null, unit: unit.trim() || null, estimatedPriceMinor: price.trim() ? moneyInputMinor(price) : null, currency: price.trim() ? 'USD' : null }), { invalidate: [['life']], onDone: () => { setName(''); setQty(''); setUnit(''); setPrice(''); } });
  const updateItem = useAction(async ({ id, patch }: { id: string; patch: Record<string, unknown> }) => api.life.shopping.updateItem(id, patch), { invalidate: [['life']] });
  const removeItem = useAction(async (id: string) => api.life.shopping.removeItem(id), { invalidate: [['life']] });
  const clearCompleted = useAction(async () => api.life.shopping.clearCompleted(activeId), { invalidate: [['life']] });
  const applyTemplate = useAction(async (templateId: string) => api.life.shopping.applyTemplate(activeId, templateId), { invalidate: [['life']] });
  const saveTemplate = useAction(async () => api.life.shopping.createTemplate({ title: detail.data?.name ?? 'Shopping template', fromListId: activeId }), { onDone: () => { toast({ message: 'Saved as a reusable template.', tone: 'success' }); void templates.refetch(); } });

  if (lists.isLoading) return <LifeLoading />;
  if (lists.isError || !lists.data) return <LifeError message={errorText(lists.error)} onRetry={() => void lists.refetch()} />;
  if (!activeId) return <Screen title="Shopping" onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}><LifeNotice>No list yet.</LifeNotice></Screen>;
  const d = detail.data;
  const items = (d?.items ?? []).filter((i) => !selectedCategory || i.category === selectedCategory);
  const activeCount = d?.items.filter((i) => !i.checked).length ?? 0;

  const toggleOffline = async (item: NonNullable<typeof d>['items'][number]) => {
    const nextChecked = !item.checked;
    const mutationId = newClientMutationId();
    // Optimistic update in the cache, then attempt the server; if offline queue the idempotent mutation.
    queryClient.setQueryData(['life', 'shopping', 'list', activeId], (old: typeof d) => old ? { ...old, items: old.items.map((x) => x.id === item.id ? { ...x, checked: nextChecked } : x), remainingCount: old.remainingCount + (nextChecked ? -1 : 1) } : old);
    try {
      await api.life.shopping.updateItem(item.id, { checked: nextChecked, baseVersion: item.version, clientMutationId: mutationId });
      await queryClient.invalidateQueries({ queryKey: ['life'] });
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'offline' && me?.user.id) {
        const queue = await enqueueShoppingMutation(me.user.id, { id: mutationId, clientMutationId: mutationId, entity: 'shopping_item', op: nextChecked ? 'complete' : 'update', entityId: item.id, payload: { itemId: item.id, checked: nextChecked, baseVersion: item.version }, baseVersion: item.version, createdAt: Date.now() });
        setPending(queue.length);
        toast({ message: 'Saved offline — will sync when you reconnect.', tone: 'info' });
      } else {
        toast({ message: errorText(error), tone: 'error' });
        await queryClient.invalidateQueries({ queryKey: ['life'] });
      }
    }
  };

  return (
    <Screen title="Shopping" subtitle="One shared list, updated in real time — and offline-ready in shopping mode." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/overview'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="shopping" eyebrow="MARKET READY" title="Our shopping lists" body="Add items naturally; a deterministic household dictionary organizes them into categories you can always correct." art="shopping" variant={0}>
          <Row wrap gap={space.xs}>
            <Button size="sm" label="Shopping mode" icon="cart-outline" onPress={() => router.push({ pathname: '/future/shopping-mode', params: { id: activeId } })} />
            <Button size="sm" variant="secondary" label="Pantry" icon="file-tray-stacked-outline" onPress={() => router.push('/future/pantry')} />
            <Button size="sm" variant="tertiary" label={listForm ? 'Cancel' : 'New list'} icon={listForm ? 'close-outline' : 'add-outline'} onPress={() => setListForm((v) => !v)} />
          </Row>
        </LifeHero>
        {offline || pending > 0 ? <LifeNotice tone="gentle">{offline ? 'You are offline. Shopping mode saves changes securely on this device.' : ''} {pending > 0 ? `${pending} offline change${pending === 1 ? '' : 's'} waiting to sync.` : ''}</LifeNotice> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
          {lists.data.items.map((l) => <Chip key={l.id} label={l.name} count={l.remainingCount} selected={activeId === l.id} onPress={() => { setListId(l.id); setSelectedCategory(''); }} />)}
        </ScrollView>
        {listForm ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="List name" value={newListName} onChangeText={setNewListName} placeholder="Weekly shop" />
              <Button label="Create empty list" loading={createList.isPending} disabled={!newListName.trim()} onPress={() => createList.mutate(undefined as never)} />
              <Text variant="label" muted>OR START FROM A TEMPLATE</Text>
              <Row wrap gap={space.xs}>
                {(templates.data?.items ?? []).filter((t) => t.key).map((t) => <Button key={t.id} size="sm" variant="secondary" label={t.title} onPress={() => { setNewListName(t.title); createList.mutate(t.key ?? undefined); }} />)}
              </Row>
            </Stack>
          </LifeCard>
        ) : null}
        {detail.isLoading ? <LifeLoading /> : detail.isError || !d ? <LifeError message={errorText(detail.error)} onRetry={() => void detail.refetch()} /> : (
          <>
            <LifeCard>
              <Stack gap={space.sm}>
                <Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text variant="headline">{d.name}</Text><Text variant="small" muted>{activeCount} remaining · {d.items.length - activeCount} completed{d.estimatedTotalMinor !== null ? ` · est. ${d.currency ?? 'USD'} ${(d.estimatedTotalMinor / 100).toFixed(2)}` : ''}</Text></Stack><OurLifeArt category="shopping" variant={d.items.length} size={54} rounded={radius.md} /></Row>
                <Row gap={space.xs} wrap>
                  <TextField label="Quick add item" value={name} onChangeText={setName} placeholder="Milk, bananas, lentils…" style={{ minWidth: 180 }} />
                </Row>
                <Row gap={space.xs}>
                  <View style={{ flex: 1 }}><TextField label="Qty" value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="1" /></View>
                  <View style={{ flex: 1 }}><TextField label="Unit" value={unit} onChangeText={setUnit} placeholder="kg, L" /></View>
                  <View style={{ flex: 1 }}><TextField label="Est. price" value={price} onChangeText={setPrice} keyboardType="decimal-pad" placeholder="0.00" /></View>
                </Row>
                <Button label="Add to list" icon="add-circle-outline" loading={addItem.isPending} disabled={!name.trim()} onPress={() => addItem.mutate(undefined as never)} />
              </Stack>
            </LifeCard>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              <Chip label="All" selected={!selectedCategory} onPress={() => setSelectedCategory('')} />
              {shoppingCategoryKeys.map((k) => <Chip key={k} label={shoppingCategories[k].label} selected={selectedCategory === k} onPress={() => setSelectedCategory(k)} />)}
            </ScrollView>
            <LifeSection title="Items" subtitle="Tap the circle to check off. Changes sync with your spouse." action={<Button size="sm" variant="tertiary" label="Clear done" onPress={() => clearCompleted.mutate(undefined as never)} />}>
              {items.length === 0 ? <LifeNotice>Nothing here yet. Add what you need — no pressure to fill every category.</LifeNotice> : items.map((item) => (
                <LifeCard key={item.id} style={{ opacity: item.checked ? 0.72 : 1 }}>
                  <Row gap={space.sm} align="center">
                    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }} accessibilityLabel={`${item.name}, ${item.checked ? 'completed' : 'remaining'}`} onPress={() => void toggleOffline(item)} hitSlop={8} style={[styles.bigCheck, { borderColor: item.checked ? c.pal.primary : c.line, backgroundColor: item.checked ? c.pal.primary : 'transparent' }]}>
                      {item.checked ? <Icon name="checkmark" size={18} color="#FFFFFF" /> : null}
                    </Pressable>
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text weight="semibold" style={{ textDecorationLine: item.checked ? 'line-through' : 'none' }}>{item.name}{item.quantity ? ` · ${item.quantity}${item.unit ? ` ${item.unit}` : ''}` : ''}</Text>
                      <Text variant="caption" muted>{shoppingCategories[item.category as ShoppingCategoryKey]?.label ?? item.category}{item.estimatedPriceMinor !== null ? ` · est. ${item.currency ?? 'USD'} ${(item.estimatedPriceMinor / 100).toFixed(2)}` : ''}{item.storeName ? ` · ${item.storeName}` : ''}</Text>
                      <Row wrap gap={4}>{item.categoryManual ? <Pill label="Category corrected" tone="surfaceMuted" /> : null}{item.favorite ? <Pill label="Favourite" tone="rewardSoft" icon="heart" /> : null}</Row>
                    </Stack>
                    <IconButton size={36} icon="trash-outline" label={`Remove ${item.name}`} onPress={() => removeItem.mutate(item.id)} />
                  </Row>
                  <Row wrap gap={4} style={{ marginTop: space.xs }}>
                    {shoppingCategoryKeys.filter((k) => k !== item.category).slice(0, 4).map((k) => <Pressable key={k} accessibilityRole="button" accessibilityLabel={`Move ${item.name} to ${shoppingCategories[k].label}`} onPress={() => updateItem.mutate({ id: item.id, patch: { category: k, categoryManual: true } })} style={[styles.catChip, { backgroundColor: colors.surfaceMuted }]}><Text variant="caption">{shoppingCategories[k].label}</Text></Pressable>)}
                  </Row>
                </LifeCard>
              ))}
            </LifeSection>
            <LifeSection title="Reusable templates">
              <Row wrap gap={space.xs}>
                {(templates.data?.items ?? []).map((t) => <Button key={t.id} size="sm" variant="secondary" label={`${t.title} (${t.itemCount})`} onPress={() => applyTemplate.mutate(t.id)} />)}
                <Button size="sm" variant="tertiary" label="Save this list as template" icon="bookmark-outline" loading={saveTemplate.isPending} onPress={() => saveTemplate.mutate(undefined as never)} />
              </Row>
            </LifeSection>
            {d.recent.length ? (
              <LifeSection title="Frequently bought">
                <Row wrap gap={space.xs}>{d.recent.map((r) => <Button key={r.name} size="sm" variant="secondary" label={`${r.name}${r.lastPriceMinor ? ` · ${(r.lastPriceMinor / 100).toFixed(2)}` : ''}`} onPress={() => api.life.shopping.addItem(activeId, { name: r.name, category: r.category, estimatedPriceMinor: r.lastPriceMinor, currency: r.currency }).then(() => detail.refetch())} />)}</Row>
              </LifeSection>
            ) : null}
          </>
        )}
      </Stack>
    </Screen>
  );
}

export function LifeShoppingModeScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const me = useMe().data;
  const offline = useOffline();
  const toast = useToast();
  const c = useLifeColors('shopping');
  const { colors } = useTheme();
  const [listId, setListId] = useState(params.id ?? '');
  const lists = useQuery({ queryKey: ['life', 'shopping', 'lists'], queryFn: api.life.shopping.lists });
  const activeId = listId || lists.data?.items.find((l) => l.kind === 'shared')?.id || lists.data?.items[0]?.id || '';
  const detail = useQuery({ queryKey: ['life', 'shopping', 'list', activeId], queryFn: () => api.life.shopping.list(activeId), enabled: Boolean(activeId) });
  const [local, setLocal] = useState<Awaited<ReturnType<typeof api.life.shopping.list>> | null>(null);
  const [queue, setQueue] = useState<Array<{ id: string; clientMutationId: string; entity: 'shopping_item'; op: 'create' | 'complete' | 'update' | 'delete'; entityId?: string; payload: Record<string, unknown>; baseVersion: number | null; createdAt: number }>>([]);
  const [search, setSearch] = useState('');
  const [quick, setQuick] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [showDone, setShowDone] = useState(true);
  const flushing = useRef(false);
  const userId = me?.user.id ?? '';

  useEffect(() => {
    if (!userId) return;
    void loadShoppingQueue(userId).then((q) => setQueue(q as typeof queue));
  }, [userId]);
  useEffect(() => { if (detail.data) setLocal(detail.data); }, [detail.data]);
  useEffect(() => {
    if (!detail.data && activeId && userId) void loadCachedShoppingList<Awaited<ReturnType<typeof api.life.shopping.list>>>(userId, activeId).then((cached) => { if (cached) setLocal(cached); });
  }, [detail.data, activeId, userId]);
  const flush = async () => {
    if (!userId || flushing.current || offline) return;
    if (!queue.length) return;
    flushing.current = true; setSyncing(true);
    try {
      const res = await api.life.syncPush(queue.map((q) => ({ clientMutationId: q.clientMutationId, entity: q.entity, op: q.op, entityId: q.entityId, payload: q.payload, baseVersion: q.baseVersion })));
      // Applied/duplicate are done. Conflicts resolve to the server version below, so they leave the
      // queue (keeping them would re-push and re-toast on every visit). Failed mutations stay queued
      // for retry instead of being silently dropped.
      const done = new Set(res.results.filter((r) => r.status === 'applied' || r.status === 'duplicate' || r.status === 'conflict').map((r) => r.clientMutationId));
      const failedCount = res.results.filter((r) => r.status === 'failed').length;
      const remaining = queue.filter((q) => !done.has(q.clientMutationId));
      setQueue(remaining as typeof queue);
      await saveShoppingQueue(userId, remaining);
      if (res.conflicts > 0) {
        toast({ message: 'A change was updated by your spouse. Showing the latest list.', tone: 'info' });
        const fresh = await api.life.shopping.list(activeId);
        setLocal(fresh); await cacheShoppingList(userId, activeId, fresh);
      } else {
        await detail.refetch();
      }
      if (res.applied > 0) toast({ message: `${res.applied} offline change${res.applied === 1 ? '' : 's'} synced.`, tone: 'success' });
      if (failedCount > 0) toast({ message: `${failedCount} offline change${failedCount === 1 ? '' : 's'} could not sync and ${failedCount === 1 ? 'is' : 'are'} still queued here.`, tone: 'info' });
    } catch {
      // Stay queued and retry next time the screen becomes active or the user presses sync.
    } finally { flushing.current = false; setSyncing(false); }
  };
  useEffect(() => { if (!offline && queue.length) void flush(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [offline, queue.length]);
  const data = local ?? detail.data;
  if (lists.isLoading && !data) return <LifeLoading />;
  if (!data) return <Screen title="Shopping mode"><LifeError message={errorText(detail.error)} onRetry={() => void detail.refetch()} /></Screen>;

  const items = data.items;
  const remaining = items.filter((i) => !i.checked);
  const done = items.filter((i) => i.checked);
  const grouped = new Map<string, typeof items>();
  for (const item of [...remaining, ...done]) {
    if (search.trim() && !item.name.toLowerCase().includes(search.trim().toLowerCase())) continue;
    if (!showDone && item.checked) continue;
    const key = item.checked ? 'completed' : item.category;
    const list = grouped.get(key) ?? []; list.push(item); grouped.set(key, list);
  }
  const estimated = estimateShoppingTotal(remaining.map((i) => ({ estimatedPriceMinor: i.estimatedPriceMinor, quantity: i.quantity })));
  const currency = remaining.find((i) => i.estimatedPriceMinor !== null)?.currency ?? 'USD';

  const toggle = async (item: (typeof items)[number]) => {
    const nextChecked = !item.checked;
    const optimistic = { ...data, items: data.items.map((x) => x.id === item.id ? { ...x, checked: nextChecked, checkedAt: nextChecked ? Date.now() : null } : x) };
    setLocal({ ...optimistic, remainingCount: optimistic.items.filter((x) => !x.checked).length });
    if (userId) await cacheShoppingList(userId, activeId, optimistic);
    const mutationId = newClientMutationId();
    try {
      await api.life.shopping.updateItem(item.id, { checked: nextChecked, baseVersion: item.version, clientMutationId: mutationId });
      await detail.refetch();
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'offline' && userId) {
        const nextQueue = [...queue, { id: mutationId, clientMutationId: mutationId, entity: 'shopping_item' as const, op: nextChecked ? 'complete' as const : 'update' as const, entityId: item.id, payload: { itemId: item.id, checked: nextChecked, baseVersion: item.version }, baseVersion: item.version, createdAt: Date.now() }];
        setQueue(nextQueue);
        await saveShoppingQueue(userId, nextQueue);
        await cacheShoppingList(userId, activeId, optimistic);
      } else {
        toast({ message: errorText(error), tone: 'error' });
        await detail.refetch();
      }
    }
  };

  const quickAdd = async () => {
    if (!quick.trim()) return;
    const name = quick.trim(); setQuick('');
    try {
      await api.life.shopping.addItem(activeId, { name, source: 'manual' });
      await detail.refetch();
    } catch (error) {
      if (error instanceof ApiFailure && error.code === 'offline' && userId) {
        // Queue a real create mutation (the sync API supports it idempotently by clientMutationId).
        // It is applied when the connection returns; until then the item is pending, not yet on the list.
        const mutationId = newClientMutationId();
        const nextQueue = [...queue, { id: mutationId, clientMutationId: mutationId, entity: 'shopping_item' as const, op: 'create' as const, entityId: undefined, payload: { listId: activeId, name }, baseVersion: null, createdAt: Date.now() }];
        setQueue(nextQueue);
        await saveShoppingQueue(userId, nextQueue);
        toast({ message: 'No connection — “' + name + '” will be added to the list when you are back online.', tone: 'info' });
      } else toast({ message: errorText(error), tone: 'error' });
    }
  };
  const saveTemplate = async () => {
    try { await api.life.shopping.createTemplate({ title: data.name, fromListId: activeId }); toast({ message: 'Completed list saved as a reusable template.', tone: 'success' }); }
    catch (error) { toast({ message: errorText(error), tone: 'error' }); }
  };

  return (
    <Screen title="Shopping Mode" subtitle="Large targets, grouped by aisle, works offline." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/shopping'))} offline={offline}
      action={<IconButton icon="sync-outline" label="Sync offline changes" onPress={() => void flush()} disabled={offline || syncing || !queue.length} />}>
      <Stack gap={space.md}>
        <Surface style={{ backgroundColor: c.hero, borderColor: c.line }} raised={false}>
          <Stack gap={space.xs}>
            <Row style={{ justifyContent: 'space-between' }}><Stack gap={2} style={{ flex: 1 }}><Text variant="label" color={c.pal.primary}>SHOPPING MODE</Text><Text variant="headline">{data.name}</Text><Text variant="small" muted>{remaining.length} remaining · {done.length} completed{estimated > 0 ? ` · est. ${currency} ${(estimated / 100).toFixed(2)}` : ''}</Text></Stack><OurLifeArt category="shopping" variant={remaining.length} size={58} rounded={radius.md} /></Row>
            <Row gap={space.xs} wrap>
              {queue.length > 0 ? <Pill label={`${queue.length} pending offline${syncing ? ' · syncing…' : ''}`} tone="rewardSoft" icon="cloud-offline-outline" /> : <Pill label={offline ? 'Offline ready' : 'Synced'} tone={offline ? 'rewardSoft' : 'successSoft'} icon={offline ? 'cloud-offline-outline' : 'cloud-done-outline'} />}
              {lists.data?.items.length && lists.data.items.length > 1 ? lists.data.items.map((l) => <Chip key={l.id} label={l.name} selected={activeId === l.id} onPress={() => { setListId(l.id); setLocal(null); }} />) : null}
            </Row>
          </Stack>
        </Surface>
        <SearchField value={search} onChangeText={setSearch} placeholder="Search this list" />
        <Row gap={space.xs}>
          <View style={{ flex: 1 }}><TextField label="Quick add" value={quick} onChangeText={setQuick} placeholder="Item name" onSubmitEditing={() => void quickAdd()} returnKeyType="done" /></View>
          <Button size="md" label="Add" disabled={!quick.trim()} onPress={() => void quickAdd()} />
        </Row>
        {remaining.length === 0 && done.length > 0 ? (
          <LifeCard tone={c.soft}>
            <Stack gap={space.xs}>
              <Text variant="headline">All done</Text>
              <Text variant="small" muted>Everything on this list is checked off. You can recover an item, save the list as a template, or head home.</Text>
              <Row gap={space.xs} wrap><Button size="sm" variant="secondary" label="Save as template" onPress={() => void saveTemplate()} /><Button size="sm" variant="tertiary" label="Back to lists" onPress={() => router.replace('/future/shopping')} /></Row>
            </Stack>
          </LifeCard>
        ) : null}
        {[...grouped.entries()].map(([key, list]) => (
          <View key={key}>
            <Row gap={space.xs} style={{ marginBottom: space.xs }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: key === 'completed' ? colors.textSubtle : (shoppingCategories[key as ShoppingCategoryKey]?.color ?? colors.primary) }} />
              <Text variant="label" muted>{key === 'completed' ? 'COMPLETED (tap to recover)' : (shoppingCategories[key as ShoppingCategoryKey]?.label ?? key).toUpperCase()}</Text>
            </Row>
            <Stack gap={space.xs}>
              {list.map((item) => (
                <Pressable key={item.id} accessibilityRole="checkbox" accessibilityState={{ checked: item.checked }} accessibilityLabel={`${item.name}${item.quantity ? `, ${item.quantity} ${item.unit ?? ''}` : ''}, ${item.checked ? 'completed, tap to recover' : 'remaining'}`} onPress={() => void toggle(item)} style={({ pressed }) => [styles.modeRow, { backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderColor: item.checked ? c.line : c.pal.accent }]}>
                  <View style={[styles.modeCheck, { borderColor: item.checked ? c.line : c.pal.primary, backgroundColor: item.checked ? colors.surfaceMuted : 'transparent' }]}>{item.checked ? <Icon name="checkmark" size={26} color={c.pal.primary} /> : null}</View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="headline" color={item.checked ? c.muted : undefined} style={{ textDecorationLine: item.checked ? 'line-through' : 'none' }}>{item.name}</Text>
                    <Text variant="small" muted>{item.quantity ? `${item.quantity}${item.unit ? ` ${item.unit}` : ''}` : '1 item'}{item.estimatedPriceMinor !== null ? ` · ${item.currency ?? 'USD'} ${(item.estimatedPriceMinor / 100).toFixed(2)}` : ''}{item.notes ? ` · ${item.notes}` : ''}</Text>
                  </Stack>
                </Pressable>
              ))}
            </Stack>
          </View>
        ))}
        {done.length > 0 ? <Button variant="tertiary" size="sm" label={showDone ? 'Hide completed items' : `Show completed items (${done.length})`} onPress={() => setShowDone((v) => !v)} /> : null}
        <LifeNotice tone="privacy">Offline changes are stored in the secure account cache and cleared on sign-out. Both spouses can shop at once; each tap uses an idempotent mutation so a duplicate update is never applied twice.</LifeNotice>
      </Stack>
    </Screen>
  );
}

export function LifePantryScreen() {
  const c = useLifeColors('shopping');
  const [name, setName] = useState(''); const [qty, setQty] = useState(''); const [unit, setUnit] = useState(''); const [min, setMin] = useState(''); const [expires, setExpires] = useState(''); const [location, setLocation] = useState('');
  const [formOpen, setFormOpen] = useState(false); const [filter, setFilter] = useState<'all' | 'low' | 'soon'>('all');
  const [consumeFor, setConsumeFor] = useState<string | null>(null); const [consumeAmount, setConsumeAmount] = useState('1');
  const pantry = useQuery({ queryKey: ['life', 'pantry'], queryFn: () => api.life.pantry.list({}) });
  const create = useAction(async () => api.life.pantry.create({ name: name.trim(), quantity: qty.trim() ? Number(qty) : null, unit: unit.trim() || null, minimumQuantity: min.trim() ? Number(min) : null, expiresOn: expires.trim() || null, storageLocation: location.trim() || null }), { invalidate: [['life']], onDone: () => { setName(''); setQty(''); setUnit(''); setMin(''); setExpires(''); setLocation(''); setFormOpen(false); } });
  const consume = useAction(async (id: string) => api.life.pantry.consume(id, { amount: Number(consumeAmount) || 0 }), { invalidate: [['life']], onDone: () => setConsumeFor(null) });
  const remove = useAction(async (id: string) => api.life.pantry.remove(id), { invalidate: [['life']] });
  const addLow = useAction(async () => api.life.pantry.addLowStockToList(), { invalidate: [['life']] });
  if (pantry.isLoading) return <LifeLoading />;
  if (pantry.isError || !pantry.data) return <LifeError message={errorText(pantry.error)} onRetry={() => void pantry.refetch()} />;
  const { date: today } = { date: todayIso() };
  const items = pantry.data.items.filter((i) => filter === 'low' ? Boolean((i as { lowStock?: boolean }).lowStock) : filter === 'soon' ? Boolean((i as { expiringSoon?: boolean }).expiringSoon) : true);
  return (
    <Screen title="Pantry" subtitle="A light household inventory you update by hand." onBack={() => (router.canGoBack() ? router.back() : router.replace('/future/shopping'))}>
      <Stack gap={space.lg}>
        <LifeHero moduleKey="shopping" eyebrow="PANTRY" title="What is in our kitchen" body="Quantities are your estimates. Confirm them when you use something — no food-safety guarantees are made." art="food" variant={2}>
          <Row wrap gap={space.xs}><Button size="sm" label={formOpen ? 'Close' : 'Add pantry item'} icon={formOpen ? 'close-outline' : 'add-outline'} onPress={() => setFormOpen((v) => !v)} /><Button size="sm" variant="secondary" label="Add low-stock to shopping list" loading={addLow.isPending} onPress={() => addLow.mutate(undefined as never)} /></Row>
        </LifeHero>
        <LifeNotice>{pantry.data.notice}</LifeNotice>
        {formOpen ? (
          <LifeCard>
            <Stack gap={space.sm}>
              <TextField label="Item" value={name} onChangeText={setName} placeholder="Milk, rice, dates…" />
              <Row gap={space.xs}><View style={{ flex: 1 }}><TextField label="Quantity" value={qty} onChangeText={setQty} keyboardType="decimal-pad" /></View><View style={{ flex: 1 }}><TextField label="Unit" value={unit} onChangeText={setUnit} placeholder="kg, L" /></View><View style={{ flex: 1 }}><TextField label="Low at" value={min} onChangeText={setMin} keyboardType="decimal-pad" placeholder="1" /></View></Row>
              <TextField label="Expiry date (optional YYYY-MM-DD)" value={expires} onChangeText={setExpires} placeholder="2027-01-01" />
              <TextField label="Storage location (optional)" value={location} onChangeText={setLocation} placeholder="Fridge, top shelf" />
              <Button label="Save pantry item" loading={create.isPending} disabled={!name.trim()} onPress={() => create.mutate(undefined as never)} />
            </Stack>
          </LifeCard>
        ) : null}
        <Row wrap gap={space.xs}><Chip label="All" selected={filter === 'all'} onPress={() => setFilter('all')} /><Chip label="Low stock" selected={filter === 'low'} onPress={() => setFilter('low')} /><Chip label="Expiring soon" selected={filter === 'soon'} onPress={() => setFilter('soon')} /></Row>
        <LifeSection title="Pantry items" subtitle={`${today}`}>
          {items.length === 0 ? <LifeNotice>Nothing recorded in this view.</LifeNotice> : items.map((item) => {
            const lowStock = (item as { lowStock?: boolean }).lowStock;
            const expiringSoon = (item as { expiringSoon?: boolean }).expiringSoon;
            return (
              <LifeCard key={item.id}>
                <Stack gap={space.xs}>
                  <Row gap={space.sm} align="flex-start">
                    <OurLifeArt category="food" variant={item.category.length} size={46} rounded={radius.md} />
                    <Stack gap={2} style={{ flex: 1 }}>
                      <Text weight="semibold">{item.name}</Text>
                      <Text variant="caption" muted>{item.quantity ?? 0}{item.unit ? ` ${item.unit}` : ''} recorded{item.minimumQuantity !== null ? ` · low at ${item.minimumQuantity}` : ''}{item.expiresOn ? ` · expires ${shortDay(item.expiresOn)}` : ''}{item.storageLocation ? ` · ${item.storageLocation}` : ''}</Text>
                      <Row wrap gap={4}>{lowStock ? <Pill label="Low stock" tone="rewardSoft" icon="alert-circle-outline" /> : null}{expiringSoon ? <Pill label="Expiry date soon" tone="dangerSoft" icon="time-outline" /> : null}</Row>
                    </Stack>
                  </Row>
                  <Row wrap gap={space.xs}>
                    <Button size="sm" variant="secondary" label="Use amount" icon="remove-circle-outline" onPress={() => { setConsumeFor(consumeFor === item.id ? null : item.id); setConsumeAmount('1'); }} />
                    <Button size="sm" variant="tertiary" label="Remove" onPress={() => remove.mutate(item.id)} />
                  </Row>
                  {consumeFor === item.id ? (
                    <Surface tone="surfaceMuted">
                      <Stack gap={space.xs}>
                        <TextField label="Amount used (confirm)" value={consumeAmount} onChangeText={setConsumeAmount} keyboardType="decimal-pad" />
                        <Button size="sm" label="Confirm used" loading={consume.isPending} onPress={() => consume.mutate(item.id)} />
                      </Stack>
                    </Surface>
                  ) : null}
                </Stack>
              </LifeCard>
            );
          })}
        </LifeSection>
        {pantry.data.items.length === 0 ? <LifeNotice tone="privacy">Optional barcode scanning is prepared as an API integration point but no licensed product data provider is configured in this build.</LifeNotice> : null}
      </Stack>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bigCheck: { width: 32, height: 32, borderRadius: 16, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center' },
  catChip: { borderRadius: radius.pill, paddingHorizontal: space.xs, paddingVertical: 5 },
  modeRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 76, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.lg, borderWidth: 1.5 },
  modeCheck: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
});
