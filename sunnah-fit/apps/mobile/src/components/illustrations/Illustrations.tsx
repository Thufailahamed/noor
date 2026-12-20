import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Path, Polygon, Rect } from 'react-native-svg';
import {
  Activity,
  Dumbbell,
  Flame,
  HeartPulse,
  Moon,
  Sparkles,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppIcon } from '@/components/ui/AppIcon';
import { COACH_PERSONALITIES, type CoachPersonalityId } from '@sunnahfit/shared';

export function WelcomeHeroIllustration({ height = 300 }: { height?: number }) {
  return (
    <View style={{ width: '100%', height }} accessible accessibilityLabel="Illustration of an upward athletic path framed by a geometric arch">
      <Svg width="100%" height={height} viewBox="0 0 360 320">
        <Rect x="6" y="6" width="348" height="308" rx="34" fill="#073D32" />
        <Circle cx="292" cy="76" r="92" fill="none" stroke="#143A2F" strokeWidth="1.5" />
        <Circle cx="292" cy="76" r="62" fill="none" stroke="#143A2F" strokeWidth="1.5" />
        <Circle cx="64" cy="252" r="52" fill="none" stroke="#143A2F" strokeWidth="1.5" />
        <Path d="M90 270 V150 C90 82 140 40 196 40 C252 40 302 82 302 150 V270" fill="none" stroke="#F5F8F6" strokeWidth="10" strokeLinecap="round" opacity="0.92" />
        <Path d="M130 270 V160 C130 112 160 84 196 84 C232 84 262 112 262 160 V270" fill="none" stroke="#1F5A49" strokeWidth="3.5" />
        <Path d="M136 268 L196 122 L256 268" fill="none" stroke="#C7F76A" strokeWidth="14" strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx="196" cy="122" r="11" fill="#34D399" />
        <Line x1="42" y1="286" x2="318" y2="286" stroke="#1C4638" strokeWidth="2" />
        <Line x1="70" y1="297" x2="290" y2="297" stroke="#143A2F" strokeWidth="2" />
        <Circle cx="56" cy="70" r="4" fill="#C7F76A" />
        <Circle cx="84" cy="92" r="2.5" fill="#34D399" opacity="0.8" />
        <Circle cx="318" cy="214" r="3" fill="#FFF3D7" />
        <Path d="M300 246 C312 236 322 236 332 246" fill="none" stroke="#C7F76A" strokeWidth="3" strokeLinecap="round" opacity="0.75" />
      </Svg>
    </View>
  );
}

const WORKOUT_ICONS: Record<string, LucideIcon> = {
  foundation: Dumbbell,
  strength: Dumbbell,
  upper: Dumbbell,
  lower: Dumbbell,
  bodyweight: Activity,
  ramadan: Moon,
  mobility: HeartPulse,
  express: Flame,
};

export function WorkoutIllustration({
  coverKey,
  height = 132,
  iconColor,
}: {
  coverKey: string;
  height?: number;
  iconColor?: string;
}) {
  const { colors } = useTheme();
  const isRamadan = coverKey === 'ramadan';
  const background = isRamadan ? '#0B3026' : '#073D32';
  const accent = isRamadan ? '#DDB569' : '#C7F76A';
  const secondary = isRamadan ? '#12B886' : '#34D399';
  const Icon = WORKOUT_ICONS[coverKey] ?? Dumbbell;
  return (
    <View style={{ width: '100%', height, borderRadius: 18, overflow: 'hidden', backgroundColor: background }}>
      <Svg width="100%" height={height} viewBox="0 0 320 140" style={StyleSheet.absoluteFill}>
        <Circle cx="272" cy="26" r="72" fill="none" stroke={secondary} strokeOpacity="0.2" strokeWidth="1.5" />
        <Circle cx="272" cy="26" r="46" fill="none" stroke={secondary} strokeOpacity="0.22" strokeWidth="1.5" />
        <Path d="M-10 118 C70 86 132 126 200 82 C244 54 284 66 336 38" fill="none" stroke={accent} strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
        <Path d="M-10 134 C82 102 150 142 226 94 C262 72 296 78 336 58" fill="none" stroke={secondary} strokeOpacity="0.28" strokeWidth="2" strokeLinecap="round" />
        <Circle cx="58" cy="42" r="26" fill={secondary} fillOpacity="0.14" />
        <Circle cx="58" cy="42" r="12" fill={accent} fillOpacity="0.22" />
        <Circle cx="298" cy="112" r="4" fill={accent} />
        <Circle cx="116" cy="28" r="2.5" fill={accent} fillOpacity="0.7" />
      </Svg>
      <View style={styles.center}>
        <View
          style={{
            width: 58,
            height: 58,
            borderRadius: 20,
            backgroundColor: 'rgba(8, 13, 11, 0.45)',
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.1)',
          }}
        >
          <AppIcon icon={Icon} size={28} color={iconColor ?? accent} strokeWidth={1.9} />
        </View>
      </View>
      <View style={{ position: 'absolute', top: 14, left: 14, flexDirection: 'row', gap: 4 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: accent }} />
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: secondary, opacity: 0.7 }} />
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.primary, opacity: 0.4 }} />
      </View>
    </View>
  );
}

export function NutritionIllustration({ height = 150 }: { height?: number }) {
  return (
    <View style={{ width: '100%', height }} accessible accessibilityLabel="Illustration of a balanced plate with colourful macronutrient arcs">
      <Svg width="100%" height={height} viewBox="0 0 320 150">
        <Rect x="4" y="4" width="312" height="142" rx="24" fill="#073D32" />
        <Circle cx="108" cy="75" r="64" fill="none" stroke="#1C4638" strokeWidth="1.5" />
        <Circle cx="108" cy="75" r="46" fill="#F5F8F6" />
        <Circle cx="108" cy="75" r="34" fill="#E6EEE9" />
        <Circle cx="108" cy="75" r="54" fill="none" stroke="#4B94FF" strokeWidth="7" strokeDasharray="76 340" strokeLinecap="round" rotation="-90" origin="108,75" />
        <Circle cx="108" cy="75" r="54" fill="none" stroke="#FF914D" strokeWidth="7" strokeDasharray="92 340" strokeDashoffset="-82" strokeLinecap="round" rotation="-90" origin="108,75" />
        <Circle cx="108" cy="75" r="54" fill="none" stroke="#AE8BF5" strokeWidth="7" strokeDasharray="58 340" strokeDashoffset="-180" strokeLinecap="round" rotation="-90" origin="108,75" />
        <Circle cx="108" cy="75" r="54" fill="none" stroke="#82C853" strokeWidth="7" strokeDasharray="34 340" strokeDashoffset="-244" strokeLinecap="round" rotation="-90" origin="108,75" />
        <Path d="M104 78 C108 62 124 54 140 56 C138 72 124 84 104 82 Z" fill="#34D399" />
        <Path d="M104 82 C116 78 128 72 136 62" fill="none" stroke="#073D32" strokeWidth="2" strokeLinecap="round" />
        <Circle cx="238" cy="50" r="5" fill="#4B94FF" />
        <Circle cx="262" cy="68" r="4" fill="#FF914D" />
        <Circle cx="240" cy="82" r="4" fill="#AE8BF5" />
        <Circle cx="270" cy="98" r="3" fill="#C7F76A" />
        <Line x1="206" y1="116" x2="294" y2="116" stroke="#1C4638" strokeWidth="2" />
        <Line x1="222" y1="126" x2="278" y2="126" stroke="#143A2F" strokeWidth="2" />
      </Svg>
    </View>
  );
}

export function RamadanIllustration({ height = 150 }: { height?: number }) {
  return (
    <View style={{ width: '100%', height }} accessible accessibilityLabel="Ramadan illustration with a crescent, geometric arch and warm gold accents">
      <Svg width="100%" height={height} viewBox="0 0 320 150">
        <Rect x="4" y="4" width="312" height="142" rx="24" fill="#041C17" />
        <Path d="M96 136 V80 C96 48 126 28 160 28 C194 28 224 48 224 80 V136" fill="none" stroke="#DDB569" strokeWidth="2" strokeOpacity="0.55" />
        <Path d="M114 136 V84 C114 60 134 46 160 46 C186 46 206 60 206 84 V136" fill="none" stroke="#12B886" strokeWidth="1.5" strokeOpacity="0.45" />
        <Path d="M232 34 A 44 44 0 1 0 232 122 A 34 34 0 1 1 232 34 Z" fill="#FFF3D7" />
        <Circle cx="276" cy="46" r="3.5" fill="#DDB569" />
        <Circle cx="292" cy="68" r="2.5" fill="#DDB569" opacity="0.8" />
        <Circle cx="270" cy="84" r="2" fill="#FFF3D7" opacity="0.7" />
        <Circle cx="56" cy="46" r="2.5" fill="#12B886" />
        <Circle cx="74" cy="68" r="2" fill="#DDB569" opacity="0.7" />
        <Line x1="36" y1="132" x2="284" y2="132" stroke="#1C4638" strokeWidth="2" />
        <Path d="M120 104 C130 96 142 96 152 104 C162 112 174 112 184 104" fill="none" stroke="#DDB569" strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
      </Svg>
    </View>
  );
}

export function ScannerIllustration({ height = 130 }: { height?: number }) {
  return (
    <View style={{ width: '100%', height }} accessible accessibilityLabel="Illustration of a meal inside scanner framing guides">
      <Svg width="100%" height={height} viewBox="0 0 320 130">
        <Rect x="4" y="4" width="312" height="122" rx="22" fill="#073D32" />
        <Circle cx="160" cy="65" r="42" fill="#F5F8F6" />
        <Circle cx="160" cy="65" r="31" fill="#E6EEE9" />
        <Path d="M142 68 C148 48 172 44 186 52 C180 74 160 86 142 80 Z" fill="#34D399" />
        <Path d="M146 80 C158 72 170 62 178 54" fill="none" stroke="#073D32" strokeWidth="2" strokeLinecap="round" />
        <Path d="M28 38 V24 H42" fill="none" stroke="#C7F76A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M292 38 V24 H278" fill="none" stroke="#C7F76A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M28 92 V106 H42" fill="none" stroke="#C7F76A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <Path d="M292 92 V106 H278" fill="none" stroke="#C7F76A" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        <Line x1="58" y1="65" x2="262" y2="65" stroke="#C7F76A" strokeWidth="2" strokeDasharray="8 8" opacity="0.8" />
      </Svg>
    </View>
  );
}

export function ExerciseGuidePlaceholder({
  exerciseName,
  muscleGroup,
  height = 190,
}: {
  exerciseName: string;
  muscleGroup?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const Icon = muscleGroup === 'mobility' ? HeartPulse : muscleGroup === 'core' ? Activity : Dumbbell;
  return (
    <View
      accessible
      accessibilityLabel={`Original motion guide placeholder for ${exerciseName}. Licensed exercise media is planned for a future update.`}
      style={{ width: '100%', height, borderRadius: 24, overflow: 'hidden', backgroundColor: '#0B3026' }}
    >
      <Svg width="100%" height={height} viewBox="0 0 360 200" style={StyleSheet.absoluteFill}>
        <Circle cx="180" cy="96" r="86" fill="none" stroke="#1C4638" strokeWidth="2" />
        <Circle cx="180" cy="96" r="64" fill="none" stroke="#12B886" strokeOpacity="0.35" strokeWidth="2" />
        <Circle cx="180" cy="96" r="42" fill="none" stroke="#DDB569" strokeOpacity="0.4" strokeWidth="2" />
        <Path d="M24 162 C90 138 124 170 180 144 C238 118 276 150 338 122" fill="none" stroke="#C7F76A" strokeOpacity="0.5" strokeWidth="2.5" strokeLinecap="round" />
        <Circle cx="72" cy="48" r="4" fill="#C7F76A" />
        <Circle cx="292" cy="62" r="3" fill="#DDB569" />
        <Line x1="40" y1="180" x2="320" y2="180" stroke="#1C4638" strokeWidth="2" />
      </Svg>
      <View style={styles.center}>
        <View
          style={{
            width: 76,
            height: 76,
            borderRadius: 26,
            backgroundColor: 'rgba(8,13,11,0.5)',
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.12)',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={Icon} size={36} color="#C7F76A" strokeWidth={1.7} />
        </View>
      </View>
    </View>
  );
}

export function CoachAvatar({ personalityId, size = 48 }: { personalityId: CoachPersonalityId; size?: number }) {
  const personality = COACH_PERSONALITIES.find((coach) => coach.id === personalityId) ?? COACH_PERSONALITIES[0]!;
  const accent = personality.accent;
  const backgrounds: Record<CoachPersonalityId, string> = {
    zayd: '#0E2A22',
    rayyan: '#0D2530',
    amina: '#2C2116',
    maryam: '#211D33',
  };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${personality.name} coach avatar`}
      style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}
    >
      <Svg width={size} height={size} viewBox="0 0 64 64">
        <Rect width="64" height="64" fill={backgrounds[personalityId]} />
        <Circle cx="32" cy="25" r="11" fill={accent} />
        <Path d="M12 60 C14 45 23 39 32 39 C41 39 50 45 52 60 Z" fill={accent} fillOpacity="0.85" />
        {personalityId === 'zayd' ? (
          <Path d="M20 16 L32 7 L44 16" fill="none" stroke="#F5F8F6" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        ) : null}
        {personalityId === 'rayyan' ? (
          <Path d="M16 22 C22 14 42 14 48 22" fill="none" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" />
        ) : null}
        {personalityId === 'amina' ? (
          <>
            <Circle cx="32" cy="9" r="3" fill="#FFF3D7" />
            <Circle cx="24" cy="12" r="2.2" fill="#FF914D" />
            <Circle cx="40" cy="12" r="2.2" fill="#FF914D" />
          </>
        ) : null}
        {personalityId === 'maryam' ? (
          <Path d="M42 10 C48 12 50 18 48 24 C42 22 39 16 42 10 Z" fill="#C7F76A" />
        ) : null}
        <Circle cx="27.5" cy="25" r="1.3" fill="#041C17" />
        <Circle cx="36.5" cy="25" r="1.3" fill="#041C17" />
        <Path d="M28 30 C30 32 34 32 36 30" fill="none" stroke="#041C17" strokeWidth="1.5" strokeLinecap="round" />
      </Svg>
    </View>
  );
}

export function AchievementBadgeArt({
  icon: Icon,
  unlocked,
  size = 60,
  color,
}: {
  icon: LucideIcon;
  unlocked: boolean;
  size?: number;
  color?: string;
}) {
  const { colors, isDark } = useTheme();
  const fill = unlocked ? (color ?? colors.primary) : colors.surfaceSecondary;
  const inner = unlocked ? (isDark ? '#0B3026' : '#FFFFFF') : colors.surface;
  const iconColor = unlocked ? (isDark ? '#C7F76A' : colors.primaryDark) : colors.textMuted;
  return (
    <View style={{ width: size, height: size }} accessible accessibilityLabel={unlocked ? 'Unlocked achievement badge' : 'Locked achievement badge'}>
      <Svg width={size} height={size} viewBox="0 0 64 64" style={StyleSheet.absoluteFill}>
        <Polygon points="32,3 57,17 57,47 32,61 7,47 7,17" fill={fill} opacity={unlocked ? 1 : 0.8} />
        <Polygon points="32,10 51,21 51,43 32,54 13,43 13,21" fill={inner} />
        {unlocked ? (
          <>
            <Circle cx="32" cy="32" r="15" fill="none" stroke={iconColor} strokeOpacity="0.25" strokeWidth="1.5" />
            <Path d="M20 14 L32 7 L44 14" fill="none" stroke="#C7F76A" strokeWidth="2" strokeLinecap="round" />
          </>
        ) : null}
      </Svg>
      <View style={styles.center}>
        <AppIcon icon={Icon} size={size * 0.36} color={iconColor} strokeWidth={2} />
      </View>
    </View>
  );
}

export function NutritionMiniArt() {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: '#073D32', alignItems: 'center', justifyContent: 'center' }}>
      <AppIcon icon={Utensils} size={19} color="#C7F76A" />
    </View>
  );
}

export function SparkleMiniArt() {
  return (
    <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: '#211D33', alignItems: 'center', justifyContent: 'center' }}>
      <AppIcon icon={Sparkles} size={19} color="#AE8BF5" />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
});
