import { radius, space, type Colors, type PaletteName } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Icon, Text, useTheme } from '@noor-together/ui';
import { Pressable, StyleSheet, View } from 'react-native';

/** A miniature screen drawn in another palette, so a theme can be judged before it is chosen. */
export function ThemePreview({ palette, colors: c, selected, onPress }: { palette: PaletteName; colors: Colors; selected: boolean; onPress: () => void }) {
  const { colors, tap } = useTheme();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${t(`themes.${palette}`)}. ${t(`themes.${palette}Body`)}`}
      onPress={() => { tap(); onPress(); }} style={[styles.card, { borderColor: selected ? colors.primary : colors.border, borderWidth: selected ? 2.5 : 1.5, backgroundColor: colors.surface }]}>
      <View style={[styles.phone, { backgroundColor: c.background, borderColor: c.border }]}>
        <View style={[styles.bar, { width: '55%', backgroundColor: c.text, opacity: 0.85 }]} />
        <View style={[styles.bar, { width: '35%', backgroundColor: c.textMuted, opacity: 0.6, height: 5 }]} />
        <View style={[styles.hero, { backgroundColor: c.primarySoft }]}>
          <View style={[styles.dot, { backgroundColor: c.primary }]} />
          <View style={[styles.dot, { backgroundColor: c.secondary, marginStart: -8 }]} />
        </View>
        <View style={[styles.button, { backgroundColor: c.action }]} />
        <View style={styles.tabs}>
          {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.tab, { backgroundColor: i === 0 ? c.primary : c.border }]} />)}
        </View>
      </View>
      <View style={styles.label}>
        <Text variant="cardTitle" style={{ flex: 1 }}>{t(`themes.${palette}`)}</Text>
        {selected ? <Icon name="checkmark-circle" size={20} color={colors.primaryText} /> : null}
      </View>
      <Text variant="caption" muted>{t(`themes.${palette}Body`)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, borderRadius: radius.lg, padding: space.sm, gap: space.xxs },
  phone: { borderRadius: radius.md, borderWidth: 1, padding: space.sm, gap: 6, aspectRatio: 0.8 },
  bar: { height: 7, borderRadius: 4 },
  hero: { flex: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row' },
  dot: { width: 22, height: 22, borderRadius: 11, opacity: 0.9 },
  button: { height: 14, borderRadius: 7 },
  tabs: { flexDirection: 'row', justifyContent: 'space-around' },
  tab: { width: 10, height: 10, borderRadius: 5 },
  label: { flexDirection: 'row', alignItems: 'center', marginTop: space.xxs },
});
