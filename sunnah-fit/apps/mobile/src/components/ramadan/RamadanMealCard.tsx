import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { FoodPhoto } from '@/components/ui/Photo';
import { useHaptics } from '@/hooks/useHaptics';

export interface RamadanMealCardProps {
  title: string;
  description: string;
  foodId?: string;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Horizontal Suhoor/Iftar meal card with circular food photograph and arrow. */
export function RamadanMealCard({ title, description, foodId, onPress, style }: RamadanMealCardProps) {
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const lime = colors.accent;
  const card = (
    <View
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[3],
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radii.card,
          padding: 12,
          minHeight: 94,
        },
        style,
      ]}
    >
      <View style={{ flex: 1, paddingLeft: 4 }}>
        <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 18, lineHeight: 23 }}>
          {title}
        </AppText>
        <AppText variant="supporting" color={colors.onFeatureMuted} numberOfLines={2} style={{ marginTop: 2, fontSize: 13, lineHeight: 18 }}>
          {description}
        </AppText>
      </View>
      <FoodPhoto foodId={foodId} size={78} radius={39} style={{ borderWidth: 1.5, borderColor: 'rgba(221,181,105,0.55)' }} />
      <View
        style={{
          width: 30,
          height: 30,
          borderRadius: 15,
          backgroundColor: colors.deepEmerald,
          borderWidth: 1,
          borderColor: 'rgba(208,250,115,0.55)',
          alignItems: 'center',
          justifyContent: 'center',
          marginLeft: -4,
        }}
      >
        <AppIcon icon={ChevronRight} size={17} color={lime} strokeWidth={2.4} />
      </View>
    </View>
  );

  if (!onPress) return card;
  return (
    <PressableScale
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      pressedScale={0.985}
    >
      {card}
    </PressableScale>
  );
}
