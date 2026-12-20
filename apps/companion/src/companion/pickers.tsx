/** Companion choices, shared by onboarding and World. */
import { Pressable, View } from 'react-native';
import { spacing } from '../design';
import type { StringKey } from '../i18n';
import { Chips } from '../kit';
import { useT } from '../store';
import { T, usePalette } from '../ui';
import { COAT_COLORS, PERSONALITIES, SPECIES, type Personality, type Species } from './model';
import { useCompanion } from './store';

export const SPECIES_LABEL: Record<Species, StringKey> = { sheep: 'cSheep', light: 'cLight', off: 'cOff' };
export const PERSONALITY_LABEL: Record<Personality, StringKey> = {
  gentle: 'cGentle',
  cheerful: 'cCheerful',
  calm: 'cCalm',
  curious: 'cCurious',
  encouraging: 'cEncouraging',
};

export function SpeciesPicker() {
  const t = useT();
  const { profile, setProfile } = useCompanion();
  return (
    <Chips
      options={SPECIES.map((s) => ({ key: s, label: t(SPECIES_LABEL[s]) }))}
      value={profile.species}
      onChange={(species) => setProfile({ species })}
    />
  );
}

export function PersonalityPicker() {
  const t = useT();
  const { profile, setProfile } = useCompanion();
  return (
    <Chips
      options={PERSONALITIES.map((s) => ({ key: s, label: t(PERSONALITY_LABEL[s]) }))}
      value={profile.personality}
      onChange={(personality) => setProfile({ personality })}
    />
  );
}

export function ColorPicker() {
  const t = useT();
  const p = usePalette();
  const { profile, setProfile } = useCompanion();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
      {COAT_COLORS.map((color, i) => (
        <Pressable
          key={color}
          onPress={() => setProfile({ color })}
          accessibilityRole="radio"
          accessibilityLabel={`${t('cColor')} ${i + 1}`}
          accessibilityState={{ selected: profile.color === color }}
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: color,
            borderWidth: profile.color === color ? 3 : 1,
            borderColor: profile.color === color ? p.primary : p.border,
          }}
        />
      ))}
      <T variant="caption" secondary style={{ width: '100%' }}>
        {t('cColor')}
      </T>
    </View>
  );
}
