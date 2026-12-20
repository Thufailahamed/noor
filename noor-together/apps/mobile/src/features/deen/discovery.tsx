/** Islamic Discovery: original illustrated editorial cards, timelines, vocabulary and private knowledge checks. */
import { useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Button, Chip, ErrorState, Loading, Row, Stack, Text, useTheme, useToast } from '@noor-together/ui';
import { radius, space } from '@noor-together/design-tokens';
import { api, errorText } from '../../lib/api';
import { useAction } from '../../lib/hooks';
import { DeenCard, DeenHero, DeenNotice, DeenPill, useDeenColors } from './shared';
import { DiscoveryArt } from './v2-art';

const KIND_LABELS: Record<string, string> = { card: 'Short read', timeline: 'Timeline', vocabulary: 'Arabic word', knowledge_check: 'Knowledge check' };

export function DiscoveryScreen() {
  const c = useDeenColors();
  const [category, setCategory] = useState<string | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const list = useQuery({ queryKey: ['deen', 'discovery', category, savedOnly], queryFn: () => api.deen.discovery.list({ category: category ?? undefined, saved: savedOnly }) });
  if (list.isLoading) return <Loading layout="cards" />;
  if (list.isError || !list.data) return <ErrorState message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  const d = list.data;
  return (
    <Stack gap={space.lg}>
      <DeenHero variant="learn" eyebrow="ISLAMIC DISCOVERY" title="Learn in small, beautiful pieces" body="Illustrated editorial cards, timelines, Arabic vocabulary and gentle knowledge checks." />
      <Row wrap gap={space.xs}>
        <Chip label={`All (${d.items.length})`} selected={!category} onPress={() => setCategory(null)} />
        {d.categories.map((cat) => <Chip key={cat.key} label={cat.title} selected={category === cat.key} onPress={() => setCategory(category === cat.key ? null : cat.key)} />)}
      </Row>
      <Row gap={space.xs} wrap>
        <Chip label="Saved only" selected={savedOnly} onPress={() => setSavedOnly((v) => !v)} />
      </Row>
      <DeenNotice>{d.notice}</DeenNotice>
      {d.items.length === 0 ? <Text variant="small" muted>No cards in this filter yet. Try another category.</Text> : d.items.map((card) => (
        <Pressable key={card.id} accessibilityRole="button" accessibilityLabel={`Open ${card.title}`} onPress={() => router.push({ pathname: '/deen/discovery-card', params: { id: card.id } })}
          style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}>
          <DeenCard>
            <Stack gap={space.sm}>
              <DiscoveryArt artKey={card.artKey} height={112} />
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Stack gap={2} style={{ flex: 1 }}>
                  <Text variant="label" color={c.emerald}>{d.categories.find((x) => x.key === card.category)?.title.toUpperCase() ?? card.category.toUpperCase()} · {KIND_LABELS[card.kind]?.toUpperCase()}</Text>
                  <Text variant="cardTitle" color={c.text}>{card.title}</Text>
                </Stack>
                {card.kind === 'vocabulary' ? <DeenPill label={String(card.payload.transliteration ?? 'Word')} tone="gold" /> : null}
              </Row>
              <Text variant="small" muted>{card.summary}</Text>
              <Row gap={space.xs} wrap>
                {card.saved ? <DeenPill label="Saved" tone="gold" /> : null}
                {card.completed ? <DeenPill label="Read" tone="emerald" /> : null}
              </Row>
            </Stack>
          </DeenCard>
        </Pressable>
      ))}
      <DeenNotice tone="gold">Discovery cards are original NOOR editorial education. Sensitive religious material is only published after appropriate review. NOOR does not depict Allah or Prophets and does not fabricate historical scenes or source references.</DeenNotice>
    </Stack>
  );
}

export function DiscoveryCardScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const id = params.id ?? '';
  const c = useDeenColors();
  const theme = useTheme();
  const toast = useToast();
  const detail = useQuery({ queryKey: ['deen', 'discovery', id], queryFn: () => api.deen.discovery.get(id), enabled: Boolean(id) });
  const progress = useAction(async (b: { saved?: boolean; completed?: boolean }) => api.deen.discovery.progress(id, b), { invalidate: [['deen', 'discovery'], ['deen', 'discovery', id]] });
  const [answers, setAnswers] = useState<Record<number, number>>({});
  if (detail.isLoading) return <Loading layout="cards" />;
  if (detail.isError || !detail.data) return <ErrorState message={errorText(detail.error)} onRetry={() => void detail.refetch()} />;
  const card = detail.data;
  const payload = card.payload as Record<string, unknown>;
  const events = Array.isArray(payload.events) ? payload.events as { date: string; title: string; text: string }[] : [];
  const questions = Array.isArray(payload.questions) ? payload.questions as { q: string; options: string[]; answer: number; explanation: string }[] : [];
  const facts = Array.isArray(payload.facts) ? payload.facts as string[] : [];
  const steps = Array.isArray(payload.steps) ? payload.steps as string[] : [];
  return (
    <Stack gap={space.lg}>
      <DiscoveryArt artKey={card.artKey} height={168} />
      <Stack gap={space.xs}>
        <Text variant="label" color={c.emerald}>{card.category.replace('_', ' ').toUpperCase()} · {KIND_LABELS[card.kind]?.toUpperCase()}</Text>
        <Text variant="display" style={{ fontSize: 30, lineHeight: 36 }}>{card.title}</Text>
        <Text muted>{card.summary}</Text>
      </Stack>
      <DeenCard>
        <Stack gap={space.sm}>
          <Text color={c.text} style={{ lineHeight: 25 }}>{card.body}</Text>
          {card.kind === 'vocabulary' ? (
            <View style={[styles.vocab, { backgroundColor: c.soft, borderColor: c.border }]}>
              <Text style={{ fontFamily: 'NotoSansArabic_400Regular', fontSize: 34, lineHeight: 52, textAlign: 'center' }} accessibilityLanguage="ar">{String(payload.arabic ?? '')}</Text>
              <Text variant="cardTitle" center>{String(payload.transliteration ?? '')} — {String(payload.meaning ?? '')}</Text>
              <Text variant="caption" muted center>Root letters: {String(payload.root ?? '—')}</Text>
            </View>
          ) : null}
          {facts.length ? <Row wrap gap={space.xs}>{facts.map((f) => <DeenPill key={f} label={f} tone="soft" />)}</Row> : null}
          {steps.length ? <Stack gap={6}>{steps.map((s, i) => <Text key={s} variant="small" color={c.text}>{i + 1}. {s}</Text>)}</Stack> : null}
          {events.length ? (
            <Stack gap={space.sm}>
              {events.map((e) => (
                <Row key={e.title} gap={space.sm} align="flex-start">
                  <View style={[styles.timelineDot, { backgroundColor: c.gold }]} />
                  <Stack gap={2} style={{ flex: 1 }}>
                    <Text variant="caption" color={c.gold}>{e.date}</Text>
                    <Text weight="semibold">{e.title}</Text>
                    <Text variant="small" muted>{e.text}</Text>
                  </Stack>
                </Row>
              ))}
            </Stack>
          ) : null}
          {questions.length ? (
            <Stack gap={space.md}>
              <Text variant="label" color={c.gold}>KNOWLEDGE CHECK · PRIVATE & UNSCORED</Text>
              {questions.map((q, qi) => (
                <Stack key={q.q} gap={space.xs}>
                  <Text weight="semibold">{qi + 1}. {q.q}</Text>
                  <Row wrap gap={space.xs}>
                    {q.options.map((opt, oi) => (
                      <Chip key={opt} label={opt} selected={answers[qi] === oi} onPress={() => setAnswers((a) => ({ ...a, [qi]: oi }))} />
                    ))}
                  </Row>
                  {answers[qi] !== undefined ? (
                    <DeenNotice tone={answers[qi] === q.answer ? 'soft' : 'gold'} icon={answers[qi] === q.answer ? 'checkmark-circle-outline' : 'information-circle-outline'}>
                      {answers[qi] === q.answer ? 'Correct. ' : 'Not quite. '}{q.explanation}
                    </DeenNotice>
                  ) : null}
                </Stack>
              ))}
              <Text variant="caption" muted>Answers stay on this screen. No score is saved or shared.</Text>
            </Stack>
          ) : null}
          <DeenNotice tone="gold">{card.sourceNote}</DeenNotice>
        </Stack>
      </DeenCard>
      <Row wrap gap={space.xs}>
        <Button size="sm" variant="secondary" icon={card.saved ? 'bookmark' : 'bookmark-outline'} label={card.saved ? 'Saved' : 'Save for later'} loading={progress.isPending} onPress={() => progress.mutate({ saved: !card.saved })} />
        <Button size="sm" variant="secondary" icon={card.completed ? 'checkmark-done' : 'checkmark-circle-outline'} label={card.completed ? 'Read' : 'Mark as read'} loading={progress.isPending} onPress={() => progress.mutate({ completed: !card.completed, saved: card.saved || undefined })} />
        <Button size="sm" variant="tertiary" icon="share-outline" label="Share reflection" onPress={() => { void Share.share({ message: `${card.title}\n\n${card.summary}\n\n${card.body}\n\n${card.sourceNote}` }).catch(() => undefined); toast({ message: 'Shared as plain text.', tone: 'info' }); }} />
        <Button size="sm" variant="tertiary" icon="arrow-back-outline" label="All discovery" onPress={() => router.replace('/deen/discovery')} />
      </Row>
      <DeenNotice icon="book-outline">Prefer learning with your spouse? Use Together Time sessions to read and discuss a card together. Background: {theme.colors.surface === theme.colors.background ? 'surface' : 'themed'}.</DeenNotice>
    </Stack>
  );
}

const styles = StyleSheet.create({
  vocab: { borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: 4 },
  timelineDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
});
