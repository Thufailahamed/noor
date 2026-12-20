import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Icon, IconButton, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { API_BASE, tokenStore } from '../../lib/api';

export interface PlayerSource { uri: string; headers?: Record<string, string> }

/** Loads an authenticated private media source for the audio player. */
export function usePrivateAudioSource(mediaId: string | null | undefined): PlayerSource | null {
  const [source, setSource] = useState<PlayerSource | null>(null);
  useEffect(() => {
    let active = true;
    if (!mediaId || !API_BASE) { setSource(null); return; }
    void tokenStore.get().then((tokens) => {
      if (!active || !tokens) return;
      setSource({ uri: `${API_BASE}/api/v1/media/${encodeURIComponent(mediaId)}`, headers: { authorization: `Bearer ${tokens.accessToken}` } });
    });
    return () => { active = false; };
  }, [mediaId]);
  return source;
}

export function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function Player({ source, durationMs, waveform, compact, label }: { source: PlayerSource; durationMs: number; waveform?: number[]; compact?: boolean; label?: string }) {
  const { colors, reduceMotion } = useTheme();
  const player = useAudioPlayer(source, { updateInterval: 120 });
  const status = useAudioPlayerStatus(player);
  const [speed, setSpeed] = useState(1);
  const bars = waveform && waveform.length ? waveform : Array.from({ length: 28 }, (_, i) => 18 + Math.round(Math.abs(Math.sin(i * 0.9)) * 70));
  const totalSec = status.duration > 0 ? status.duration : Math.max(0.1, durationMs / 1000);
  const progress = Math.min(1, Math.max(0, status.currentTime / totalSec));
  const toggle = () => { if (status.playing) player.pause(); else { if (status.currentTime >= totalSec - 0.05) void player.seekTo(0); player.play(); } };
  const cycleSpeed = () => {
    const next = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1;
    setSpeed(next);
    player.setPlaybackRate(next);
  };
  return (
    <View style={[styles.player, compact && styles.compact, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityLabel={label ?? t('connection.waveformLabel')}>
      <IconButton icon={status.playing ? 'pause' : 'play'} label={t(status.playing ? 'connection.pause' : 'connection.play')} variant="primary" size={compact ? 36 : 44} onPress={toggle} />
      <Stack gap={4} style={{ flex: 1 }}>
        <View style={[styles.wave, compact && { height: 26 }]} accessible accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
          {bars.map((value, i) => {
            const active = i / bars.length <= progress;
            return <View key={i} style={[styles.bar, { height: Math.max(4, (compact ? 24 : 34) * (value / 100)), backgroundColor: active ? colors.primary : colors.borderStrong, opacity: active ? 1 : 0.55 }]} />;
          })}
        </View>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text variant="caption" muted>{formatDuration(status.currentTime * 1000)} / {formatDuration(status.duration > 0 ? status.duration * 1000 : durationMs)}</Text>
          <Text variant="caption" weight="semibold" color={colors.primaryText} onPress={cycleSpeed} accessibilityRole="button" accessibilityLabel={t('connection.playbackSpeed')}>{speed}x</Text>
        </Row>
      </Stack>
      {!compact ? <Icon name={reduceMotion ? 'volume-medium-outline' : 'musical-notes-outline'} size={16} color={colors.textMuted} /> : null}
    </View>
  );
}

/** Authorized audio player for private voice letters and voice reflections. */
export function VoicePlayer({ mediaId, durationMs = 0, waveform, compact, label }: { mediaId: string | null | undefined; durationMs?: number; waveform?: number[]; compact?: boolean; label?: string }) {
  const { colors } = useTheme();
  const source = usePrivateAudioSource(mediaId);
  if (!source) {
    return <Row gap={space.xs} style={[styles.player, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}><Icon name="mic-outline" size={18} color={colors.textMuted} /><Text variant="caption" muted>{t('connection.loading')}</Text></Row>;
  }
  return <Player source={source} durationMs={durationMs} waveform={waveform} compact={compact} label={label} />;
}

const styles = StyleSheet.create({
  player: { flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, padding: space.sm },
  compact: { padding: 6, gap: space.xs, borderRadius: radius.md },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 2, height: 36 },
  bar: { flex: 1, borderRadius: 2, minWidth: 2 },
});
