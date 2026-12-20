import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Laptop,
  LogOut,
  RefreshCw,
  Smartphone,
  Tablet,
  type LucideIcon,
} from 'lucide-react-native';
import { ApiClientError, type AccountSessionInfo } from '@sunnahfit/api-client';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { useTranslation } from '@/hooks/useTranslation';
import { apiClient } from '@/services/api';
import { signOutAllDevices } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { AlertDialog } from '@/components/feedback/Modals';
import { ErrorState, SkeletonLoader } from '@/components/feedback';

function iconForSession(session: AccountSessionInfo): LucideIcon {
  if (session.deviceType === 'tablet') return Tablet;
  if (session.deviceType === 'desktop') return Laptop;
  return Smartphone;
}

function platformLabel(platform: string): string {
  switch (platform) {
    case 'ios':
      return 'iOS';
    case 'android':
      return 'Android';
    case 'web':
      return 'Web';
    default:
      return 'Unknown platform';
  }
}

function relativeTime(iso: string): string {
  const then = Date.parse(iso);
  if (!Number.isFinite(then)) return iso;
  const seconds = Math.max(0, Math.round((Date.now() - then) / 1000));
  if (seconds < 60) return 'Just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)} h ago`;
  if (seconds < 7 * 86_400) return `${Math.floor(seconds / 86_400)} d ago`;
  try {
    return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(then));
  } catch {
    return iso;
  }
}

export default function ActiveSessionsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const { localeTag } = useTranslation();
  const auth = useAppStore((state) => state.auth);
  const [sessions, setSessions] = useState<AccountSessionInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [signOutAllVisible, setSignOutAllVisible] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<AccountSessionInfo | null>(null);

  const isRemoteAccount = auth.mode === 'account' && !auth.isDemo;

  const load = useCallback(async () => {
    if (!isRemoteAccount) {
      setSessions([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.account.sessions();
      setSessions(result);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Could not load active sessions.');
    } finally {
      setLoading(false);
    }
  }, [isRemoteAccount]);

  useEffect(() => {
    void load();
  }, [load]);

  const revoke = async (target: AccountSessionInfo) => {
    setRevokeTarget(null);
    setRevokingId(target.id);
    try {
      await apiClient.account.revokeSession(target.id);
      setSessions((current) => current.filter((item) => item.id !== target.id));
      haptics.success();
      toast.showToast('Session revoked', { variant: 'success' });
    } catch (err) {
      haptics.error();
      toast.showToast(err instanceof ApiClientError ? err.message : 'Could not revoke that session.', { variant: 'error' });
    } finally {
      setRevokingId(null);
    }
  };

  const signOutEverywhere = async () => {
    setSignOutAllVisible(false);
    setSigningOutAll(true);
    const result = await signOutAllDevices();
    setSigningOutAll(false);
    if (result.ok) {
      haptics.success();
      toast.showToast(result.message ?? 'Signed out of all devices.', { variant: 'success' });
      router.replace('/(auth)/sign-in');
    } else {
      haptics.error();
      toast.showToast(result.message ?? 'Could not sign out of all devices.', { variant: 'error' });
    }
  };

  return (
    <AppScreen scroll>
      <AppHeader
        back
        title="Active sessions"
        subtitle="Devices signed in to your account"
        right={
          isRemoteAccount ? (
            <AppButton label="Refresh" icon={RefreshCw} size="sm" variant="ghost" onPress={() => void load()} />
          ) : undefined
        }
      />

      {!isRemoteAccount ? (
        <AppCard variant="default" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="cardTitle" weight="bold">
            {auth.mode === 'guest' ? 'Guest session stays on this device' : 'Local demonstration session'}
          </AppText>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2] }}>
            {auth.mode === 'guest'
              ? 'Guests have no server account or remote sessions. Creating an account enables secure multi-device session management and revocation.'
              : 'Demo sessions live on this development device. Account sessions appear here for real email, Google or Apple accounts.'}
          </AppText>
        </AppCard>
      ) : loading ? (
        <View style={{ gap: spacing[3] }}>
          <SkeletonLoader height={112} radius={20} />
          <SkeletonLoader height={112} radius={20} />
        </View>
      ) : error ? (
        <ErrorState title="Sessions couldn’t load" body={error} onRetry={() => void load()} />
      ) : (
        <>
          <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
            {sessions.map((session) => {
              const Icon = iconForSession(session);
              return (
                <AppCard key={session.id} variant="default" padding={spacing[4]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                    <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: session.isCurrent ? colors.primarySoft : colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
                      <AppIcon icon={Icon} size={21} color={session.isCurrent ? colors.primaryDark : colors.textSecondary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
                          {session.deviceName || 'Unnamed device'}
                        </AppText>
                        {session.isCurrent ? <Badge label="This device" tone="primary" /> : null}
                      </View>
                      <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
                        {platformLabel(session.platform)} · {session.deviceType}
                      </AppText>
                      <AppText variant="caption" tone="muted" style={{ marginTop: 2 }}>
                        Last active {relativeTime(session.lastActiveAt)} · signed in {relativeTime(session.createdAt)}
                      </AppText>
                    </View>
                  </View>
                  {!session.isCurrent ? (
                    <AppButton
                      label="Revoke session"
                      size="sm"
                      variant="secondary"
                      loading={revokingId === session.id}
                      onPress={() => setRevokeTarget(session)}
                      style={{ marginTop: spacing[3] }}
                    />
                  ) : null}
                </AppCard>
              );
            })}
          </View>

          <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
            <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16, marginBottom: spacing[2] }}>
              Sign out everywhere
            </AppText>
            <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[4] }}>
              Revokes every active session, including this device. You will need to sign in again.
            </AppText>
            <AppButton
              label="Sign out all devices"
              icon={LogOut}
              variant="secondary"
              loading={signingOutAll}
              onPress={() => setSignOutAllVisible(true)}
            />
          </AppCard>
        </>
      )}

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          Sessions show limited device details you can recognise (device type, platform and last activity). We do not use invasive device fingerprinting, and session tokens stay only in OS secure storage and are never shown here. Locale: {localeTag}.
        </AppText>
      </AppCard>

      <AlertDialog
        visible={Boolean(revokeTarget)}
        title="Revoke this session?"
        message={
          revokeTarget
            ? `${revokeTarget.deviceName || 'This device'} will be signed out immediately and will need to sign in again.`
            : ''
        }
        confirmLabel="Revoke session"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => revokeTarget && void revoke(revokeTarget)}
        onCancel={() => setRevokeTarget(null)}
      />
      <AlertDialog
        visible={signOutAllVisible}
        title="Sign out of all devices?"
        message="Every active session, including this device, will be revoked."
        confirmLabel="Sign out everywhere"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void signOutEverywhere()}
        onCancel={() => setSignOutAllVisible(false)}
      />
    </AppScreen>
  );
}
