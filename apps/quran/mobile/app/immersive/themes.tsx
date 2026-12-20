import { foldSearch } from '@noor/quran-content';
import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, ScrollView, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { track } from '../../src/analytics/service';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePremium } from '../../src/billing';
import { premiumOffered } from '../../src/premium-prompt';
import { Backdrop, Poster } from '../../src/immersive/backdrop';
import { deleteThemeAsset, downloadThemeAsset } from '../../src/immersive/media';
import { TransferCancelled, useTransfers } from '../../src/immersive/download-jobs';
import { TransferControls } from '../../src/immersive/transfer-controls';
import { useImmersive } from '../../src/immersive/preferences';
import { collections, useThemes, type Theme } from '../../src/immersive/themes';
import { Action, Control, cream, jade, ImmersivePage, styles } from '../../src/immersive/ui';

export default function VisualThemes() {
  const themes = useThemes();
  const safe = useSafeAreaInsets();
  const [query, search] = useState('');
  const [filter, setFilter] = useState('all');
  const [preview, setPreview] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const transfers = useTransfers((state) => state.transfers);
  const [error, setError] = useState(false);
  const favorites = useImmersive((state) => state.favorites);
  const downloaded = useImmersive((state) => state.downloadedThemes);
  const current = useImmersive((state) => state.appearance.theme);
  const premium = usePremium();
  const theme = themes.find((item) => item.id === preview);
  const saved = theme ? downloaded.find((item) => item.id === theme.id) : undefined;
  const transferId = theme?.remote?.assets.map((asset) => `theme:${asset.id}`).find((id) => transfers[id]);
  const selected = themes.filter(
    (item) =>
      (!query.trim() || foldSearch(`${item.name} ${collections[item.collection]}`).includes(foldSearch(query))) &&
      (filter === 'all' ||
        filter === item.collection ||
        (filter === 'favorites' && favorites.includes(item.id)) ||
        (filter === 'featured' && (item.remote?.featured || item.id === 'night-dunes')) ||
        (filter === 'recent' && item.remote && Date.now() - item.remote.publishedAt <= 30 * 86_400_000) ||
        (filter === 'offline' && (!item.remote || downloaded.some((savedTheme) => savedTheme.id === item.id)))),
  );
  const apply = (id: string) => {
    useImmersive.getState().saveAppearance({ theme: id });
    track('immersive_theme_applied', { collection: themes.find((item) => item.id === id)?.collection ?? 'auto' });
    if (router.canGoBack()) router.back();
    else router.replace('/immersive');
  };

  const download = async (item: Theme) => {
    if (!item.remote || item.remote.premium || downloading) return;
    const listing = item.remote;
    setError(false);
    if (saved) {
      for (const asset of saved.assets) deleteThemeAsset(asset);
      useImmersive.getState().setDownloadedTheme(saved, false);
      return;
    }
    if (downloaded.length >= 15) {
      setError(true);
      return;
    }
    const loop =
      listing.assets.find((asset) => asset.kind === 'loop-720') ??
      listing.assets.find((asset) => asset.kind === 'loop-1080');
    const assets = listing.assets.filter((asset) => asset.kind === 'poster' || asset.id === loop?.id);
    setDownloading(true);
    try {
      for (const asset of assets) await downloadThemeAsset(asset, item.name);
      useImmersive.getState().setDownloadedTheme({ ...listing, assets }, true);
      track('immersive_theme_downloaded', { collection: listing.collection });
    } catch (cause) {
      for (const asset of assets) deleteThemeAsset(asset);
      if (!(cause instanceof TransferCancelled)) setError(true);
    } finally {
      setDownloading(false);
    }
  };
  if (theme)
    return (
      <ImmersivePage
        illustration="moon"
        title={theme.name}
        onBack={() => {
          setPreview(null);
          setError(false);
        }}
      >
        <View style={local.preview}>
          <Backdrop theme={theme} motion="slow" brightness={0.88} />
        </View>
        <Text style={styles.detail}>
          {collections[theme.collection]} · {theme.remote?.premium ? 'Premium' : 'Free'}
        </Text>
        {theme.remote?.assets.map((asset) =>
          asset.attribution ? (
            <Text key={asset.id} style={styles.detail}>
              {asset.attribution}
            </Text>
          ) : null,
        )}
        <Action
          icon={theme.remote?.premium && !premium ? 'lock-closed-outline' : 'checkmark-circle-outline'}
          title={
            theme.remote?.premium && !premium ? (premiumOffered ? 'View NOOR Premium' : 'Coming soon') : 'Use this theme'
          }
          onPress={() => {
            if (!theme.remote?.premium || premium) apply(theme.id);
            else if (premiumOffered) router.push('/subscription');
          }}
        />
        <Action
          icon={favorites.includes(theme.id) ? 'heart' : 'heart-outline'}
          title={favorites.includes(theme.id) ? 'Remove favorite' : 'Add to favorites'}
          onPress={() => useImmersive.getState().favorite(theme.id)}
        />
        {transferId ? (
          <TransferControls id={transferId} transfer={transfers[transferId]!} />
        ) : theme.remote && !theme.remote.premium && !downloading ? (
          <Action
            icon="download-outline"
            title={saved ? 'Delete download' : 'Download for offline use'}
            onPress={() => void download(theme)}
          />
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.detail}>
            Theme could not be saved. Check your connection and offline storage.
          </Text>
        ) : null}
        <Action
          icon="grid-outline"
          title="Browse themes"
          onPress={() => {
            setPreview(null);
            setError(false);
          }}
        />
      </ImmersivePage>
    );

  const header = (
    <View style={{ gap: 10, marginBottom: 13 }}>
      <TextInput
        accessibilityLabel="Search visual themes"
        placeholder="Search themes"
        placeholderTextColor={styles.detail.color}
        style={styles.input}
        value={query}
        onChangeText={search}
      />
      <Action
        icon="sparkles-outline"
        title="Automatic"
        detail="Suggests a theme for the listening mode and time of day"
        trailing={current === 'auto' ? 'checkmark' : 'chevron-forward'}
        onPress={() => apply('auto')}
      />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 7 }}>
        {Object.entries({
          all: 'All',
          featured: 'Featured',
          recent: 'Recently added',
          favorites: 'Favorites',
          offline: 'Offline',
          ...collections,
        }).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="button"
            accessibilityState={{ selected: filter === key }}
            onPress={() => setFilter(key)}
            style={[local.filter, filter === key && { backgroundColor: jade }]}
          >
            <Text style={{ color: filter === key ? cream : jade, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );

  return (
    <ImmersivePage illustration="moon" title="Visual themes" scroll={false}>
      <FlatList
        data={selected}
        numColumns={2}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={5}
        contentContainerStyle={{
          width: '100%',
          maxWidth: 690,
          alignSelf: 'center',
          padding: 18,
          paddingBottom: safe.bottom + 24,
        }}
        columnWrapperStyle={local.grid}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={<Text style={styles.detail}>No themes match these filters.</Text>}
        renderItem={({ item }) => (
          <View style={local.tile}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Preview ${item.name}`}
              onPress={() => setPreview(item.id)}
              style={local.image}
            >
              <Poster theme={item} />
              {current === item.id ? <Text style={local.applied}>Selected</Text> : null}
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 9 }}>
              <Text style={[styles.detail, { flex: 1, color: cream }]}>
                {item.name}
                {item.remote?.premium ? ' · Premium' : ''}
              </Text>
              <Control
                label={`Favorite ${item.name}`}
                icon={favorites.includes(item.id) ? 'heart' : 'heart-outline'}
                selected={favorites.includes(item.id)}
                onPress={() => useImmersive.getState().favorite(item.id)}
              />
            </View>
          </View>
        )}
      />
    </ImmersivePage>
  );
}

const local = StyleSheet.create({
  grid: { justifyContent: 'space-between', marginBottom: 12 },
  tile: { width: '48.5%', backgroundColor: '#0E3035', borderRadius: 21, overflow: 'hidden' },
  image: { height: 186, overflow: 'hidden' },
  preview: {
    aspectRatio: 9 / 11,
    borderRadius: 20,
    overflow: 'hidden',
    width: '100%',
    maxWidth: 380,
    alignSelf: 'center',
  },
  applied: {
    color: cream,
    backgroundColor: '#000000bb',
    borderRadius: 12,
    overflow: 'hidden',
    alignSelf: 'flex-start',
    margin: 8,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  filter: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: '#F0E4C7',
  },
});
