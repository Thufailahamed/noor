import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { AppImage } from './AppImage';

const AVATAR_GRADIENTS: Array<[string, string]> = [
  ['#0A6B4A', '#073D32'],
  ['#3E78E8', '#274C9B'],
  ['#E58A3D', '#A9581E'],
  ['#8A6FE0', '#5A44A8'],
  ['#2E9BC4', '#1C6A88'],
  ['#A87B2A', '#6E4E17'],
  ['#D65A8A', '#93365B'],
  ['#159A8C', '#0C6258'],
];

export function initialsForName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function colorForName(name: string): string {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]![0];
}

function gradientForName(name: string): [string, string] {
  let hash = 0;
  for (let index = 0; index < name.length; index += 1) hash = (hash * 31 + name.charCodeAt(index)) >>> 0;
  return AVATAR_GRADIENTS[hash % AVATAR_GRADIENTS.length]!;
}

export interface AppAvatarProps {
  name: string;
  size?: number;
  color?: string;
  imageUrl?: string;
  ring?: boolean;
  accessibilityLabel?: string;
}

/** Tasteful local default avatar: gradient monogram with optional emerald ring. */
export function AppAvatar({ name, size = 44, color, imageUrl, ring = false, accessibilityLabel }: AppAvatarProps) {
  const { colors } = useTheme();
  const gradient: [string, string] = color ? [color, color] : gradientForName(name);
  const ringStyle = ring ? { borderWidth: 2, borderColor: colors.primary } : null;
  if (imageUrl) {
    return (
      <AppImage
        source={{ uri: imageUrl }}
        style={[{ width: size, height: size, borderRadius: size / 2 }, ringStyle]}
        accessibilityLabel={accessibilityLabel ?? `${name} avatar`}
      />
    );
  }
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel ?? `${name} avatar`}
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? gradient[0] },
        ringStyle,
      ]}
    >
      <LinearGradient colors={gradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <View style={[styles.sheen, { width: size * 0.7, height: size * 0.7, borderRadius: size * 0.35, top: -size * 0.22, right: -size * 0.18 }]} />
      <AppText
        color="#FFFFFF"
        weight="bold"
        style={{ fontSize: Math.max(12, size * 0.34), lineHeight: Math.max(14, size * 0.42) }}
      >
        {initialsForName(name)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sheen: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.1)' },
});
