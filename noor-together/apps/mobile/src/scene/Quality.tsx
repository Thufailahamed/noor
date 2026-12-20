import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Icon, Row, Stack, Text, useTheme } from '@noor-together/ui';
const modes = ['Auto', 'Low', 'Medium', 'High'] as const;
type Mode = (typeof modes)[number];
export function useQuality() {
  const { colors, scheme, tap } = useTheme();
  const [mode, set] = useState<Mode>('Auto');
  const [sample, measure] = useState<Mode>('Medium');
  useFocusEffect(
    useCallback(() => {
      if (mode !== 'Auto') return;
      let handle = 0,
        count = 0,
        start = 0;
      function frame(now: number) {
        if (!start) start = now;
        else count++;
        if (now - start < 1600) handle = requestAnimationFrame(frame);
        else {
          const fps = (1000 * count) / (now - start);
          measure(fps < 33 ? 'Low' : fps < 52 ? 'Medium' : 'High');
        }
      }
      handle = requestAnimationFrame(frame);
      return () => cancelAnimationFrame(handle);
    }, [mode]),
  );
  const quality = mode === 'Auto' ? sample : mode;
  return {
    quality,
    controls: (
      <Stack gap={7}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <Row gap={6} style={{ alignItems: 'center' }}>
            <Icon name="sparkles-outline" size={14} color={colors.primaryText} />
            <Text variant="caption" weight="bold" muted style={{ letterSpacing: 0.6 }}>
              VISUAL QUALITY
            </Text>
          </Row>
          {mode === 'Auto' && (
            <Text variant="caption" muted>
              Using {sample}
            </Text>
          )}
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
          {modes.map((m) => {
            const active = m === mode;
            return (
              <Pressable
                key={m}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  tap();
                  set(m);
                }}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 36,
                  borderRadius: 11,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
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
                  {m}
                </Text>
              </Pressable>
            );
          })}
        </Row>
      </Stack>
    ),
  };
}
