import { elevation, motion, radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, FadeOutDown, SlideInDown, SlideOutDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Icon, IconButton, Row, Stack, Text } from './primitives';
import { useTheme } from './theme';

/**
 * A bottom sheet. The backdrop fades while the sheet slides, so the scrim never travels with it.
 * Closing: the close button, a tap on the backdrop, or the system back gesture.
 */
export function Sheet({ visible, title, subtitle, onClose, children, footer, scroll = true }: {
  visible: boolean; title: string; subtitle?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; scroll?: boolean;
}) {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const [mounted, setMounted] = useState(visible);
  useEffect(() => { if (visible) setMounted(true); }, [visible]);
  if (!mounted) return null;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {visible ? (
          <Animated.View entering={reduceMotion ? undefined : FadeIn.duration(motion.standard)} exiting={reduceMotion ? undefined : FadeOut.duration(motion.micro)} style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('common.close')} style={styles.fill} onPress={onClose} />
          </Animated.View>
        ) : null}
        <View style={styles.fill} pointerEvents="box-none" />
        {visible ? (
          <Animated.View
            accessibilityViewIsModal
            entering={reduceMotion ? undefined : SlideInDown.springify().damping(24).stiffness(220)}
            exiting={reduceMotion ? undefined : SlideOutDown.duration(motion.standard)}
            style={[styles.sheet, { backgroundColor: colors.background, paddingBottom: insets.bottom + space.md }]}>
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
            <Row align="flex-start" style={styles.sheetHeader}>
              <Stack gap={2} style={styles.fill}>
                <Text variant="headline">{title}</Text>
                {subtitle ? <Text variant="small" muted>{subtitle}</Text> : null}
              </Stack>
              <IconButton icon="close" variant="tonal" size={36} label={t('common.close')} onPress={onClose} />
            </Row>
            {scroll ? <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetBody}>{children}</ScrollView> : <View style={styles.sheetBody}>{children}</View>}
            {footer ? <View style={styles.sheetFooter}>{footer}</View> : null}
          </Animated.View>
        ) : <Unmount onDone={() => setMounted(false)} delay={reduceMotion ? 0 : motion.standard} />}
      </KeyboardAvoidingView>
    </Modal>
  );
}
function Unmount({ onDone, delay }: { onDone: () => void; delay: number }) {
  useEffect(() => {
    const timer = setTimeout(onDone, delay);
    return () => clearTimeout(timer);
  }, [onDone, delay]);
  return null;
}

export function Dialog({ visible, title, body, confirmLabel, destructive, loading, onConfirm, onClose, children, icon }: {
  visible: boolean; title: string; body?: string; confirmLabel?: string; destructive?: boolean; loading?: boolean;
  onConfirm?: () => void; onClose: () => void; children?: ReactNode; icon?: string;
}) {
  const { colors, reduceMotion } = useTheme();
  return (
    <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.center, { backgroundColor: colors.overlay }]}>
        <Animated.View entering={reduceMotion ? undefined : ZoomIn.duration(motion.standard)} accessibilityViewIsModal
          style={[styles.dialog, elevation.high, { backgroundColor: colors.surfaceRaised, shadowColor: colors.shadow }]}>
          {icon || destructive ? (
            <View style={[styles.dialogIcon, { backgroundColor: destructive ? colors.dangerSoft : colors.primarySoft }]}>
              <Icon name={icon ?? 'warning-outline'} size={24} color={destructive ? colors.danger : colors.primaryText} />
            </View>
          ) : null}
          <Text variant="headline">{title}</Text>
          {body ? <Text muted>{body}</Text> : null}
          {children}
          <Stack gap={space.xs} style={{ marginTop: space.xs }}>
            {onConfirm ? <Button label={confirmLabel ?? t('common.confirm')} variant={destructive ? 'danger' : 'primary'} loading={loading} onPress={onConfirm} /> : null}
            <Button label={t(onConfirm ? 'common.cancel' : 'common.close')} variant="tertiary" onPress={onClose} />
          </Stack>
        </Animated.View>
      </View>
    </Modal>
  );
}

export interface ToastOptions { message: string; tone?: 'info' | 'error' | 'success'; actionLabel?: string; onAction?: () => void }
const ToastContext = createContext<(options: ToastOptions) => void>(() => {});
export const useToast = () => useContext(ToastContext);

/** A toast without an action; a snackbar with one. Sits above the tab bar. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<(ToastOptions & { id: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const { colors, feedback, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const show = useCallback((next: ToastOptions) => {
    clearTimeout(timer.current);
    if (next.tone === 'error') feedback.warning();
    setToast({ ...next, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), next.actionLabel ? 6000 : 3500);
  }, [feedback]);
  const tone = toast?.tone ?? 'info';
  const icon = { info: 'information-circle', error: 'alert-circle', success: 'checkmark-circle' }[tone];
  const fg = { info: colors.info, error: colors.danger, success: colors.success }[tone];
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast ? (
        <Animated.View key={toast.id} entering={reduceMotion ? undefined : FadeInDown.springify().damping(20)} exiting={reduceMotion ? undefined : FadeOutDown.duration(motion.micro)} accessibilityLiveRegion="polite" accessibilityRole="alert"
          style={[styles.toast, elevation.high, { bottom: insets.bottom + 92, backgroundColor: colors.surfaceRaised, borderColor: colors.border, shadowColor: colors.shadow }]}>
          <Icon name={icon} color={fg} />
          <Text variant="small" weight="medium" style={styles.fill}>{toast.message}</Text>
          {toast.actionLabel ? <Button size="sm" label={toast.actionLabel} variant="tertiary" onPress={() => { setToast(null); toast.onAction?.(); }} /> : null}
        </Animated.View>
      ) : null}
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: space.xs, maxHeight: '88%' },
  handle: { width: 40, height: 5, borderRadius: 3, alignSelf: 'center', marginBottom: space.sm },
  sheetHeader: { paddingHorizontal: space.gutter, paddingBottom: space.sm, gap: space.sm },
  sheetBody: { paddingHorizontal: space.gutter, paddingBottom: space.md, gap: space.md },
  sheetFooter: { paddingHorizontal: space.gutter, paddingTop: space.xs },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  dialog: { width: '100%', maxWidth: 400, borderRadius: radius.xl, padding: space.lg, gap: space.sm },
  dialogIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', marginBottom: space.xxs },
  toast: { position: 'absolute', start: space.md, end: space.md, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth * 2, paddingVertical: space.sm, paddingHorizontal: space.md, flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
