import { requireOptionalNativeModule } from 'expo';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, Pressable, StyleSheet } from 'react-native';
import { Icon, Row, Stack, Text, useTheme } from '@noor-together/ui';

export function Ambience({ rain }: { rain: boolean }) {
  const { colors, scheme, tap } = useTheme();
  const [volume, set] = useState(0);
  const supported = !!requireOptionalNativeModule('ExpoAudio');
  useFocusEffect(
    useCallback(() => {
      if (!supported || !volume) return;
      const { createAudioPlayer, setAudioModeAsync } = require('expo-audio') as typeof import('expo-audio');
      let disposed = false;
      const player = createAudioPlayer(rain ? require('../../assets/rain.wav') : require('../../assets/wind.wav'));
      player.loop = true;
      player.volume = volume;
      function sync() {
        if (disposed) return;
        if (AppState.currentState === 'active') player.play();
        else player.pause();
      }
      let sub: ReturnType<typeof AppState.addEventListener> | undefined;
      void setAudioModeAsync({
        playsInSilentMode: false,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
      })
        .then(() => {
          if (disposed) return;
          sub = AppState.addEventListener('change', sync);
          sync();
        })
        .catch(() => {
          if (!disposed) set(0);
        });
      return () => {
        disposed = true;
        sub?.remove();
        player.remove();
      };
    }, [volume, rain, supported]),
  );
  if (!supported) return null;
  const labels = ['Silent', rain ? 'Soft rain' : 'Soft wind', rain ? 'Rain' : 'Wind'];
  return (
    <Stack gap={7}>
      <Row gap={6} style={{ alignItems: 'center' }}>
        <Icon
          name={volume ? 'volume-medium-outline' : 'volume-mute-outline'}
          size={14}
          color={colors.primaryText}
        />
        <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
          AMBIENT SOUND
        </Text>
      </Row>
      <Row
        gap={3}
        style={{
          backgroundColor: colors.surfaceMuted,
          padding: 4,
          borderRadius: 15,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: colors.border,
        }}
      >
        {[0, 0.18, 0.42].map((v, i) => {
          const active = volume === v;
          return (
            <Pressable
              key={v}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                tap();
                set(v);
              }}
              style={({ pressed }) => ({
                flex: 1,
                minHeight: 36,
                borderRadius: 11,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
                backgroundColor: active ? colors.surface : 'transparent',
                opacity: pressed && !active ? 0.65 : 1,
                ...(active
                  ? {
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: scheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(28,39,60,0.08)',
                      shadowColor: '#1B2235',
                      shadowOffset: { width: 0, height: 1 },
                      shadowOpacity: scheme === 'dark' ? 0.3 : 0.08,
                      shadowRadius: 4,
                      elevation: 1,
                    }
                  : null),
              })}
            >
              <Text
                variant="caption"
                weight={active ? 'bold' : 'semibold'}
                color={active ? colors.primaryText : colors.textMuted}
                numberOfLines={1}
              >
                {labels[i]!}
              </Text>
            </Pressable>
          );
        })}
      </Row>
    </Stack>
  );
}
