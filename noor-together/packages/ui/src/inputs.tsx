import { fonts, motion, radius, space } from '@noor-together/design-tokens';
import { formatDate, t } from '@noor-together/localization';
import { useRef, useState, type ReactNode } from 'react';
import { I18nManager, Platform, Pressable, StyleSheet, Switch, TextInput, View, type LayoutChangeEvent, type TextInputProps } from 'react-native';
import Animated, { useAnimatedStyle, withSpring, withTiming } from 'react-native-reanimated';
import { Calendar } from './calendar';
import { Sheet } from './overlays';
import { Icon, IconButton, ListGroup, ListRow, Row, Stack, Text } from './primitives';
import { useTheme } from './theme';

function FieldMessage({ error, hint }: { error?: string; hint?: string }) {
  const { colors } = useTheme();
  if (error) {
    return (
      <Row gap={6} align="flex-start">
        <Icon name="alert-circle" size={16} color={colors.danger} />
        <Text variant="small" color={colors.danger} accessibilityLiveRegion="polite" style={{ flex: 1 }}>{error}</Text>
      </Row>
    );
  }
  return hint ? <Text variant="small" muted>{hint}</Text> : null;
}

export function TextField({ label, error, hint, trailing, leading, multiline, style, ...rest }: TextInputProps & {
  label: string; error?: string; hint?: string; trailing?: ReactNode; leading?: ReactNode;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const { onBlur, onFocus, ...input } = rest;
  const border = error ? colors.danger : focused ? colors.primary : colors.border;
  return (
    <Stack gap={6}>
      <Text variant="small" weight="semibold" color={error ? colors.danger : focused ? colors.primaryText : colors.text}>{label}</Text>
      <View style={[styles.field, { backgroundColor: focused ? colors.surfaceRaised : colors.surface, borderColor: border, borderWidth: 1.5, boxShadow: focused ? [{ offsetX: 0, offsetY: 0, spreadDistance: 3, color: colors.primarySoft }] : [] }, multiline && styles.multilineBox]}>
        {leading}
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          multiline={multiline}
          maxFontSizeMultiplier={1.6}
          onFocus={(e) => { setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); onBlur?.(e); }}
          style={[styles.input, { color: colors.text }, multiline && styles.multiline, style]}
          {...input}
        />
        {trailing}
      </View>
      <FieldMessage error={error} hint={hint} />
    </Stack>
  );
}

export function PasswordField(props: Parameters<typeof TextField>[0]) {
  const [shown, setShown] = useState(false);
  return (
    <TextField {...props} secureTextEntry={!shown} autoCapitalize="none" autoCorrect={false}
      trailing={<IconButton icon={shown ? 'eye-off-outline' : 'eye-outline'} size={40} label={t(shown ? 'common.hidePassword' : 'common.showPassword')} onPress={() => setShown(!shown)} />} />
  );
}

export function SearchField({ value, onChangeText, placeholder }: { value: string; onChangeText: (v: string) => void; placeholder?: string }) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, styles.search, { backgroundColor: colors.surface, borderWidth: 1.5, borderColor: focused ? colors.primary : colors.border }]}>
      <Icon name="search" size={18} color={colors.textMuted} />
      <TextInput accessibilityLabel={placeholder ?? t('common.search')} placeholder={placeholder ?? t('common.search')} placeholderTextColor={colors.textMuted}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} value={value} onChangeText={onChangeText} returnKeyType="search" selectionColor={colors.primary} style={[styles.input, { color: colors.text }]} />
      {value ? <IconButton icon="close-circle" size={36} color={colors.textMuted} label={t('common.clear')} onPress={() => onChangeText('')} /> : null}
    </View>
  );
}

/**
 * A code entered one character per cell. One hidden TextInput does the typing so paste, autofill and
 * screen readers keep working.
 */
export function CodeInput({ label, value, onChange, length = 6, numeric = true, groups, error, autoFocus, compact }: {
  label: string; value: string; onChange: (v: string) => void; length?: number; numeric?: boolean; groups?: number; error?: string; autoFocus?: boolean; compact?: boolean;
}) {
  const { colors } = useTheme();
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const clean = (v: string) => (numeric ? v.replace(/\D/g, '') : v.toUpperCase().replace(/[^0-9A-Z]/g, '')).slice(0, length);
  return (
    <Stack gap={6}>
      <Text variant="small" weight="semibold">{label}</Text>
      <Pressable accessible={false} onPress={() => input.current?.focus()}>
        <Row gap={compact ? 4 : space.xs} style={{ justifyContent: 'center' }}>
          {Array.from({ length }, (_, i) => {
            const char = value[i] ?? '';
            const active = focused && (i === value.length || (i === length - 1 && value.length === length));
            return (
              <View key={i} style={[styles.cell, compact && styles.cellCompact, { marginStart: groups && i > 0 && i % groups === 0 ? space.xs : 0, backgroundColor: colors.surface,
                borderColor: error ? colors.danger : active ? colors.primary : char ? colors.borderStrong : colors.border, borderWidth: active ? 2 : 1.5 }]}>
                <Text variant={compact ? 'heading' : 'headline'} weight="semibold">{char}</Text>
              </View>
            );
          })}
        </Row>
      </Pressable>
      <TextInput
        ref={input}
        accessibilityLabel={label}
        value={value}
        onChangeText={(v) => onChange(clean(v))}
        maxLength={length}
        autoFocus={autoFocus}
        keyboardType={numeric ? 'number-pad' : 'default'}
        autoCapitalize="characters"
        autoCorrect={false}
        textContentType={numeric ? 'oneTimeCode' : 'none'}
        autoComplete={numeric ? 'one-time-code' : 'off'}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        caretHidden
        style={styles.hiddenInput}
      />
      <FieldMessage error={error} />
    </Stack>
  );
}

function PickerTrigger({ label, value, icon, onPress, placeholder }: { label: string; value: string; icon: string; onPress: () => void; placeholder?: boolean }) {
  const { colors } = useTheme();
  return (
    <Stack gap={6}>
      <Text variant="small" weight="semibold">{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} onPress={onPress}
        style={({ pressed }) => [styles.field, { backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderColor: colors.border }]}>
        <Text style={{ flex: 1 }} muted={placeholder} numberOfLines={1}>{value}</Text>
        <Icon name={icon} size={18} color={colors.textMuted} />
      </Pressable>
    </Stack>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: {
  label: string; value: T | null; options: { value: T; label: string; description?: string }[]; onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  const current = options.find((o) => o.value === value);
  return (
    <>
      <PickerTrigger label={label} icon="chevron-down" value={current?.label ?? t('common.choose')} placeholder={!current} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <ListGroup>
          {options.map((o) => (
            <ListRow key={o.value} title={o.label} subtitle={o.description} onPress={() => { onChange(o.value); setOpen(false); }}
              trailing={o.value === value ? <Icon name="checkmark" color={colors.primaryText} /> : <View style={{ width: 22 }} />} />
          ))}
        </ListGroup>
      </Sheet>
    </>
  );
}

export function DateField({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PickerTrigger label={label} icon="calendar-outline" value={value ? formatDate(value) : t('common.choose')} placeholder={!value} onPress={() => setOpen(true)} />
      <Sheet visible={open} title={label} onClose={() => setOpen(false)}>
        <Calendar selected={value} onSelect={(d) => { onChange(d); setOpen(false); }} yearSteps />
      </Sheet>
    </>
  );
}

/** Minutes after midnight, in 30 minute steps. */
export function TimeField({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number) => void }) {
  const text = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  const options = Array.from({ length: 48 }, (_, i) => ({ value: String(i * 30), label: text(i * 30) }));
  return <Select label={label} value={value === null ? null : String(value)} options={options} onChange={(v) => onChange(Number(v))} />;
}

export function Toggle({ label, hint, value, onChange, disabled }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const { colors, tap } = useTheme();
  return (
    <Row style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text weight="medium">{label}</Text>
        {hint ? <Text variant="small" muted>{hint}</Text> : null}
      </View>
      {/* React Native aligns Switch to the top of a row on iOS unless told otherwise. */}
      <Switch style={{ alignSelf: 'center' }} accessibilityLabel={label} accessibilityHint={hint} value={value} disabled={disabled}
        onValueChange={(v) => { tap(); onChange(v); }}
        trackColor={{ true: colors.action, false: colors.borderStrong }} thumbColor={Platform.OS === 'android' ? colors.surface : undefined} ios_backgroundColor={colors.borderStrong} />
    </Row>
  );
}

/** A segmented control with a sliding selection. */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string; icon?: string }[]; onChange: (v: T) => void; label?: string }) {
  const { colors, scheme, tap, reduceMotion } = useTheme();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const segment = width ? (width - 8) / options.length : 0;
  // Read on the JS thread: I18nManager is not available inside a worklet.
  const x = (I18nManager.isRTL ? -1 : 1) * index * segment;
  const spring = motion.spring;
  const micro = motion.micro;
  const thumb = useAnimatedStyle(() => ({
    width: segment,
    transform: [{ translateX: reduceMotion ? x : withSpring(x, spring) }],
    opacity: reduceMotion ? Number(Boolean(segment)) : withTiming(segment ? 1 : 0, { duration: micro }),
  }));
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.segmented, { backgroundColor: colors.surfaceMuted }]}>
      <Animated.View style={[styles.thumb, { backgroundColor: scheme === 'dark' ? colors.surfaceRaised : colors.surface, borderColor: colors.border, borderWidth: scheme === 'dark' ? 1 : 0, shadowColor: colors.shadow }, thumb]} />
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={o.value} accessibilityRole="tab" accessibilityLabel={o.label} accessibilityState={{ selected: on }} onPress={() => { if (!on) { tap(); onChange(o.value); } }} style={styles.segment}>
            {o.icon ? <Icon name={o.icon} size={16} color={on ? colors.text : colors.textMuted} /> : null}
            <Text variant="small" weight={on ? 'semibold' : 'medium'} color={on ? colors.text : colors.textMuted} center style={{ flexShrink: 1 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A horizontal choice chip, for filters. */
export function Chip({ label, selected, onPress, icon, count }: { label: string; selected?: boolean; onPress: () => void; icon?: string; count?: number }) {
  const { colors, tap } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} accessibilityLabel={count !== undefined ? `${label}, ${count}` : label}
      onPress={() => { tap(); onPress(); }}
      style={({ pressed }) => [styles.chip, { backgroundColor: selected ? colors.action : pressed ? colors.surfaceMuted : colors.surface, borderColor: selected ? colors.action : colors.border }]}>
      {icon ? <Icon name={icon} size={15} color={selected ? colors.textOnPrimary : colors.textMuted} /> : null}
      <Text variant="small" weight="semibold" color={selected ? colors.textOnPrimary : colors.text}>{label}</Text>
      {count !== undefined ? <Text variant="caption" color={selected ? colors.textOnPrimary : colors.textMuted}>{count}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 54, borderWidth: 1.5, borderRadius: radius.md, paddingHorizontal: space.sm, gap: space.xs },
  search: { borderWidth: 0, minHeight: 46, borderRadius: radius.pill, paddingEnd: space.xxs },
  input: { flex: 1, fontSize: 16, fontFamily: fonts.body, paddingVertical: space.sm, textAlign: 'auto' },
  multilineBox: { alignItems: 'flex-start' },
  multiline: { minHeight: 112, textAlignVertical: 'top' },
  cell: { width: 44, height: 56, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  cellCompact: { width: 28, height: 48, borderRadius: radius.xs },
  hiddenInput: { position: 'absolute', opacity: 0, width: 1, height: 1 },
  toggle: { minHeight: 56, paddingVertical: space.xxs },
  segmented: { flexDirection: 'row', borderRadius: radius.pill, padding: 4 },
  thumb: { position: 'absolute', top: 4, bottom: 4, start: 4, borderRadius: radius.pill, shadowOpacity: 0.08, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  segment: { flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.xs, flexDirection: 'row', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, borderRadius: radius.pill, borderWidth: 1.5, paddingHorizontal: space.md },
});
