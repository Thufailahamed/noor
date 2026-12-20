/** Quran reflection cards: verified Quranic text and translation kept distinct from editorial context. */
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, ErrorState, Loading, Row, Stack, Text, useToast } from '@noor-together/ui';
import { space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction, useMe } from '../../lib/hooks';
import { DeenArabic, DeenNotice, DeenPill, DeenSection } from './shared';
import { ReflectionCardBackdrop } from './v2-art';

const STYLE_LABELS: Record<string, string> = {
  'emerald-arch': 'Emerald arch', 'midnight-gold': 'Midnight & gold', 'sage-botanical': 'Sage botanical', 'desert-dawn': 'Desert dawn',
  'blossom-silk': 'Blossom silk', 'lantern-night': 'Lantern night', 'ocean-mist': 'Ocean mist', 'rose-garden': 'Rose garden',
};

export function ReflectionCardsScreen() {
  const toast = useToast();
  const me = useMe();
  const cards = useQuery({ queryKey: ['deen', 'reflection-cards'], queryFn: api.deen.reflectionCards.list });
  const toggleSave = useAction(async ({ id, saved }: { id: string; saved: boolean }) => (saved ? api.deen.reflectionCards.unsave(id) : api.deen.reflectionCards.save(id)), {
    invalidate: [['deen', 'reflection-cards'], ['deen', 'quran', 'bookmarks']],
    onDone: () => toast({ message: 'Card saved. Its first ayah is bookmarked privately.', tone: 'success' }),
  });
  const share = useAction(async (id: string) => api.deen.reflectionCards.share(id), {
    invalidate: [['deen', 'reflection-cards']],
    onDone: () => toast({ message: 'Card shared with your spouse.', tone: 'success' }),
  });
  if (cards.isLoading) return <Loading layout="cards" />;
  if (cards.isError || !cards.data) return <ErrorState message={errorText(cards.error)} onRetry={() => void cards.refetch()} />;
  const paired = me.data?.couple?.status === 'paired';
  const darkStyles = new Set(['emerald-arch', 'midnight-gold', 'desert-dawn', 'lantern-night', 'ocean-mist']);
  return (
    <Stack gap={space.lg}>
      <DeenSection title="Quran reflection cards" subtitle="Verified Arabic and translation with clearly separated editorial prompts." />
      <DeenNotice>Every card shows verbatim Tanzil Arabic and a licensed QuranEnc translation. The context note is original NOOR editorial writing, not tafsir. Decorative backgrounds never distort or replace the Arabic text.</DeenNotice>
      {cards.data.items.map((card) => {
        const dark = darkStyles.has(card.styleKey);
        const textColor = dark ? '#F8F3E6' : '#24352E';
        const mutedColor = dark ? '#D9D4C5' : '#5E6F66';
        return (
          <ReflectionCardBackdrop key={card.id} styleKey={card.styleKey}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <Stack gap={2} style={{ flex: 1 }}>
                <Text variant="label" color={dark ? '#E7C27D' : '#345E50'}>{STYLE_LABELS[card.styleKey]?.toUpperCase() ?? 'REFLECTION CARD'}</Text>
                <Text variant="headline" color={textColor}>{card.title}</Text>
              </Stack>
              {card.sharedBySpouse ? <DeenPill label="Shared by spouse" tone="gold" /> : null}
            </Row>
            {card.quranAyahs.map((a) => (
              <Stack key={`${a.surah}:${a.ayah}`} gap={4}>
                <Text variant="caption" color={mutedColor}>{card.surahName} · {a.surah}:{a.ayah}</Text>
                <DeenArabic size={25} color={textColor}>{a.textUthmani}</DeenArabic>
                {a.translations[0] ? (
                  <Stack gap={2}>
                    <Text style={{ color: textColor, lineHeight: 23 }}>{a.translations[0].text}</Text>
                    <Text variant="caption" color={mutedColor}>{a.translations[0].title} · v{a.translations[0].version} · QuranEnc.com</Text>
                  </Stack>
                ) : null}
              </Stack>
            ))}
            <View style={[styles.divider, { backgroundColor: dark ? 'rgba(248,237,218,0.25)' : 'rgba(37,70,60,0.18)' }]} />
            <Stack gap={4}>
              <Text variant="label" color={dark ? '#E7C27D' : '#345E50'}>EDITORIAL CONTEXT · NOT TAFSIR</Text>
              <Text variant="small" color={textColor} style={{ lineHeight: 21 }}>{card.contextNote}</Text>
              {card.prompt ? <Text color={textColor} style={{ lineHeight: 23 }}>Reflection prompt: {card.prompt}</Text> : null}
            </Stack>
            <Row wrap gap={space.xs} style={{ marginTop: 4 }}>
              <Button size="sm" variant="secondary" icon={card.saved ? 'bookmark' : 'bookmark-outline'} label={card.saved ? 'Saved' : 'Save card'} loading={toggleSave.isPending} onPress={() => toggleSave.mutate({ id: card.id, saved: card.saved })} />
              <Button size="sm" variant="secondary" icon="book-outline" label="Open in reader" onPress={() => router.push({ pathname: '/deen/surah', params: { number: String(card.surah), ayah: String(card.ayahFrom) } })} />
              <Button size="sm" variant="secondary" icon="share-outline" label="Share with spouse" disabled={!paired} loading={share.isPending} onPress={() => share.mutate(card.id)} />
              <Button size="sm" variant="tertiary" icon="create-outline" label="Reflect privately" onPress={() => router.push({ pathname: '/deen/reflect', params: { surah: String(card.surah), ayah: String(card.ayahFrom) } })} />
            </Row>
          </ReflectionCardBackdrop>
        );
      })}
      <DeenNotice tone="gold">Cards are calm reading prompts. NOOR never generates personalised divine messages or claims a particular emotional state is a sign from Allah.</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({ divider: { height: StyleSheet.hairlineWidth, width: '100%', marginVertical: 2 } });
