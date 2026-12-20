import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon3D } from '../icon-3d';
import { paper } from '../reading-theme';
import { useT } from '../store';
// eslint-disable-next-line @typescript-eslint/no-require-imports
export const sky = require('../../assets/quran/listening-sky.webp');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const headerArt = require('../../assets/quran/listening-header.webp');
export const jade = '#104B40';
export const serif = 'CormorantGaramond_700Bold';

export type Icon = ComponentProps<typeof Ionicons>['name'];
export const cream = '#fff7e7';
export const gold = '#F2D49C';
export const muted = '#B3C9C9';

export function Control({
  icon,
  label,
  onPress,
  primary,
  selected,
  disabled,
  bare,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  bare?: boolean;
  primary?: boolean;
  selected?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.control,
        bare && { backgroundColor: 'transparent', borderWidth: 0 },
        primary && styles.primary,
        disabled && { opacity: 0.4 },
        pressed && { opacity: 0.72 },
      ]}
    >
      <Ionicons name={icon} size={primary ? 31 : 22} color={primary ? '#27211a' : selected ? gold : cream} />
    </Pressable>
  );
}

export function PrimaryAction({ icon, title, onPress }: { icon: Icon; title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: pressed ? '#082F29' : jade,
        borderRadius: 18,
        minHeight: 54,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 10,
      })}
    >
      <Ionicons name={icon} size={21} color={gold} />
      <Text style={[styles.actionTitle, { color: cream, flexShrink: 1 }]}>{title}</Text>
    </Pressable>
  );
}

export function PassageChoices({ onPick, ranges = false }: { onPick: (value: string) => void; ranges?: boolean }) {
  const refs = ranges
    ? ['1:1–7', '2:255', '36', '55', '67', '112']
    : ['1:1', '2:255', '36:1', '55:13', '67:1', '112:1'];
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {refs.map((ref) => (
        <Pressable
          key={ref}
          accessibilityRole="button"
          onPress={() => onPick(ref)}
          style={({ pressed }) => ({
            flexBasis: '30%',
            flexGrow: 1,
            alignItems: 'center',
            minHeight: 44,
            borderRadius: 22,
            justifyContent: 'center',
            backgroundColor: pressed ? paper.surfaceMuted : paper.surface,
            borderColor: '#E0CC9F',
            borderWidth: 1,
          })}
        >
          <Text style={styles.actionTitle}>{ref}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function Action({
  icon,
  title,
  detail,
  detailLines,
  onPress,
  trailing = 'chevron-forward',
}: {
  icon: Icon;
  title: string;
  detail?: string;
  detailLines?: number;
  onPress: () => void;
  trailing?: Icon;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        trailing === 'checkmark' && { borderColor: jade },
        pressed && { backgroundColor: paper.surfaceMuted },
      ]}
    >
      <View style={styles.actionIcon}>
        <Icon3D icon={icon} size={34} color={jade} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.actionTitle}>{title}</Text>
        {detail ? (
          <Text numberOfLines={detailLines} style={styles.detail}>
            {detail}
          </Text>
        ) : null}
      </View>
      <Ionicons name={trailing} size={17} color={paper.accent} />
    </Pressable>
  );
}

export function ImmersivePage({
  title,
  illustration,
  children,
  scroll = true,
  onBack,
}: {
  illustration: Icon;
  title: string;
  children: ReactNode;
  scroll?: boolean;
  onBack?: () => void;
}) {
  const safe = useSafeAreaInsets();
  const t = useT();
  return (
    <View style={{ flex: 1, backgroundColor: paper.background }}>
      <View style={{ backgroundColor: '#061F24', paddingTop: safe.top }}>
        <View style={{ alignItems: 'center', paddingBottom: 46, paddingTop: 14 }}>
          <View style={StyleSheet.absoluteFill}>
            <Image source={headerArt} resizeMode="stretch" style={{ width: '100%', height: '100%' }} />
          </View>
          <View style={{ position: 'absolute', left: 14, top: 8 }}>
            <Control
              icon="arrow-back"
              label={t('back')}
              onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/immersive')))}
            />
          </View>
          <Text style={{ fontFamily: fonts.extrabold, color: gold, fontSize: 10, letterSpacing: 3 }}>
            IMMERSIVE
          </Text>
          <Text
            accessibilityRole="header"
            adjustsFontSizeToFit
            numberOfLines={1}
            style={{ fontFamily: serif, color: cream, fontSize: 32, maxWidth: '70%' }}
          >
            {title}
          </Text>
        </View>
      </View>
      <View
        style={{
          alignSelf: 'center',
          marginTop: -28,
          width: 58,
          height: 58,
          borderRadius: 29,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: paper.surface,
          borderColor: gold,
          borderWidth: 1.5,
          boxShadow: '0 4px 10px #70481020',
        }}
      >
        <Icon3D icon={illustration} size={44} color={jade} />
      </View>
      {scroll ? (
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.pageBody, { paddingBottom: safe.bottom + 24 }]}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );
}

export const styles = StyleSheet.create({
  control: {
    width: 48,
    height: 48,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 28,
    backgroundColor: '#06262BDD',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#FFE3A855',
  },
  primary: {
    backgroundColor: gold,
    width: 70,
    height: 70,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: cream,
    boxShadow: '0 0 20px #EBC07955',
  },

  panel: {
    backgroundColor: paper.surface,
    borderColor: paper.border,
    borderWidth: 1,
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  action: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: paper.surface,
    borderColor: paper.border,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 13,
    paddingVertical: 10,
    boxShadow: '0 3px 7px #70481009',
  },
  actionIcon: {
    width: 44,
    height: 44,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paper.surfaceMuted,
  },
  actionTitle: { color: jade, fontSize: 16, fontFamily: fonts.extrabold },
  detail: { color: paper.textSecondary, fontSize: 13, lineHeight: 20, fontFamily: fonts.medium },
  pageBody: { padding: 18, gap: 10, alignSelf: 'center', width: '100%', maxWidth: 690 },
  input: {
    minHeight: 52,
    color: jade,
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: '#FFFDF6',
    borderColor: '#D9C49C',
    borderWidth: 1,
    borderRadius: 17,
    fontSize: 16,
    fontFamily: fonts.semibold,
  },
  section: { color: jade, fontFamily: serif, fontSize: 26, marginTop: 8 },
});
