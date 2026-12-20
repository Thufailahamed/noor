import { withJourneyTheme, JourneyPage } from '../../src/journey-ui';
import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { consistency, dayCompletion, isDue } from '../../src/habits/engine';
import { CATEGORIES, HABIT_LIBRARY, type HabitCategory, type LibraryHabit } from '../../src/habits/library';
import { CategoryIcon, HabitCheckRow, HabitManageRow, HabitsHeroRing } from '../../src/habits/ui';
import { fill } from '../../src/i18n-life';
import { Chips, Note, Pill, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { useStore, useT } from '../../src/store';
import { Button, Card, Eyebrow, Mosque, Pattern, SectionTitle, T, heroBackground, usePalette } from '../../src/ui';

export default withJourneyTheme(Habits);

function Habits() {
  const t = useT();
  const p = usePalette();
  const { align } = useDirection();
  const language = useStore((s) => s.language);
  const habits = useStore((s) => s.habits);
  const habitLog = useStore((s) => s.habitLog);
  const addLibraryHabit = useStore((s) => s.addLibraryHabit);
  const addCustomHabit = useStore((s) => s.addCustomHabit);
  const today = useToday();
  const [category, setCategory] = useState<HabitCategory>('salah');
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');

  const active = habits.filter((h) => !h.archived);
  const due = active.filter((h) => isDue(h, today));
  const progress = dayCompletion(habits, habitLog, today);
  const week = consistency(habits, habitLog, today, 7);
  const q = query.trim().toLowerCase();
  const shown = HABIT_LIBRARY.filter((h) =>
    q ? h.en.toLowerCase().includes(q) || h.ar.includes(query.trim()) : h.category === category,
  );
  const added = new Set(active.map((h) => h.libraryId).filter((id): id is string => Boolean(id)));
  const shownCategory = CATEGORIES.find((c) => c.id === category);
  const input = {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: p.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    color: p.text,
    backgroundColor: p.surfaceMuted,
    fontFamily: fonts.semibold,
    fontSize: 15,
    textAlign: align,
  } as const;

  return (
    <JourneyPage illustration="calendar" eyebrow={t('habitsSubtitle')} title={t('habits')} fallback="/journey">
      {/* Today hero */}
      <View style={[styles.hero, { backgroundColor: p.heroFrom, backgroundImage: heroBackground(p) }]}>
        <Pattern color="rgba(229, 208, 172, 0.07)" rows={7} />
        <Mosque
          color="rgba(229, 208, 172, 0.07)"
          scale={0.75}
          style={{ position: 'absolute', bottom: -16, right: -28 }}
        />
        <View style={styles.heroTop}>
          <Eyebrow color={p.accentSoft}>{t('habitsToday')}</Eyebrow>
          {week.due > 0 ? (
            <Pill tone="hero" icon="calendar-outline" label={`${t('habitsWeek')} · ${week.done}/${week.due}`} />
          ) : null}
        </View>
        {progress.due > 0 ? (
          <View style={styles.heroMain}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.heroCountRow}>
                <T color={p.onHero} style={styles.heroCount}>
                  {progress.done}
                </T>
                <T variant="headline" color={p.onHeroSecondary} style={{ fontFamily: fonts.bold }}>
                  / {progress.due}
                </T>
              </View>
              <T variant="label" color={p.onHero}>
                {fill(t('habitsDueProgress'), { done: progress.done, due: progress.due })}
              </T>
              <T variant="caption" color={progress.done === progress.due ? p.accentSoft : p.onHeroSecondary}>
                {progress.done === progress.due ? t('habitsAllDone') : t('habitsSubtitle')}
              </T>
            </View>
            <HabitsHeroRing
              progress={progress.due ? progress.done / progress.due : 0}
              label={t('habitsToday')}
              size={108}
            />
          </View>
        ) : (
          <View style={styles.heroMain}>
            <Icon3D icon={habits.length ? 'moon' : 'leaf'} size={60} color={p.accentSoft} />
            <View style={{ flex: 1, gap: 3 }}>
              <T variant="headline" color={p.onHero}>
                {habits.length ? t('habitsNoneDue') : t('habitsNoHabits')}
              </T>
            </View>
          </View>
        )}
      </View>

      {due.length ? (
        <View style={{ gap: 10 }}>
          {due.map((h) => (
            <HabitCheckRow key={h.id} habit={h} day={today} />
          ))}
        </View>
      ) : null}

      {/* My habits */}
      {habits.length ? (
        <View style={{ gap: 10 }}>
          <SectionTitle title={t('habitsMyHabits')} />
          {habits.map((h) => (
            <HabitManageRow key={h.id} habit={h} day={today} />
          ))}
        </View>
      ) : null}

      {/* Write your own */}
      <Card style={{ gap: spacing.sm, padding: spacing.md + 2 }}>
        <View style={styles.cardHeading}>
          <View style={[styles.headingIcon, { backgroundColor: `${p.accent}1F` }]}>
            <Ionicons name="create-outline" size={15} color={p.accent} />
          </View>
          <Eyebrow>{t('habitsAddCustom')}</Eyebrow>
        </View>
        <TextInput
          value={custom}
          onChangeText={setCustom}
          placeholder={t('habitsCustomPlaceholder')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('habitsAddCustom')}
          maxLength={80}
          style={input}
        />
        <Button
          tone="gold"
          label={t('habitsAdd')}
          icon="add"
          onPress={() => {
            if (!custom.trim()) return;
            addCustomHabit(custom);
            setCustom('');
          }}
        />
      </Card>

      {/* Library */}
      <SectionTitle title={t('habitsLibrary')} />
      <Note>{t('habitsReviewNote')}</Note>
      <View
        style={[styles.search, { flexDirection: 'row', backgroundColor: p.surfaceMuted, borderColor: p.border }]}
      >
        <Ionicons name="search" size={17} color={p.textSecondary} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('habitsSearch')}
          placeholderTextColor={p.textSecondary}
          accessibilityLabel={t('habitsSearch')}
          style={[styles.searchInput, { color: p.text, textAlign: align }]}
        />
        {query ? (
          <Pressable
            onPress={() => setQuery('')}
            accessibilityRole="button"
            accessibilityLabel={t('searchClear')}
            hitSlop={8}
          >
            <Ionicons name="close-circle" size={18} color={p.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {q ? null : (
        <Chips
          options={CATEGORIES.map((c) => ({ key: c.id, label: c[language] }))}
          value={category}
          onChange={setCategory}
        />
      )}
      {q ? null : (
        <View style={styles.libraryHeading}>
          <CategoryIcon category={category} size={30} />
          <T variant="caption" secondary style={{ flex: 1, textAlign: align, fontFamily: fonts.bold }}>
            {shownCategory?.[language]}
          </T>
          <T variant="caption" secondary style={{ fontSize: 12 }}>
            {shown.length}
          </T>
        </View>
      )}
      <View style={{ gap: 8 }}>
        {shown.map((item) => (
          <LibraryRow
            key={item.id}
            item={item}
            added={added.has(item.id)}
            language={language}
            onAdd={() => addLibraryHabit(item, item.en)}
          />
        ))}
      </View>
      <Note icon="lock-closed-outline">{t('habitsPrivateNote')}</Note>
    </JourneyPage>
  );
}

function LibraryRow({
  item,
  added,
  language,
  onAdd,
}: {
  item: LibraryHabit;
  added: boolean;
  language: 'en' | 'ar';
  onAdd: () => void;
}) {
  const p = usePalette();
  const { row, align } = useDirection();
  return (
    <Pressable
      onPress={onAdd}
      accessibilityRole="button"
      accessibilityLabel={item[language]}
      style={({ pressed }) => [
        styles.libraryRow,
        {
          flexDirection: row,
          backgroundColor: added ? p.surfaceElevated : p.surface,
          borderColor: added ? `${p.primary}44` : p.border,
        },
        pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
      ]}
    >
      <CategoryIcon category={item.category} size={38} />
      <T variant="label" style={{ flex: 1, textAlign: align, fontSize: 14.5 }}>
        {item[language]}
      </T>
      <Ionicons name={added ? 'checkmark-circle' : 'add-circle'} size={24} color={added ? p.primary : p.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
    boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.32)',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  heroCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroCount: {
    fontFamily: fonts.displayBold,
    fontSize: 46,
    lineHeight: 50,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  cardHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headingIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  search: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    height: 46,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    paddingVertical: 0,
  },
  libraryHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 2,
  },
  libraryRow: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: 10,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
  },
});
