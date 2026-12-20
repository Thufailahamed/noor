/** Our Memories editorial dashboard. Prose and photographs come first; stats stay quiet. */
import { memoriesCollections, radius, space } from '@noor-together/design-tokens';
import type { AlbumDto, MemoryDto, ScrapbookSummaryDto, TimelineEntryDto } from '@noor-together/types';
import {
  Button, CapsuleArt, EmptyState, ErrorState, Icon, Loading, MemoryMotif, MemoryPattern, PressableScale, Row, Stack, Surface, Text, useTheme,
} from '@noor-together/ui';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { api, errorText } from '../../lib/api';
import {
  dayLabel, MemoryCard, MemoriesHero, MemoriesSection, MemoryImage, M, PrivacyNote, useMePair, useMemorialColors, useMemoryQuery,
  VisibilityBadge,
} from './shared';

function BookMini({ book }: { book: ScrapbookSummaryDto }) {
  const c = useMemorialColors();
  const palette = memoriesCollections[book.paletteKey as keyof typeof memoriesCollections] ?? memoriesCollections.wedding_elegance;
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Open scrapbook ${book.title}`} onPress={() => router.push({ pathname: '/memories/scrapbook', params: { id: book.id } })} style={{ width: 138 }}
      contentStyle={[styles.book, { backgroundColor: palette.paper, borderColor: c.line }]}>
      <View style={styles.bookCover}>
        {book.coverMediaId ? <MemoryImage mediaId={book.coverMediaId} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={book.title} /> : null}
        <MemoryPattern patternKey={book.cover.patternKey ?? book.cover.styleKey} palette={[palette.paper, palette.accent, palette.ink]} width={138} height={176} opacity={book.coverMediaId ? 0.18 : 0.55} />
        <View style={[styles.bookSpine, { backgroundColor: palette.ink, opacity: 0.22 }]} />
        <View style={styles.bookTitleWrap}>
          <Text variant="editorial" color={palette.ink} style={{ fontSize: 17, lineHeight: 20 }} numberOfLines={3}>{book.cover.title || book.title}</Text>
          {book.cover.coupleNames ? <Text variant="caption" color={palette.accent} numberOfLines={1}>{book.cover.coupleNames}</Text> : null}
        </View>
      </View>
      <Text variant="caption" color={c.inkMuted} numberOfLines={1} style={{ paddingHorizontal: 8, paddingVertical: 6 }}>{book.pageCount} page{book.pageCount === 1 ? '' : 's'}{book.visibility === 'private' ? ' · private' : ''}</Text>
    </PressableScale>
  );
}

function AlbumMini({ album }: { album: AlbumDto }) {
  const c = useMemorialColors();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={`Open album ${album.name}`} onPress={() => router.push({ pathname: '/memories/album', params: { id: album.id } })} style={{ width: 152 }}
      contentStyle={[styles.albumMini, { backgroundColor: c.paper, borderColor: c.line }]}>
      <View style={styles.albumCover}>
        {album.coverMediaId ? <MemoryImage mediaId={album.coverMediaId} variant="thumbnail" style={StyleSheet.absoluteFill as never} label={album.name} /> : (
          <View style={styles.albumEmpty}><Icon name="images-outline" size={26} color={c.rose} /></View>
        )}
      </View>
      <Stack gap={2} style={{ padding: space.xs }}>
        <Text variant="cardTitle" color={c.ink} numberOfLines={1}>{album.name}</Text>
        <Text variant="caption" color={c.inkMuted}>{album.mediaCount} item{album.mediaCount === 1 ? '' : 's'} · {album.visibility === 'private' ? 'Only you' : 'Shared'}</Text>
      </Stack>
    </PressableScale>
  );
}

function TimelinePreview({ entry }: { entry: TimelineEntryDto }) {
  const c = useMemorialColors();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={entry.title} onPress={() => entry.memory ? router.push({ pathname: '/memories/memory', params: { id: entry.memory.id } }) : router.push('/memories/story')}
      contentStyle={styles.timelineRow}>
      <View style={styles.timelineRail}>
        <View style={[styles.timelineDot, { backgroundColor: entry.isFirst ? c.rose : c.gold }]} />
        <View style={[styles.timelineLine, { backgroundColor: c.line }]} />
      </View>
      <Stack gap={3} style={{ flex: 1 }}>
        <Text variant="caption" color={c.gold}>{dayLabel(entry.happenedOn).toUpperCase()}</Text>
        <Text variant="cardTitle" color={c.ink}>{entry.title}</Text>
        {entry.description ? <Text variant="small" color={c.inkMuted} numberOfLines={2}>{entry.description}</Text> : null}
      </Stack>
      {entry.coverMediaId ? <MemoryImage mediaId={entry.coverMediaId} variant="thumbnail" style={styles.timelineThumb} rounded label={entry.title} /> : <MemoryMotif motif={entry.illustrationKey ?? 'lantern'} width={58} height={58} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />}
    </PressableScale>
  );
}

export function MemoriesDashboardScreen() {
  const c = useMemorialColors();
  const dashboard = useMemoryQuery(['dashboard'], api.memories.dashboard);
  const { me, partner } = useMePair();

  if (dashboard.isLoading) return <Loading layout="cards" />;
  if (dashboard.isError || !dashboard.data) return <ErrorState message={errorText(dashboard.error)} onRetry={() => void dashboard.refetch()} />;
  const d = dashboard.data;
  const next = d.upcomingAnniversaries[0];

  return (
    <Stack gap={space.lg}>
      <MemoriesHero eyebrow={partner ? `A private home for ${me?.profile.displayName ?? 'you'} & ${partner.displayName}` : 'A private home for your memories'} title="Our story, kept close." body="Photographs, letters, voices and little details — preserved privately for the two of you.">
        <Row gap={space.xs} wrap style={{ marginTop: space.sm }}>
          <Button size="sm" icon="add-circle-outline" label="Add a memory" onPress={() => router.push('/memories/create')} />
          <Button size="sm" variant="outline" icon="images-outline" label="Albums" onPress={() => router.push('/memories/albums')} />
          <Button size="sm" variant="outline" icon="book-outline" label="Scrapbooks" onPress={() => router.push('/memories/scrapbooks')} />
          <Button size="sm" variant="outline" icon="git-commit-outline" label="Our Story" onPress={() => router.push('/memories/story')} />
        </Row>
      </MemoriesHero>

      {!d.hasContent ? (
        <Stack gap={space.sm}>
          <MemoriesSection title="Begin gently" subtitle="Nothing here is ever filled with sample memories. Choose a first step.">
            {d.onboarding.suggestions.map((s) => (
              <Surface key={s.key} tone="surface" style={[styles.suggestion, { borderColor: c.line }]} onPress={() => router.push(s.route as never)} label={s.title}>
                <Row gap={space.sm}>
                  <View style={[styles.suggestionIcon, { backgroundColor: c.paperAlt }]}><Icon name="sparkles-outline" size={20} color={c.gold} /></View>
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="cardTitle" color={c.ink}>{s.title}</Text>
                    <Text variant="small" color={c.inkMuted}>{s.body}</Text>
                  </Stack>
                  <Icon name="chevron-forward" size={18} color={c.inkMuted} />
                </Row>
              </Surface>
            ))}
          </MemoriesSection>
          <PrivacyNote>Private by default. You decide what to share with your spouse, and each memory shows its visibility clearly.</PrivacyNote>
        </Stack>
      ) : (
        <>
          {next ? (
            <PressableScale accessibilityRole="button" accessibilityLabel={`${next.title}: ${next.daysUntil === 0 ? 'today' : `in ${next.daysUntil} days`}`} onPress={() => router.push('/memories/anniversary')}
              contentStyle={[styles.anniversary, { backgroundColor: c.light ? '#F5E7DA' : '#332622', borderColor: c.line }]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text variant="label" color={c.gold}>{next.daysUntil === 0 ? 'TODAY' : `IN ${next.daysUntil} DAY${next.daysUntil === 1 ? '' : 'S'}`}</Text>
                <Text variant="editorial" color={c.ink}>{next.title}{next.years ? ` · ${next.years} years` : ''}</Text>
                <Text variant="small" color={c.inkMuted}>{dayLabel(next.nextOn)}</Text>
              </View>
              <MemoryMotif motif="anniversary" width={62} height={62} palette={[c.paperAlt, c.rose, c.gold, c.ink]} />
            </PressableScale>
          ) : null}

          {d.featured ? (
            <Stack gap={space.sm}>
              <PressableScale accessibilityRole="button" accessibilityLabel={`Featured memory: ${d.featured.title}`} onPress={() => router.push({ pathname: '/memories/memory', params: { id: d.featured!.id } })}
                contentStyle={[styles.featured, { backgroundColor: c.paper, borderColor: c.line }]}>
                {d.featured.coverMediaId ? <MemoryImage mediaId={d.featured.coverMediaId} variant="gallery" style={styles.featuredImage} label={d.featured.title} /> : (
                  <View style={[styles.featuredImage, styles.featuredFallback, { backgroundColor: c.paperAlt }]}><MemoryMotif motif="rose" width={78} height={78} palette={[c.paperAlt, c.rose, c.gold, c.ink]} /></View>
                )}
                <Stack gap={6} style={{ padding: space.md }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Text variant="label" color={c.gold}>FEATURED MEMORY · {dayLabel(d.featured.happenedOn).toUpperCase()}</Text>
                    <VisibilityBadge visibility={d.featured.visibility} mine={d.featured.mine} />
                  </Row>
                  <Text variant="display" color={c.ink} style={{ fontSize: 32, lineHeight: 37 }}>{d.featured.title}</Text>
                  {d.featured.description ? <Text color={c.inkMuted} style={{ lineHeight: 24 }} numberOfLines={4}>{d.featured.description}</Text> : null}
                </Stack>
              </PressableScale>
            </Stack>
          ) : null}

          {d.onThisDay.groups.length > 0 ? (
            <MemoriesSection title="On This Day" subtitle="A quiet look back at the same date in earlier years." action="Open" onAction={() => router.push('/memories/on-this-day')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                {d.onThisDay.groups.flatMap((g) => g.items).slice(0, 6).map((m) => <MemoryCard key={m.id} memory={m} compact onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />)}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.recent.length > 0 ? (
            <MemoriesSection title="Recent memories" subtitle="The latest pages in your shared story." action="Gallery" onAction={() => router.push('/memories/gallery')}>
              <Row wrap gap={space.sm}>
                {d.recent.slice(0, 6).map((m) => <MemoryCard key={m.id} memory={m} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />)}
              </Row>
            </MemoriesSection>
          ) : null}

          {d.timeline.length > 0 ? (
            <MemoriesSection title="Our Story" subtitle="Milestones and moments in the order they happened." action="Full timeline" onAction={() => router.push('/memories/story')}>
              <Surface tone="surface" style={[styles.panel, { borderColor: c.line }]}>
                {d.timeline.slice(0, 4).map((e) => <TimelinePreview key={e.id} entry={e} />)}
              </Surface>
            </MemoriesSection>
          ) : null}

          {d.firsts.length > 0 ? (
            <MemoriesSection title="Our Firsts" subtitle="The experiences that began something." action="All firsts" onAction={() => router.push('/memories/firsts')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                {d.firsts.slice(0, 6).map((f) => (
                  <PressableScale key={f.id} accessibilityRole="button" accessibilityLabel={f.title} onPress={() => router.push('/memories/firsts')} style={{ width: 146 }}
                    contentStyle={[styles.firstCard, { backgroundColor: c.paper, borderColor: c.line }]}>
                    <MemoryMotif motif={f.illustrationKey ?? 'lantern'} width={62} height={62} palette={[c.paperAlt, c.rose, c.gold, c.ink]} label={f.title} />
                    <Text variant="cardTitle" color={c.ink} numberOfLines={2} center>{f.title}</Text>
                    <Text variant="caption" color={c.inkMuted} center>{dayLabel(f.happenedOn)}</Text>
                  </PressableScale>
                ))}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.albums.length > 0 ? (
            <MemoriesSection title="Shared albums" subtitle="Collections of photographs, videos and voice memories." action="All albums" onAction={() => router.push('/memories/albums')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                {d.albums.map((a) => <AlbumMini key={a.id} album={a} />)}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.scrapbooks.length > 0 ? (
            <MemoriesSection title="Our scrapbooks" subtitle="Books you have designed, page by page." action="Bookshelf" onAction={() => router.push('/memories/scrapbooks')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4, alignItems: 'flex-end' }}>
                {d.scrapbooks.map((b) => <BookMini key={b.id} book={b} />)}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.capsules.length > 0 ? (
            <MemoriesSection title="Time capsules" subtitle="Words and photos waiting for a chosen day." action="All capsules" onAction={() => router.push('/memories/capsules')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                {d.capsules.slice(0, 4).map((cap) => (
                  <PressableScale key={cap.id} accessibilityRole="button" accessibilityLabel={`Time capsule ${cap.title}`} onPress={() => router.push({ pathname: '/memories/capsule', params: { id: cap.id } })} style={{ width: 210 }}
                    contentStyle={[styles.capsuleCard, { backgroundColor: c.paper, borderColor: c.line }]}>
                    <CapsuleArt capsuleStyleKey={cap.capsuleStyleKey} width={210} height={118} />
                    <Stack gap={2} style={{ padding: space.sm }}>
                      <Text variant="caption" color={c.gold}>{cap.status === 'opened' ? 'OPENED' : cap.openOn > new Date().toISOString().slice(0, 10) ? `OPENS ${dayLabel(cap.openOn).toUpperCase()}` : 'READY TO OPEN'}</Text>
                      <Text variant="cardTitle" color={c.ink} numberOfLines={1}>{cap.title}</Text>
                      <Text variant="caption" color={c.inkMuted}>{cap.itemCount} keepsake{cap.itemCount === 1 ? '' : 's'}</Text>
                    </Stack>
                  </PressableScale>
                ))}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.voiceMemories.length > 0 ? (
            <MemoriesSection title="Voice memories" subtitle="The sound of each other, kept close." action="All voices" onAction={() => router.push('/memories/voice')}>
              <Stack gap={space.xs}>
                {d.voiceMemories.slice(0, 3).map((m) => (
                  <Surface key={m.id} tone="surface" style={[styles.voiceRow, { borderColor: c.line }]} onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} label={m.title}>
                    <Row gap={space.sm}>
                      <View style={[styles.voiceIcon, { backgroundColor: c.paperAlt }]}><Icon name="mic-outline" size={20} color={c.rose} /></View>
                      <Stack gap={2} style={{ flex: 1 }}>
                        <Text variant="cardTitle" color={c.ink} numberOfLines={1}>{m.title}</Text>
                        <Text variant="caption" color={c.inkMuted}>{dayLabel(m.happenedOn)} · {m.visibility === 'private' ? 'Only you' : 'Shared with spouse'}</Text>
                      </Stack>
                      <Icon name="play-circle" size={30} color={c.gold} />
                    </Row>
                  </Surface>
                ))}
              </Stack>
            </MemoriesSection>
          ) : null}

          {d.annualHighlights ? (
            <MemoriesSection title={`${d.annualHighlights.year} highlights`} subtitle="Selected moments from this year." action="Annual recap" onAction={() => router.push('/memories/recap')}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingBottom: 4 }}>
                {d.annualHighlights.items.map((m) => <MemoryCard key={m.id} memory={m} compact onPress={() => router.push({ pathname: '/memories/memory', params: { id: m.id } })} />)}
              </ScrollView>
            </MemoriesSection>
          ) : null}

          {d.map.places.length > 0 ? (
            <MemoriesSection title="Places in our story" subtitle="Voluntary, approximate place labels you chose to keep." action="Memory map" onAction={() => router.push('/memories/map')}>
              <Row wrap gap={space.xs}>
                {d.map.places.slice(0, 8).map((p) => <View key={`${p.city}-${p.country}`} style={[styles.placeChip, { backgroundColor: c.paper, borderColor: c.line }]}><Icon name="location-outline" size={14} color={c.gold} /><Text variant="small" color={c.ink}>{[p.city, p.country].filter(Boolean).join(', ') || 'A place'}</Text><Text variant="caption" color={c.inkMuted}>{p.count}</Text></View>)}
              </Row>
            </MemoriesSection>
          ) : null}

          {d.storage.warning ? <PrivacyNote icon="warning-outline">{d.storage.warning}</PrivacyNote> : null}
          <Row wrap gap={space.sm} style={{ marginTop: space.xs }}>
            <Button size="sm" variant="outline" icon="calendar-outline" label="Calendar" onPress={() => router.push('/memories/calendar')} />
            <Button size="sm" variant="outline" icon="images-outline" label="Gallery" onPress={() => router.push('/memories/gallery')} />
            <Button size="sm" variant="outline" icon="search-outline" label="Search" onPress={() => router.push('/memories/search')} />
            <Button size="sm" icon="color-palette-outline" label="Creative Studio" onPress={() => router.push('/memories/creative')} />
            <Button size="sm" variant="outline" icon="home-outline" label="Memory Room" onPress={() => router.push('/memories/memory-room')} />
            <Button size="sm" variant="outline" icon="gift-outline" label="Digital Gifts" onPress={() => router.push('/memories/digital-gifts')} />
            <Button size="sm" variant="outline" icon="earth-outline" label="Memory Globe" onPress={() => router.push('/memories/memory-globe')} />
            <Button size="sm" variant="outline" icon="film-outline" label="Memory films" onPress={() => router.push('/memories/films')} />
            <Button size="sm" variant="outline" icon="home-outline" label="Memory wall" onPress={() => router.push('/memories/frames')} />
            <Button size="sm" variant="outline" icon="flower-outline" label="Memory garden" onPress={() => router.push('/memories/garden')} />
            <Button size="sm" variant="outline" icon="gift-outline" label="Keepsakes" onPress={() => router.push('/memories/keepsakes')} />
            <Button size="sm" variant="outline" icon="cloud-outline" label="Storage" onPress={() => router.push('/memories/storage')} />
            <Button size="sm" variant="outline" icon="shield-checkmark-outline" label="Privacy" onPress={() => router.push('/memories/privacy')} />
          </Row>
          <Text variant="caption" color={c.inkMuted} center>Every memory here was created by you and your spouse. Nothing is invented or auto-filled.</Text>
        </>
      )}
    </Stack>
  );
}

const styles = StyleSheet.create({
  suggestion: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2 },
  suggestionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  anniversary: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.xl, padding: space.md, borderWidth: StyleSheet.hairlineWidth * 2 },
  featured: { borderRadius: radius.xl, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  featuredImage: { width: '100%', height: 250 },
  featuredFallback: { alignItems: 'center', justifyContent: 'center' },
  panel: { borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm, gap: 2 },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs },
  timelineRail: { width: 18, alignItems: 'center', alignSelf: 'stretch' },
  timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 8 },
  timelineLine: { width: 1.5, flex: 1, marginTop: 4 },
  timelineThumb: { width: 58, height: 58, borderRadius: radius.md },
  albumMini: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  albumCover: { height: 116, width: '100%' },
  albumEmpty: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  book: { borderRadius: radius.sm, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  bookCover: { height: 176, width: 138, padding: space.sm, justifyContent: 'flex-end' },
  bookSpine: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 6 },
  bookTitleWrap: { gap: 2, paddingLeft: 4 },
  firstCard: { borderRadius: radius.lg, padding: space.sm, alignItems: 'center', gap: 6, borderWidth: StyleSheet.hairlineWidth * 2, minHeight: 162 },
  capsuleCard: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth * 2 },
  voiceRow: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2 },
  voiceIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  placeChip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: radius.pill, borderWidth: StyleSheet.hairlineWidth * 2, paddingHorizontal: 10, paddingVertical: 6 },
});
