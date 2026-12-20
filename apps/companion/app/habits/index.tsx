import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { radius, spacing } from '../../src/design';
import { useHabitTitle } from '../../src/companion/activity-row';
import { useCompanion } from '../../src/companion/store';
import { CATEGORIES, HABIT_LIBRARY, type HabitCategory } from '../../src/habits/library';
import { Chips, LinkRow, Note, SubScreen } from '../../src/kit';
import { useStore, useT } from '../../src/store';
import { Button, SectionTitle, T, usePalette } from '../../src/ui';

export default function Habits() {
  const t = useT();
  const p = usePalette();
  const language = useStore((s) => s.language);
  const title = useHabitTitle();
  const { habits, addLibraryHabit, addCustomHabit } = useCompanion();
  const [category, setCategory] = useState<HabitCategory>('salah');
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');

  const q = query.trim().toLowerCase();
  const shown = HABIT_LIBRARY.filter((h) => (q ? h.en.toLowerCase().includes(q) || h.ar.includes(q) : h.category === category));
  const added = new Set(habits.filter((h) => !h.archived).map((h) => h.libraryId));
  const input = { borderWidth: 1, borderColor: p.border, borderRadius: radius.md, padding: spacing.md, color: p.text, backgroundColor: p.surface };

  return (
    <SubScreen title={t('cManageHabits')} fallback="/journey">
      <SectionTitle title={t('cMyHabits')} />
      {habits.length ? null : <T secondary>{t('cNoHabits')}</T>}
      {habits.map((h) => (
        <LinkRow
          key={h.id}
          icon={h.archived ? 'archive-outline' : h.pauses.some((x) => !x.to) ? 'pause-circle-outline' : 'repeat-outline'}
          title={title(h)}
          detail={h.archived ? t('cArchived') : h.pauses.some((x) => !x.to) ? t('cPaused') : undefined}
          onPress={() => router.push({ pathname: '/habits/[id]', params: { id: h.id } })}
        />
      ))}

      <SectionTitle title={t('cCustom')} />
      <TextInput value={custom} onChangeText={setCustom} accessibilityLabel={t('cCustom')} maxLength={80} style={input} />
      <Button
        label={t('cAdd')}
        onPress={() => {
          if (!custom.trim()) return;
          addCustomHabit(custom);
          setCustom('');
        }}
      />

      <SectionTitle title={t('cLibrary')} />
      <Note>{t('cReviewPending')}</Note>
      <TextInput value={query} onChangeText={setQuery} placeholder={t('cSearchHabits')} placeholderTextColor={p.textSecondary} accessibilityLabel={t('cSearchHabits')} style={input} />
      {q ? null : <Chips options={CATEGORIES.map((c) => ({ key: c.id, label: c[language] }))} value={category} onChange={setCategory} />}
      <View style={{ gap: 8 }}>
        {shown.map((h) => (
          <LinkRow
            key={h.id}
            icon={added.has(h.id) ? 'checkmark-circle' : 'add-circle-outline'}
            title={h[language]}
            detail={added.has(h.id) ? t('cAdded') : undefined}
            onPress={() => addLibraryHabit(h, h.en)}
          />
        ))}
      </View>
    </SubScreen>
  );
}
