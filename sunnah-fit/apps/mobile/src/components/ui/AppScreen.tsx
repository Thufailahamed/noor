import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
  type RefreshControlProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets, type Edge } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

export interface AppScreenProps {
  children: React.ReactNode;
  scroll?: boolean;
  padded?: boolean;
  withTabBar?: boolean;
  background?: string;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  contentContainerStyle?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
  keyboardAvoiding?: boolean;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  testID?: string;
}

/**
 * Screen shell that centralises safe areas, theme background, keyboard
 * avoidance and bottom-navigation clearance across every device size.
 */
export function AppScreen({
  children,
  scroll = true,
  padded = true,
  withTabBar = false,
  background,
  edges = ['top', 'left', 'right'],
  style,
  contentContainerStyle,
  footer,
  keyboardAvoiding = false,
  refreshControl,
  testID,
}: AppScreenProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const tabBarClearance = withTabBar ? 104 + insets.bottom : 0;
  // Small devices (320–374 logical px) use 16px gutters; standard devices use 20px.
  const horizontalPadding = padded ? (width < 375 ? spacing[4] : spacing[5]) : 0;

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        {
          paddingHorizontal: horizontalPadding,
          paddingTop: spacing[2],
          paddingBottom: (footer ? spacing[6] : spacing[8]) + tabBarClearance,
          flexGrow: 1,
        },
        contentContainerStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={refreshControl}
      contentInsetAdjustmentBehavior="never"
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.flex,
        {
          paddingHorizontal: horizontalPadding,
          paddingBottom: footer ? 0 : tabBarClearance,
        },
        contentContainerStyle,
      ]}
    >
      {children}
    </View>
  );

  const layout = (
    <>
      {body}
      {footer ? (
        <View
          style={{
            paddingHorizontal: horizontalPadding || spacing[5],
            paddingTop: spacing[3],
            paddingBottom: Math.max(insets.bottom, spacing[3]),
            backgroundColor: colors.surface,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: colors.border,
          }}
        >
          {footer}
        </View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView
      testID={testID}
      edges={edges}
      style={[{ flex: 1, backgroundColor: background ?? colors.background }, style]}
    >
      {keyboardAvoiding ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
        >
          {layout}
        </KeyboardAvoidingView>
      ) : (
        layout
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
