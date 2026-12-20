import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Toast } from '@/components/feedback/Feedback';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface ToastOptions {
  variant?: 'success' | 'error' | 'info';
  actionLabel?: string;
  onAction?: () => void;
  durationMs?: number;
}

interface ToastContextValue {
  showToast: (message: string, options?: ToastOptions) => void;
  hideToast: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

interface ToastState {
  id: number;
  message: string;
  options: ToastOptions;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const hideToast = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const showToast = useCallback(
    (message: string, options: ToastOptions = {}) => {
      if (timer.current) clearTimeout(timer.current);
      const id = Date.now();
      setToast({ id, message, options });
      timer.current = setTimeout(() => setToast(null), options.durationMs ?? 2800);
    },
    [],
  );

  const value = useMemo(() => ({ showToast, hideToast }), [showToast, hideToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast ? (
        <View pointerEvents="box-none" style={[styles.overlay, { top: insets.top + 8 }]}>
          <Animated.View
            key={toast.id}
            entering={reducedMotion ? undefined : FadeInUp.duration(200)}
            exiting={reducedMotion ? undefined : FadeOutUp.duration(160)}
            style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}
          >
            <Toast
              message={toast.message}
              variant={toast.options.variant}
              actionLabel={toast.options.actionLabel}
              onAction={
                toast.options.onAction
                  ? () => {
                      toast.options.onAction?.();
                      hideToast();
                    }
                  : undefined
              }
              onDismiss={hideToast}
            />
          </Animated.View>
        </View>
      ) : null}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside ToastProvider');
  return context;
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 10000,
    elevation: 20,
  },
});
