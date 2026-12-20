import { fonts } from '@noor/design-system';
import { TextInput, View, type TextInputProps } from 'react-native';
import { useWaveDirection } from './hooks';
import { wave } from './tokens';
import { W } from './ui';

/** A text field with its hint, which gives way to the error when there is one. */
export function WaveField({ label, hint, error, style, ...input }: TextInputProps & { label: string; hint?: string; error?: string }) {
  const { align, rtl } = useWaveDirection();
  return (
    <View style={{ gap: 6 }}>
      <W as="card">{label}</W>
      <TextInput
        {...input}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={wave.muted}
        selectionColor={wave.gold}
        style={[
          {
            fontFamily: fonts.medium,
            fontSize: 16,
            color: wave.text,
            textAlign: align,
            writingDirection: rtl ? 'rtl' : 'ltr',
            backgroundColor: wave.navy,
            borderWidth: 1,
            borderColor: error ? wave.danger : wave.control,
            borderRadius: 12,
            paddingHorizontal: 14,
            paddingVertical: 12,
            minHeight: input.multiline ? 88 : 50,
            textAlignVertical: input.multiline ? 'top' : 'center',
          },
          style,
        ]}
      />
      {error || hint ? (
        <W as="support" color={error ? wave.danger : wave.secondary} accessibilityLiveRegion={error ? 'polite' : 'none'}>
          {error ?? hint}
        </W>
      ) : null}
    </View>
  );
}
