import React, { useEffect, useRef, useState } from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText, type AppTextProps } from '@/components/ui/AppText';

export interface AnimatedNumberProps extends Omit<AppTextProps, 'children'> {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
  style?: StyleProp<TextStyle>;
}

/** Tweens a number from its previous value, respecting reduced-motion settings. */
export function AnimatedNumber({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  durationMs = 520,
  ...textProps
}: AnimatedNumberProps) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = useState(value);
  const previous = useRef(value);

  useEffect(() => {
    if (reducedMotion) {
      setDisplay(value);
      previous.current = value;
      return;
    }
    const from = previous.current;
    const to = value;
    previous.current = value;
    const start = Date.now();
    let frame: ReturnType<typeof setInterval> | null = null;
    frame = setInterval(() => {
      const elapsed = Date.now() - start;
      const progress = Math.min(1, elapsed / durationMs);
      const eased = 1 - (1 - progress) ** 3;
      setDisplay(from + (to - from) * eased);
      if (progress >= 1 && frame) {
        clearInterval(frame);
        frame = null;
        setDisplay(to);
      }
    }, 16);
    return () => {
      if (frame) clearInterval(frame);
    };
  }, [durationMs, reducedMotion, value]);

  return (
    <AppText {...textProps}>
      {prefix}
      {display.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
      {suffix}
    </AppText>
  );
}
