import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { Icon3D } from './icon-3d';
import { ivoryBackground } from './reading-theme';
import { useStore, useT } from './store';
import { T, type IconName } from './ui';

type Props = {
  title: string;
  subtitle?: string;
  illustration: IconName | 'names';
  onBack?: () => void;
  trailing?: ReactNode;
  compact?: boolean;
};

/** A compact version keeps more space for fixed search results, readers and players. */
export function PageHeader({ title, subtitle, illustration, onBack, trailing, compact }: Props) {
  const t = useT();
  const rtl = useStore((s) => s.language === 'ar');
  const textAlign = rtl ? 'right' : 'left';
  const { width, fontScale } = useWindowDimensions();
  const tight = width < 370 || fontScale > 1.3;
  const size = compact ? 46 : tight ? 50 : 68;
  return (
    <View
      style={[styles.header, compact ? styles.compact : styles.ivory, { flexDirection: rtl ? 'row-reverse' : 'row' }]}
    >
      {onBack && (
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          style={({ pressed }) => [styles.back, pressed && { opacity: 0.68 }]}
        >
          <Ionicons name={rtl ? 'chevron-forward' : 'chevron-back'} size={21} color="#FFF9E9" />
        </Pressable>
      )}
      <View style={{ flex: 1, gap: 2 }}>
        <T
          variant="headline"
          accessibilityRole="header"
          style={[!rtl && styles.title, compact && !rtl && styles.smallTitle, { textAlign }]}
          color={compact ? '#FFF9E9' : '#143A32'}
        >
          {title}
        </T>
        {subtitle && subtitle !== title ? (
          <T variant="caption" color={compact ? '#B3C9C9' : '#425C52'} style={{ textAlign }}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {!(tight && trailing) && (
        <View pointerEvents="none" style={styles.image}>
          {!compact &&
            !tight &&
            [0, 22.5, 45, 67.5].map((angle) => (
              <View key={angle} style={[styles.line, { transform: [{ rotate: `${angle}deg` }] }]} />
            ))}
          <Icon3D icon={illustration} size={size} color="#F2D49C" />
        </View>
      )}
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', gap: 10 },
  ivory: {
    backgroundColor: '#FFF9E9',
    backgroundImage: ivoryBackground,
    borderRadius: 24,
    paddingVertical: 15,
    paddingHorizontal: 13,
    overflow: 'hidden',
  },
  compact: { paddingHorizontal: 16, paddingVertical: 8 },
  back: {
    backgroundColor: '#09493F',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#FFFFFF25',
  },
  title: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 31, lineHeight: 34, letterSpacing: -0.7 },
  smallTitle: { fontSize: 28, lineHeight: 31 },
  image: { alignItems: 'center', justifyContent: 'center' },
  line: { width: 66, height: 66, position: 'absolute', borderRadius: 9, borderColor: '#AA732B35', borderWidth: 1 },
  trailing: { backgroundColor: '#0E3035', borderRadius: 24, overflow: 'hidden' },
});
