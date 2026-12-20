/**
 * Plain blocks of study text (tafsir, surah introductions, hadith, answers) and the lists of hadith and
 * answered questions shown under an ayah. Provider HTML is never rendered: everything arrives as blocks.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { QURAN_FONT, type AyahQuestion, type Hadith, type TafsirBlock } from '@noor/quran-content';
import { useState, type ReactElement } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
import type { StringKey } from './i18n';
import { useStore, useT } from './store';
import { studyFailure, useHadiths, useQuestions } from './study-data';
import { Card, Loading, StarBadge, T, goldBackground, softShadow, usePalette } from './ui';

/** Commentary mixes languages, so direction and font are chosen paragraph by paragraph. */
export function StudyBlock({ block, compact }: { block: TafsirBlock; compact?: boolean }) {
  const p = usePalette();
  const rtl = (block.text.match(/[؀-ۿ]/g)?.length ?? 0) > block.text.length / 2;
  // The Quran font does not join Urdu or Kurdish letters, so their words break apart in it. Only letters
  // Arabic never uses are listed: Arabic commentary can contain U+06CC and U+06A9.
  const arabic =
    rtl && !/[ٹپچڈڑڕژگڵںھہۆێےە]/.test(block.text);
  // Interface fonts have Latin glyphs only: leave other scripts to the system font.
  const latin = !/[Ͱ-῿⺀-﷿]/.test(block.text);
  if (block.kind === 'heading') {
    return (
      <View style={[styles.heading, { marginTop: compact ? 0 : 6, marginBottom: compact ? 8 : 12 }, rtl && { flexDirection: 'row-reverse' }]}>
        <View style={[styles.headingBar, { backgroundImage: goldBackground }]} />
        <T
          selectable
          variant="title"
          accessibilityRole="header"
          style={[{ flex: 1, fontSize: compact ? 16 : 18 }, rtl ? { textAlign: 'right', writingDirection: 'rtl' } : null, latin ? null : { fontFamily: undefined }]}
        >
          {block.text}
        </T>
      </View>
    );
  }
  if (arabic && !compact) {
    // Quoted Quran and Arabic sayings stand apart from the commentary, as in a printed tafsir.
    return (
      <View style={[styles.quote, { backgroundColor: p.surfaceMuted, borderColor: `${p.accent}55` }]}>
        <T selectable style={{ fontFamily: QURAN_FONT.family, fontSize: 22, lineHeight: 46, writingDirection: 'rtl', textAlign: 'center', color: p.text }}>
          {block.text}
        </T>
      </View>
    );
  }
  return (
    <T
      selectable
      variant="body"
      style={[
        { marginBottom: compact ? 8 : 16 },
        !compact ? { fontSize: 16, lineHeight: 27 } : null,
        arabic
          ? { fontFamily: QURAN_FONT.family, fontSize: 21, lineHeight: 44, writingDirection: 'rtl', textAlign: 'right' }
          : rtl
            ? { fontFamily: undefined, fontSize: 18, lineHeight: 36, writingDirection: 'rtl', textAlign: 'right' }
            : latin
              ? null
              : { fontFamily: undefined },
      ]}
    >
      {block.text}
    </T>
  );
}

/** The ayah being studied, set like a framed verse at the top of every study tab. */
export function AyahCard({ arabic, name, arabicName, surah, ayah }: { arabic?: string; name?: string; arabicName?: string; surah: number; ayah: number }) {
  const p = usePalette();
  return (
    <View style={[styles.ayahCard, { backgroundColor: p.surface, borderColor: `${p.accent}40`, boxShadow: softShadow(p) }]}>
      <View style={[styles.ayahGlow, { backgroundImage: goldBackground }]} />
      <View style={styles.ayahTop}>
        <StarBadge label={ayah} size={38} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>
            {name}
          </T>
          <T variant="caption" secondary style={{ fontVariant: ['tabular-nums'] }}>
            {surah}:{ayah}
          </T>
        </View>
        {arabicName ? (
          <T style={{ fontFamily: QURAN_FONT.family, fontSize: 20, lineHeight: 34, color: p.accent }} numberOfLines={1}>
            {arabicName}
          </T>
        ) : null}
      </View>
      <View style={[styles.ayahRule, { backgroundColor: `${p.accent}33` }]} />
      {/* Rendered exactly as stored in the verified file. */}
      {arabic ? (
        <T variant="arabic" selectable style={{ fontFamily: QURAN_FONT.family, writingDirection: 'rtl', textAlign: 'center', fontSize: 28, lineHeight: 62 }}>
          {arabic}
        </T>
      ) : (
        <Loading />
      )}
    </View>
  );
}

/** Previous and next ayah, with the position in the surah between them. */
export function AyahSteps({ surah, ayah, count, onGo }: { surah: number; ayah: number; count?: number; onGo: (ayah: number) => void }) {
  const t = useT();
  const p = usePalette();
  const step = (to: number, icon: 'chevron-back' | 'chevron-forward', label: string) => {
    const ok = to >= 1 && (count == null || to <= count);
    return (
      <Pressable
        onPress={() => onGo(to)}
        disabled={!ok}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !ok }}
        hitSlop={8}
        style={({ pressed }) => [
          styles.stepButton,
          { backgroundColor: icon === 'chevron-forward' ? p.primary : p.surfaceMuted },
          !ok && { opacity: 0.35 },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Ionicons name={icon} size={20} color={icon === 'chevron-forward' ? p.onPrimary : p.text} />
      </Pressable>
    );
  };
  return (
    <View style={[styles.steps, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}>
      {step(ayah - 1, 'chevron-back', t('previousAyah'))}
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T variant="label" style={{ fontVariant: ['tabular-nums'] }}>
          {surah}:{ayah}
        </T>
        {count ? (
          <T variant="caption" secondary style={{ fontSize: 12, fontVariant: ['tabular-nums'] }}>
            {ayah} / {count}
          </T>
        ) : null}
      </View>
      {step(ayah + 1, 'chevron-forward', t('nextAyah'))}
    </View>
  );
}

/** A quiet line of context with an icon, above a list. */
export function StudyIntro({ text, icon }: { text: string; icon: 'library-outline' | 'chatbubbles-outline' | 'book-outline' }) {
  const p = usePalette();
  return (
    <View style={styles.intro}>
      <Ionicons name={icon} size={15} color={p.accent} />
      <T variant="caption" secondary style={{ flex: 1 }}>
        {text}
      </T>
    </View>
  );
}

/** A failure or an empty result, with a retry where trying again could help. */
export function StudyNotice({ text, onRetry, icon = 'information-circle-outline' }: { text: StringKey; onRetry?: () => void; icon?: 'information-circle-outline' | 'cloud-offline-outline' }) {
  const t = useT();
  const p = usePalette();
  return (
    <Pressable
      onPress={onRetry}
      disabled={!onRetry}
      accessibilityRole={onRetry ? 'button' : undefined}
      style={[styles.notice, { backgroundColor: p.surfaceMuted }]}
    >
      <Ionicons name={icon} size={18} color={p.accent} />
      <T variant="caption" accessibilityRole="alert" style={{ flex: 1 }}>
        {t(text)}
      </T>
      {onRetry ? <Ionicons name="refresh" size={16} color={p.textSecondary} /> : null}
    </Pressable>
  );
}

export function MoreButton({ loading, onPress }: { loading: boolean; onPress: () => void }) {
  const t = useT();
  const p = usePalette();
  return (
    <Pressable
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      style={[styles.more, { borderColor: p.border, backgroundColor: p.surface }]}
    >
      {loading ? <ActivityIndicator color={p.accent} /> : <T variant="caption" style={{ fontFamily: fonts.semibold }}>{t('studyMore')}</T>}
    </Pressable>
  );
}

export function HadithCard({ hadith }: { hadith: Hadith }) {
  const t = useT();
  const p = usePalette();
  const rtl = hadith.direction === 'rtl';
  return (
    <Card style={{ gap: spacing.md, padding: 0, overflow: 'hidden' }}>
      <View style={[styles.cardHead, { backgroundColor: p.surfaceMuted, borderBottomColor: p.border }, rtl && { flexDirection: 'row-reverse' }]}>
        <View style={[styles.badge, { backgroundImage: goldBackground }]}>
          <Ionicons name="library" size={15} color="#1A1307" />
        </View>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" numberOfLines={2} style={rtl ? { textAlign: 'right' } : null}>
            {hadith.collection}
          </T>
          {hadith.chapter ? (
            <T variant="caption" secondary numberOfLines={2} style={rtl ? { textAlign: 'right' } : null}>
              {hadith.chapter}
            </T>
          ) : null}
        </View>
        {hadith.number ? (
          <View style={[styles.numberPill, { borderColor: `${p.accent}66` }]}>
            <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
              #{hadith.number}
            </T>
          </View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: spacing.md }}>
        {hadith.blocks.map((block, i) => (
          <StudyBlock key={i} block={block} compact />
        ))}
      </View>
      {hadith.grades.length ? (
        <View style={[styles.grades, { paddingHorizontal: spacing.md, paddingBottom: spacing.md }]}>
          {hadith.grades.map((g, i) => (
            <View key={i} style={[styles.grade, { backgroundColor: `${p.accent}14`, borderColor: `${p.accent}40` }]}>
              <Ionicons name="ribbon-outline" size={12} color={p.accent} />
              <T variant="caption" style={{ fontFamily: fonts.semibold, fontSize: 12 }}>
                {g.grade}
              </T>
              {g.by ? (
                <T variant="caption" secondary style={{ fontSize: 12 }}>
                  · {t('hadithGradedBy')} {g.by}
                </T>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <View style={{ height: 4 }} />
      )}
    </Card>
  );
}

export function QuestionCard({ question }: { question: AyahQuestion }) {
  const t = useT();
  const p = usePalette();
  const [open, setOpen] = useState(false);
  const first = question.answers[0]!;
  // Long answers start folded to their opening paragraphs.
  const folded = !open && (question.answers.length > 1 || first.blocks.length > 2);
  const shown = folded ? first.blocks.slice(0, 2) : null;
  return (
    <Card style={{ gap: spacing.sm }}>
      <View style={styles.cardTop}>
        <View style={[styles.badge, { backgroundImage: goldBackground }]}>
          <Ionicons name="help" size={16} color="#1A1307" />
        </View>
        <T variant="title" style={{ flex: 1, fontSize: 16, lineHeight: 22 }} selectable>
          {question.question}
        </T>
      </View>
      {question.ranges.length ? (
        <T variant="caption" secondary>
          {t('questionAbout')} {question.ranges.map((r) => r.replace(/^(\d+:\d+)-\1$/, '$1')).join(', ')}
        </T>
      ) : null}
      <View style={[styles.answer, { borderColor: p.accent, backgroundColor: `${p.accent}0A` }]}>
        {(shown ?? question.answers.flatMap((a) => a.blocks)).map((block, i) => (
          <StudyBlock key={i} block={block} compact />
        ))}
        {!folded
          ? question.answers.map((a, i) =>
              a.by && a.by !== 'ADMIN' ? (
                <T key={i} variant="caption" secondary>
                  — {a.by}
                </T>
              ) : null,
            )
          : null}
      </View>
      {folded || open ? (
        <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" hitSlop={8} style={[styles.fold, { backgroundColor: `${p.accent}14` }]}>
          <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
            {t(open ? 'showLess' : 'readFullAnswer')}
          </T>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={14} color={p.accent} />
        </Pressable>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.md },
  more: { alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderRadius: radius.pill, paddingVertical: 12, minHeight: 44 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: spacing.md, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  numberPill: { borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 },
  badge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  grades: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  grade: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  answer: { borderLeftWidth: 2, paddingLeft: 12, paddingVertical: 8, paddingRight: 8, borderRadius: 4 },
  fold: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headingBar: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  quote: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 6, marginBottom: 16 },
  ayahCard: { borderRadius: radius.lg, borderWidth: 1, padding: spacing.md, gap: spacing.sm, overflow: 'hidden' },
  ayahGlow: { position: 'absolute', top: -80, right: -80, width: 180, height: 180, borderRadius: 90, opacity: 0.12 },
  ayahTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  ayahRule: { height: 1 },
  steps: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, borderWidth: 1, borderRadius: radius.pill, padding: 6 },
  stepButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  intro: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

/** Hadith or answered questions under an ayah, a page at a time. */
export function AyahStudyList({
  kind,
  surah,
  ayah,
  header,
  footer,
  bottom,
  flush,
}: {
  kind: 'hadith' | 'questions';
  surah: number;
  ayah: number;
  header: ReactElement;
  footer: ReactElement;
  bottom: number;
  /** Inside a page that already supplies the horizontal padding. */
  flush?: boolean;
}) {
  const t = useT();
  const language = useStore((s) => s.language);
  const hadiths = useHadiths(surah, ayah, language, kind === 'hadith');
  const questions = useQuestions(surah, ayah, language, kind === 'questions');
  const query = kind === 'hadith' ? hadiths : questions;
  const items: (Hadith | AyahQuestion)[] =
    kind === 'hadith'
      ? (hadiths.data?.pages.flatMap((pg) => pg.items) ?? [])
      : (questions.data?.pages.flatMap((pg) => pg.items) ?? []);
  return (
    <FlatList
      data={items}
      keyExtractor={(item, i) => ('urn' in item ? `h${item.urn}` : `q${item.id}`) + `:${i}`}
      renderItem={({ item }) => ('urn' in item ? <HadithCard hadith={item} /> : <QuestionCard question={item} />)}
      contentContainerStyle={
        flush
          ? { paddingBottom: bottom + spacing.lg, gap: spacing.md }
          : { padding: spacing.md, paddingBottom: bottom + spacing.xl, gap: spacing.md }
      }
      ListHeaderComponent={
        <View style={{ gap: spacing.md }}>
          {header}
          <StudyIntro icon={kind === 'hadith' ? 'library-outline' : 'chatbubbles-outline'} text={t(kind === 'hadith' ? 'hadithIntro' : 'questionsIntro')} />
        </View>
      }
      ListEmptyComponent={
        query.isError ? (
          <StudyNotice text={studyFailure(query.error)} onRetry={() => query.refetch()} />
        ) : query.isSuccess ? (
          <StudyNotice text="studyNone" />
        ) : (
          <Loading />
        )
      }
      ListFooterComponent={
        <View style={{ gap: spacing.md }}>
          {query.hasNextPage ? <MoreButton loading={query.isFetchingNextPage} onPress={() => void query.fetchNextPage()} /> : null}
          {items.length ? (
            <T variant="caption" secondary style={{ textAlign: 'center' }}>
              {t(kind === 'hadith' ? 'studyHadith' : 'studyQuestions')} · Quran Foundation
            </T>
          ) : null}
          {footer}
        </View>
      }
    />
  );
}
