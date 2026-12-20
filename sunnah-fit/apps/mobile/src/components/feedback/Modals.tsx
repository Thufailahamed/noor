import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AlertTriangle } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { BottomSheet } from './BottomSheet';

export interface AlertDialogProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  icon?: typeof AlertTriangle;
}

/** Centered modal dialog for consequential decisions. */
export function AlertDialog({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  destructive = false,
  icon,
}: AlertDialogProps) {
  const { colors, spacing, radii, elevation, isDark } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onCancel}>
      <View style={styles.centerRoot}>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onCancel} accessibilityLabel="Close dialog" />
        <View
          accessibilityViewIsModal
          style={{
            width: '88%',
            maxWidth: 380,
            backgroundColor: colors.surface,
            borderRadius: radii.feature,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing[6],
            ...elevation.raised,
            shadowColor: colors.shadow,
          }}
        >
          {icon ? (
            <View
              style={{
                width: 48,
                height: 48,
                borderRadius: radii.lg,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: destructive ? (isDark ? '#3A1717' : '#FEE2E2') : colors.primarySoft,
                marginBottom: spacing[4],
              }}
            >
              <AppIcon icon={icon} size={22} color={destructive ? colors.error : colors.primaryDark} />
            </View>
          ) : null}
          <AppText variant="section" accessibilityRole="header">
            {title}
          </AppText>
          <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2], marginBottom: spacing[5] }}>
            {message}
          </AppText>
          <View style={{ gap: spacing[2] }}>
            <AppButton label={confirmLabel} onPress={onConfirm} variant={destructive ? 'danger' : 'primary'} />
            <AppButton label={cancelLabel} onPress={onCancel} variant="ghost" />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export interface ConfirmationModalProps {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
}

/** Bottom-sheet confirmation for lighter-weight actions. */
export function ConfirmationModal({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Cancel',
  onConfirm,
  onCancel,
  destructive = false,
}: ConfirmationModalProps) {
  return (
    <BottomSheet
      visible={visible}
      onClose={onCancel}
      title={title}
      scroll={false}
      footer={
        <View style={{ gap: 8 }}>
          <AppButton label={confirmLabel} onPress={onConfirm} variant={destructive ? 'danger' : 'primary'} />
          <AppButton label={cancelLabel} onPress={onCancel} variant="ghost" />
        </View>
      }
    >
      <AppText variant="body" tone="secondary" style={{ paddingBottom: 8 }}>
        {message}
      </AppText>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  centerRoot: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
});
