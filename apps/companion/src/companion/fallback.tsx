/** The companion at home: sky for the time of day, the chosen place, speech and touch. */
import { fonts, radius, spacing } from '../design';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Character } from './character';
import { dayPhase, type CompanionProfile, type DayPhase, type EnvironmentId, type Mood } from './model';

const SKY: Record<DayPhase, string> = {
  dawn: 'linear-gradient(180deg, #7C8FB8 0%, #F3C9A4 100%)',
  day: 'linear-gradient(180deg, #A9D4E8 0%, #F3F1DC 100%)',
  dusk: 'linear-gradient(180deg, #5B5E8C 0%, #EDA57C 100%)',
  night: 'linear-gradient(180deg, #101B36 0%, #2B3D5C 100%)',
};
const LAND: Record<EnvironmentId, [string, string]> = {
  garden: ['#8FAE91', '#6F9574'],
  oasis: ['#E9D9BF', '#D5BC8E'],
  mountain: ['#8D9BA6', '#66775F'],
  seaside: ['#6FA8B8', '#E9D9BF'],
};

export function Fallback({
  profile,
  line,
  mood: wanted = 'idle',
  onTap,
  height = 300,
}: {
  profile: CompanionProfile;
  line: string;
  mood?: Mood;
  /** Returns a new line to say, if any. */
  onTap?: () => void;
  height?: number;
}) {
  const [mood, setMood] = useState<Mood>('greeting');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const phase = profile.phase && profile.phase !== 'auto' ? profile.phase : dayPhase(new Date().getHours());
  const rest: Mood = wanted === 'idle' && phase === 'night' ? 'sleeping' : wanted;
  const play = (next: Mood) => {
    clearTimeout(timer.current);
    setMood(next);
    timer.current = setTimeout(() => setMood(rest), 1600);
  };
  useEffect(() => {
    play('greeting');
    return () => clearTimeout(timer.current);
    // Replays when the resting mood or the words change.
  }, [rest, line]);

  const [back, front] = LAND[profile.environment];
  const night = phase === 'night';
  return (
    <View style={[styles.scene, { height, backgroundImage: SKY[phase] }]}>
      <View style={[styles.orb, { backgroundColor: night ? '#F2EBD0' : '#FFE6A3' }]} />
      {night
        ? [
            [12, 40],
            [30, 14],
            [48, 30],
            [66, 12],
            [88, 46],
            [78, 24],
          ].map(([x, y]) => <View key={`${x}-${y}`} style={[styles.star, { left: `${x}%`, top: y }]} />)
        : null}
      {profile.environment === 'mountain' ? <View style={styles.peak} /> : null}
      <View style={[styles.hill, { backgroundColor: back, left: -80, bottom: -60 }]} />
      <View style={[styles.hill, { backgroundColor: back, right: -100, bottom: -90 }]} />
      <View style={[styles.ground, { backgroundColor: front }]} />
      {profile.environment === 'oasis' || profile.environment === 'garden' ? (
        <View style={styles.tree}>
          <View style={styles.trunk} />
          <View style={styles.crown} />
        </View>
      ) : null}
      {line ? (
        <View style={styles.bubble} accessibilityLiveRegion="polite">
          <Text style={styles.bubbleText}>{line}</Text>
        </View>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${profile.name}. ${line}`}
        onPress={() => {
          play('celebrating');
          onTap?.();
        }}
        onLongPress={() => play('curious')}
        style={styles.who}
      >
        <Character
          species={profile.species}
          color={profile.color}
          accessory={profile.accessory}
          mood={mood}
          reduced={profile.still}
          size={height * 0.56}
        />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  scene: { borderRadius: radius.xl, overflow: 'hidden' },
  orb: { position: 'absolute', right: 26, top: 22, width: 34, height: 34, borderRadius: 17 },
  star: { position: 'absolute', width: 3, height: 3, borderRadius: 2, backgroundColor: '#FFF4CF' },
  peak: {
    position: 'absolute',
    left: '18%',
    bottom: 10,
    width: 150,
    height: 150,
    borderTopLeftRadius: 20,
    backgroundColor: '#7C8A94',
    transform: [{ rotate: '45deg' }],
  },
  hill: { position: 'absolute', width: 280, height: 160, borderRadius: 140 },
  ground: { position: 'absolute', left: -40, right: -40, bottom: -50, height: 100, borderRadius: 100 },
  tree: { position: 'absolute', left: 26, bottom: 34, alignItems: 'center' },
  trunk: { position: 'absolute', bottom: 0, width: 9, height: 44, borderRadius: 4, backgroundColor: '#8A6B4B' },
  crown: { width: 56, height: 48, marginBottom: 34, borderRadius: 26, backgroundColor: '#4F7A5C' },
  bubble: {
    position: 'absolute',
    top: spacing.md,
    left: spacing.md,
    right: 74,
    backgroundColor: '#FFFDF7',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleText: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: '#203B31' },
  who: { position: 'absolute', bottom: 8, alignSelf: 'center' },
});
