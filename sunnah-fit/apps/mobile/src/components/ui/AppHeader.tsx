import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { IconButton } from './AppButton';

export interface AppHeaderProps {
  title?: string;
  subtitle?: string;
  eyebrow?: string;
  back?: boolean;
  onBack?: () => void;
  left?: React.ReactNode;
  right?: React.ReactNode;
  large?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Flexible header used by tab screens and stack screens. */
export function AppHeader({
  title,
  subtitle,
  eyebrow,
  back = false,
  onBack,
  left,
  right,
  large = false,
  style,
}: AppHeaderProps) {
  const { spacing } = useTheme();
  const router = useRouter();
  const handleBack = () => {
    if (onBack) onBack();
    else if (router.canGoBack()) router.back();
  };

  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4] }, style]}>
      {back ? (
        <IconButton icon={ChevronLeft} accessibilityLabel="Go back" onPress={handleBack} variant="surface" />
      ) : (
        left
      )}
      <View style={styles.titleWrap}>
        {eyebrow ? (
          <AppText variant="caption" tone="muted" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
            {eyebrow}
          </AppText>
        ) : null}
        {title ? (
          <AppText variant={large ? 'title' : 'section'} numberOfLines={1} accessibilityRole="header">
            {title}
          </AppText>
        ) : null}
        {subtitle ? (
          <AppText variant="supporting" tone="secondary" numberOfLines={2} style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleWrap: { flex: 1, minWidth: 0 },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
