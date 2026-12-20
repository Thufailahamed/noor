import { gameCategories, games, type GameCategory } from '@noor-together/content';
import { elevation, radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import {
  Appear, Button, Chip, EmptyState, GameCard, Grid, Icon, ListGroup, ListRow, PressableScale, Row, Screen,
  SearchField, Section, SparkleField, Stack, Text, gameCompanions, useTheme,
} from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { api } from '../../src/lib/api';

/** Today's featured game rotates by date, so both spouses see the same one. */
const featuredIndex = () => Math.floor(Date.now() / 86_400_000);

export default function Play() {
  const { colors, tap } = useTheme();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<GameCategory | 'all'>('all');
  const sessions = useQuery({ queryKey: ['gameSessions'], queryFn: api.games.sessions, refetchInterval: 30_000 });
  const catalog = useQuery({ queryKey: ['gameCatalog'], queryFn: api.games.catalog, staleTime: 300_000 });
  const live = new Set(catalog.data?.items.filter((g) => g.available).map((g) => g.key));
  const available = games.filter((g) => live.has(g.key));
  const featured = available.length ? available[featuredIndex() % available.length]! : games[featuredIndex() % games.length]!;
  const open = sessions.data?.open ?? [];
  const shown = useMemo(
    () =>
      games.filter(
        (g) =>
          (category === 'all' || g.category === category) &&
          t(`games.${g.key}`).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()),
      ),
    [category, query],
  );
  const meta = (g: (typeof games)[number]) => t('play.meta', { mode: t(`play.${g.mode}`), minutes: g.minutes });
  const openGame = (key: string) => router.push(`/play/game?id=${key}`);
  const browsing = !query.trim() && category === 'all';

  return (
    <Screen title={t('play.title')} subtitle={t('play.subtitle')} contentStyle={{ gap: space.md, paddingTop: space.sm }}>
      {browsing ? (
        <Appear>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`${t('play.heroEyebrow')}: ${t('play.heroTitle')}. ${t('play.heroBody')} ${t('play.planNight')}`}
            onPress={() => {
              tap();
              router.push('/play/game-night');
            }}
            scaleTo={0.98}
            style={[elevation.low, { backgroundColor: colors.surface, shadowColor: colors.shadow, borderRadius: radius.xl }]}
            contentStyle={styles.hero}
          >
            <View style={[styles.heroArt, { backgroundColor: colors.feature.play }]}>
              <Image source={gameCompanions} accessible={false} style={styles.heroImage} resizeMode="contain" />
              <SparkleField count={5} />
            </View>
            <Stack gap={space.sm} style={styles.heroBody}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Text variant="label" color={colors.primaryText}>
                  {t('play.heroEyebrow')}
                </Text>
                <View style={[styles.heroIcon, { backgroundColor: colors.primarySoft }]}>
                  <Icon name="game-controller-outline" size={18} color={colors.primaryText} />
                </View>
              </Row>
              <Stack gap={space.xxs}>
                <Text variant="display" style={styles.heroTitle} accessibilityRole="header">
                  {t('play.heroTitle')}
                </Text>
                <Text variant="small" muted>
                  {t('play.heroBody')}
                </Text>
              </Stack>
              <Button
                size="sm"
                label={t('play.planNight')}
                icon="moon-outline"
                trailingIcon="arrow-forward"
                onPress={() => router.push('/play/game-night')}
              />
            </Stack>
          </PressableScale>
        </Appear>
      ) : null}

      {open.length ? (
        <Appear index={1}>
          <Section title={t('gamesUi.openGames')}>
            <ListGroup>
              {open.map((o) => (
                <ListRow
                  key={o.id}
                  icon="game-controller-outline"
                  title={t(`games.${o.gameKey}`)}
                  subtitle={t(o.status === 'active' ? 'gamesUi.play' : 'gamesUi.lobbyTitle')}
                  onPress={() => router.push(`/play/session?sid=${o.id}`)}
                />
              ))}
            </ListGroup>
          </Section>
        </Appear>
      ) : null}

      {browsing ? (
        <Appear index={1}>
          <Section title={t('play.featured')}>
            <Stack gap={space.xs}>
              <GameCard
                wide
                id={featured.key}
                title={t(`games.${featured.key}`)}
                icon={featured.icon}
                art={featured.art}
                meta={meta(featured)}
                status={live.has(featured.key) ? undefined : t('common.inDevelopment')}
                onPress={() => openGame(featured.key)}
              />
              {live.has(featured.key) ? null : (
                <Text variant="small" muted>
                  {t('play.devBody')}
                </Text>
              )}
            </Stack>
          </Section>
        </Appear>
      ) : null}

      <Appear index={2}>
        <Section title={t('play.allGames')}>
          <Stack gap={space.sm}>
            <SearchField value={query} onChangeText={setQuery} placeholder={t('play.search')} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label={t('play.all')} selected={category === 'all'} onPress={() => setCategory('all')} count={games.length} />
              {gameCategories.map((c) => (
                <Chip
                  key={c}
                  label={t(`play.categories.${c}`)}
                  selected={category === c}
                  onPress={() => setCategory(c)}
                  count={games.filter((g) => g.category === c).length}
                />
              ))}
            </ScrollView>
            {shown.length ? (
              <Grid>
                {shown.map((g) => (
                  <GameCard
                    key={g.key}
                    status={live.has(g.key) ? undefined : t('common.inDevelopment')}
                    id={g.key}
                    title={t(`games.${g.key}`)}
                    icon={g.icon}
                    art={g.art}
                    meta={meta(g)}
                    onPress={() => openGame(g.key)}
                  />
                ))}
              </Grid>
            ) : (
              <EmptyState
                compact
                icon="search-outline"
                title={t('play.noMatches')}
                body={t('play.noMatchesBody')}
                actionLabel={t('common.clear')}
                onAction={() => {
                  setQuery('');
                  setCategory('all');
                }}
              />
            )}
          </Stack>
        </Section>
      </Appear>

      <Appear index={3}>
        <ListGroup title={t('play.yours')}>
          <ListRow
            icon="time-outline"
            title={t('screens.play.history.title')}
            subtitle={t('screens.play.history.intro')}
            onPress={() => router.push('/play/history')}
          />
          <ListRow
            icon="ribbon-outline"
            tone="rewardSoft"
            title={t('screens.play.achievements.title')}
            subtitle={t('screens.play.achievements.intro')}
            onPress={() => router.push('/play/achievements')}
          />
        </ListGroup>
      </Appear>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: radius.xl, overflow: 'hidden' },
  /* The companions artwork is transparent 3:2 art, so it is contained (never cropped)
     on the soft Play tint, at a band ratio that keeps both characters whole. */
  heroArt: { aspectRatio: 1.85, alignItems: 'center', justifyContent: 'center' },
  heroImage: { width: '100%', height: '100%' },
  heroBody: { padding: space[5], paddingTop: space.md },
  heroTitle: { fontSize: 28, lineHeight: 34 },
  heroIcon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  chips: { gap: space.xs, paddingVertical: space.xxs },
});
