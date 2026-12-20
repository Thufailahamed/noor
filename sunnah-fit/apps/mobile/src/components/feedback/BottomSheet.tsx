import React, { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/AppButton';

export interface BottomSheetProps {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  scroll?: boolean;
  maxHeightRatio?: number;
}

/** Gesture-dismissible modal sheet with keyboard avoidance and safe-area padding. */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  children,
  footer,
  scroll = true,
  maxHeightRatio = 0.88,
}: BottomSheetProps) {
  const { colors, spacing, radii } = useTheme();
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(700);

  useEffect(() => {
    translateY.value = visible ? withSpring(0, { damping: 24, stiffness: 240, mass: 0.9 }) : 700;
  }, [translateY, visible]);

  const closeWithAnimation = () => {
    translateY.value = withTiming(700, { duration: 180 }, (finished) => {
      if (finished) runOnJS(onClose)();
    });
  };

  const pan = Gesture.Pan()
    .onUpdate((event) => {
      translateY.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > 110 || event.velocityY > 900) {
        translateY.value = withTiming(700, { duration: 180 }, (finished) => {
          if (finished) runOnJS(onClose)();
        });
      } else {
        translateY.value = withSpring(0, { damping: 22, stiffness: 240 });
      }
    });

  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - translateY.value / 500),
  }));

  const content = (
    <View style={{ paddingHorizontal: spacing[5], paddingBottom: spacing[2] }}>
      <View style={{ alignItems: 'center', paddingTop: spacing[2], paddingBottom: spacing[2] }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: colors.borderStrong }} />
      </View>
      {title ? (
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], marginBottom: spacing[4] }}>
          <View style={{ flex: 1 }}>
            <AppText variant="section" accessibilityRole="header">
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
          <IconButton icon={X} accessibilityLabel="Close sheet" variant="ghost" onPress={closeWithAnimation} />
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: spacing[4] }}
        >
          {children}
        </ScrollView>
      ) : (
        children
      )}
    </View>
  );

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={closeWithAnimation}>
      <View style={styles.root}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }, backdropStyle]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeWithAnimation}
            accessibilityRole="button"
            accessibilityLabel="Dismiss sheet"
          />
        </Animated.View>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.keyboardWrap}
          pointerEvents="box-none"
        >
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                {
                  backgroundColor: colors.surface,
                  borderTopLeftRadius: radii.sheet,
                  borderTopRightRadius: radii.sheet,
                  maxHeight: `${Math.round(maxHeightRatio * 100)}%`,
                  paddingBottom: insets.bottom + spacing[2],
                  borderTopWidth: 1,
                  borderColor: colors.border,
                },
                sheetStyle,
              ]}
            >
              {content}
              {footer ? (
                <View
                  style={{
                    paddingHorizontal: spacing[5],
                    paddingTop: spacing[3],
                    paddingBottom: spacing[3],
                    borderTopWidth: StyleSheet.hairlineWidth,
                    borderTopColor: colors.border,
                  }}
                >
                  {footer}
                </View>
              ) : null}
            </Animated.View>
          </GestureDetector>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  keyboardWrap: { flex: 1, justifyContent: 'flex-end' },
});
