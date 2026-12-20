import { Icon3D } from '../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { computeReadingProgress, computeStreakAndGoal } from '@noor/quran-content';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { Redirect, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useCallback, useMemo, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AccountError,
  GoogleError,
  connectGoogle,
  deleteAccount,
  deleteAccountWithGoogle,
  exportAccountData,
  signIn,
  signInWithGoogle,
  signOut,
  sync,
  useSyncStatus,
  type AccountFailure,
  type GoogleFailure,
} from '../src/account';
import { billingSupported, manageSubscription, usePremium } from '../src/billing';
import { JourneySky, JourneyStatusFade } from '../src/journey-ui';
import { paper } from '../src/reading-theme';
import { useToday } from '../src/life';
import { premiumOffered } from '../src/premium-prompt';
import type { StringKey } from '../src/i18n';
import { useStore, useT } from '../src/store';
import { API_URL } from '../src/translations';
import {
  PaletteContext,
  Card,
  T,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../src/ui';

type Failure = AccountFailure | GoogleFailure;

const ERRORS: Record<Failure, StringKey> = {
  not_configured: 'accountUnavailable',
  offline: 'accountOffline',
  wrong: 'accountWrong',
  taken: 'accountTaken',
  busy: 'accountBusy',
  invalid: 'accountInput',
  expired: 'accountExpired',
  failed: 'accountFailed',
  google_unavailable: 'googleUnavailable',
  google_invalid: 'googleFailed',
  google_email_in_use: 'googleEmailInUse',
  google_email_mismatch: 'googleEmailMismatch',
};

const DARK_INK = '#1A1307';
const APP_VERSION = Constants.expoConfig?.version ?? '';
const JOURNEY_BACKGROUND =
  'radial-gradient(circle at 100% 0%, rgba(229, 208, 172, 0.28) 0%, rgba(229, 208, 172, 0) 50%), linear-gradient(125deg, #0B3A2D 0%, #13634B 55%, #1C7A5C 100%)';

const nativeGoogle = Platform.OS === 'ios' || Platform.OS === 'android';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro bundles local assets through a static require.
const googleLogo = require('../assets/google-g.png');

function Field({
  label,
  icon,
  secureTextEntry,
  ...props
}: ComponentProps<typeof TextInput> & {
  label: string;
  icon: IconName;
}) {
  const p = usePalette();
  const t = useT();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const toggleLabel = t(revealed ? 'hidePassword' : 'showPassword');
  return (
    <View style={styles.fieldGroup}>
      <T variant="label">{label}</T>
      <View
        style={[styles.field, { borderColor: focused ? p.primary : p.border, backgroundColor: p.surfaceElevated }]}
      >
        <Ionicons name={icon} size={18} color={p.textSecondary} />
        <TextInput
          {...props}
          accessibilityLabel={label}
          autoCapitalize="none"
          autoCorrect={false}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          secureTextEntry={secureTextEntry && !revealed}
          placeholderTextColor={p.textSecondary}
          style={[styles.input, { color: p.text }]}
        />
        {secureTextEntry ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toggleLabel}
            onPress={() => setRevealed((value) => !value)}
            style={styles.visibility}
          >
            <Ionicons name={revealed ? 'eye-off-outline' : 'eye-outline'} size={19} color={p.textSecondary} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Action({
  label,
  onPress,
  icon,
  tone = 'primary',
  disabled = false,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  icon?: IconName;
  tone?: 'primary' | 'quiet' | 'danger' | 'google';
  disabled?: boolean;
  busy?: boolean;
}) {
  const p = usePalette();
  const google = tone === 'google';
  const solid = tone === 'primary';
  const color = google ? '#1F1F1F' : solid ? p.onPrimary : tone === 'danger' ? '#FFB4A9' : p.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      accessibilityLabel={label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.action,
        {
          backgroundColor: google ? '#FFFFFF' : solid ? p.primary : 'transparent',
          borderColor: google ? '#747775' : solid ? p.primary : p.border,
          opacity: pressed || (disabled && !busy) ? 0.65 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} />
      ) : google ? (
        <Image source={googleLogo} style={styles.googleIcon} resizeMode="contain" />
      ) : icon ? (
        <Ionicons name={icon} size={18} color={color} />
      ) : null}
      {google ? (
        <Text style={[styles.googleText, { color }]}>{label}</Text>
      ) : (
        <T variant="label" color={color} style={styles.actionText}>
          {label}
        </T>
      )}
    </Pressable>
  );
}

export default function Account() {
  const { from } = useLocalSearchParams<{ from?: string }>();
  const onboarding = from === 'onboarding';
  const loginOnly = onboarding || from === 'subscription';
  const t = useT();
  const palette = usePalette();
  const p = loginOnly ? paper : palette;
  const insets = useSafeAreaInsets();
  const account = useStore((s) => s.account);
  const lastSync = useStore((s) => s.lastSync);
  const language = useStore((s) => s.language);
  const { running, failure: syncFailure } = useSyncStatus();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState<'email' | 'google' | 'connect' | 'signout' | 'delete' | 'export' | null>(null);
  const pending = useRef(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const locked = busy !== null;
  const registering = mode === 'register';
  const googleOnly = account?.passwordEnabled === false;
  const premium = usePremium();
  const streaksEnabled = useStore((s) => s.streaksEnabled);
  const dailyActivity = useStore((s) => s.dailyActivity);
  const dailyTarget = useStore((s) => s.dailyTarget);
  const readAyahs = useStore((s) => s.readAyahs);
  const plans = useStore((s) => s.plans);
  const audioSeconds = useStore((s) => s.totalAudioSeconds);
  const reflectionCount = useStore((s) => s.reflections.length);
  const today = useToday();
  const stats = useMemo(() => {
    const reading = computeReadingProgress(readAyahs);
    return {
      streak: computeStreakAndGoal(dailyActivity, dailyTarget, today).currentStreak,
      ayahs: reading.readAyahs,
      surahsDone: reading.surahsCompleted,
      khatams: plans.filter((plan) => plan.completedDay).length,
      minutes: Math.floor(audioSeconds / 60),
      reflections: reflectionCount,
    };
  }, [readAyahs, dailyActivity, dailyTarget, today, plans, audioSeconds, reflectionCount]);

  const run = async (operation: NonNullable<typeof busy>, task: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(operation);
    setFailure(null);
    try {
      await task();
      if (
        operation === 'email' ||
        operation === 'signout' ||
        (operation === 'delete' && !useStore.getState().account)
      ) {
        setPassword('');
        setDeleting(false);
      }
    } catch (error) {
      if (operation === 'export') Alert.alert(t('exportFailed'));
      else setFailure(error instanceof AccountError || error instanceof GoogleError ? error.reason : 'failed');
    } finally {
      pending.current = false;
      setBusy(null);
    }
  };

  const submit = (secret = password) => {
    if (pending.current) return;
    const address = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(address) || !secret || (registering && secret.length < 10)) {
      setFailure('invalid');
      return;
    }
    void run('email', () => signIn(mode, address, secret));
  };

  const switchMode = (next: typeof mode) => {
    if (next === mode || pending.current) return;
    setMode(next);
    setPassword('');
    setFailure(null);
  };

  const confirmDeletion = () => {
    if (!googleOnly && !password) {
      setFailure('wrong');
      return;
    }
    Alert.alert(t('deleteAccount'), account?.email, [
      { text: t('hifzCancel'), style: 'cancel' },
      {
        text: t('deleteAccount'),
        style: 'destructive',
        onPress: () => void run('delete', googleOnly ? deleteAccountWithGoogle : () => deleteAccount(password)),
      },
    ]);
  };

  const downloadData = () =>
    run('export', async () => {
      const data = await exportAccountData();
      const file = new File(Paths.cache, `noor-data-${new Date().toISOString().slice(0, 10)}.json`);
      await file.write(JSON.stringify(data, null, 2));
      if (!(await Sharing.isAvailableAsync())) throw new Error('share unavailable');
      await Sharing.shareAsync(file.uri, { mimeType: 'application/json', UTI: 'public.json' });
    });

  const shown = failure ?? syncFailure;
  const alert = shown ? (
    <View style={[styles.alert, { backgroundColor: p.surfaceMuted }]}>
      <Ionicons name="alert-circle-outline" size={18} color={p.text} />
      <T variant="caption" accessibilityRole="alert" style={styles.flex}>
        {t(ERRORS[shown])}
      </T>
    </View>
  ) : null;
  const syncStatus = running
    ? t('syncing')
    : lastSync
      ? `${t('lastSynced')} · ${new Date(lastSync).toLocaleString(language)}`
      : t('neverSynced');

  const isRTL = language === 'ar';
  const name = account ? displayName(account.email) : t('profileGuest');
  const initial = account ? name.charAt(0).toUpperCase() : '';
  const number = (n: number) => n.toLocaleString(language);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/home'));
  const openPremium = () => router.push('/subscription');

  const leaveLogin = useCallback(() => {
    if (pending.current) return;
    if (onboarding || !router.canGoBack()) router.replace('/home');
    else router.back();
  }, [onboarding]);
  useFocusEffect(
    useCallback(() => {
      if (!loginOnly) return;
      const listener = BackHandler.addEventListener('hardwareBackPress', () => {
        leaveLogin();
        return true;
      });
      return () => listener.remove();
    }, [leaveLogin, loginOnly]),
  );

  const signInCard = (
    <View style={styles.card}>
      {!loginOnly && (
        <View style={styles.inline}>
          <View style={[styles.rowIcon, { backgroundColor: p.surfaceMuted }]}>
            <Ionicons name="cloud-upload-outline" size={19} color={p.primary} />
          </View>
          <View style={styles.flex}>
            <T variant="title" accessibilityRole="header">
              {t('profileSignInTitle')}
            </T>
            <T variant="caption" secondary>
              {t('accountSubtitle')}
            </T>
          </View>
        </View>
      )}
      <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: p.surfaceMuted }]}>
        {(['login', 'register'] as const).map((item) => {
          const selected = item === mode;
          return (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected, disabled: locked }}
              disabled={locked}
              onPress={() => switchMode(item)}
              style={[
                styles.tab,
                { backgroundColor: selected ? (loginOnly ? p.primary : p.surface) : 'transparent' },
              ]}
            >
              <T
                variant="label"
                color={selected && loginOnly ? paper.onPrimary : undefined}
                secondary={!selected}
                style={styles.actionText}
              >
                {t(item === 'login' ? 'signIn' : 'createAccount')}
              </T>
            </Pressable>
          );
        })}
      </View>

      {nativeGoogle ? (
        <>
          <Action
            label={t('continueWithGoogle')}
            tone="google"
            disabled={locked}
            busy={busy === 'google'}
            onPress={() => void run('google', signInWithGoogle)}
          />
          <View style={styles.inline}>
            <View style={[styles.rule, { backgroundColor: p.border }]} />
            <T variant="caption" secondary>
              {t('orWithEmail')}
            </T>
            <View style={[styles.rule, { backgroundColor: p.border }]} />
          </View>
        </>
      ) : null}
      <Field
        label={t('email')}
        icon="mail-outline"
        defaultValue={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoComplete="email"
        editable={!locked}
      />
      <Field
        key={mode}
        label={t('password')}
        icon="lock-closed-outline"
        onChangeText={setPassword}
        secureTextEntry
        autoComplete={registering ? 'new-password' : 'current-password'}
        onSubmitEditing={(e) => submit(e.nativeEvent.text)}
        editable={!locked}
      />
      {registering ? (
        <T variant="caption" secondary>
          {t('passwordRule')}
        </T>
      ) : null}
      {alert}
      <Action
        icon={loginOnly ? (isRTL ? 'arrow-back' : 'arrow-forward') : undefined}
        label={t(registering ? 'createAccount' : 'signIn')}
        disabled={locked}
        busy={busy === 'email'}
        onPress={() => submit()}
      />
      {!loginOnly && (
        <T variant="caption" secondary>
          {t('accountNoReset')}
        </T>
      )}
    </View>
  );

  if (loginOnly) {
    if (account) {
      if (onboarding && (premium || !premiumOffered)) return <Redirect href="/home" />;
      return <Redirect href={onboarding ? '/subscription?from=onboarding' : '/subscription'} />;
    }
    return (
      <PaletteContext.Provider value={paper}>
        <View style={{ flex: 1, backgroundColor: paper.background, direction: isRTL ? 'rtl' : 'ltr' }}>
          <ScrollView
            automaticallyAdjustKeyboardInsets
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            contentInsetAdjustmentBehavior="never"
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: insets.bottom + 14 }}
          >
            <View style={[styles.loginSky, { paddingTop: insets.top + 12 }]}>
              <JourneySky />
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundImage:
                      'radial-gradient(ellipse at 50% 47%, #061F24DF 0%, #061F24AA 40%, #061F2400 66%)',
                  },
                ]}
              />
              <View style={styles.loginMark}>
                <View style={styles.loginLine} />
                <Icon3D icon="book" color="#FFE2A8" size={46} />
                <View style={styles.loginLine} />
              </View>
              <T accessibilityRole="header" style={styles.loginTitle} color="#FFF9E9">
                {t(registering ? 'loginCreate' : 'loginTitle')}
              </T>
              <T style={styles.loginSubtitle} color="#E6F2E9">
                {t('loginSync')}
              </T>
            </View>
            <View style={styles.loginBody}>
              <View style={styles.loginCard}>{signInCard}</View>
              <Pressable
                accessibilityRole="button"
                disabled={locked}
                onPress={leaveLogin}
                style={({ pressed }) => [styles.guest, (locked || pressed) && styles.pressed]}
              >
                <T variant="label" color={paper.primary}>
                  {t(onboarding ? 'loginGuest' : 'back')}
                </T>
                <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} color={paper.primary} size={16} />
              </Pressable>
              <T variant="caption" secondary style={styles.actionText}>
                {t('accountNoReset')}
              </T>
            </View>
          </ScrollView>
          <JourneyStatusFade />
        </View>
      </PaletteContext.Provider>
    );
  }

  return (
    <ScrollView
      style={{ backgroundColor: p.background }}
      contentContainerStyle={[styles.screen, { paddingBottom: insets.bottom + spacing.xl }]}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
    >
      {/* Hero: emerald backdrop with the avatar, name and status. */}
      <View
        style={[
          styles.hero,
          { paddingTop: insets.top + spacing.sm, backgroundColor: p.heroFrom, backgroundImage: heroBackground(p) },
        ]}
      >
        <View pointerEvents="none" style={styles.heroRing} />
        <View pointerEvents="none" style={[styles.heroRing, styles.heroRingInner]} />
        <View pointerEvents="none" style={[styles.heroRing, styles.heroRingLeft]} />

        <View style={styles.topBar}>
          <HeroButton icon={isRTL ? 'arrow-forward' : 'arrow-back'} label={t('back')} onPress={goBack} />
          <HeroButton icon="settings-outline" label={t('settings')} onPress={() => router.push('/settings')} />
        </View>

        <View style={styles.avatarWrap}>
          <View
            style={[
              styles.avatarRing,
              {
                backgroundImage: premium
                  ? goldBackground
                  : `linear-gradient(140deg, ${p.accentSoft}55, #FFFFFF18)`,
              },
            ]}
          >
            <View style={[styles.avatar, { backgroundColor: p.heroTo }]}>
              {account ? (
                <Text style={[styles.avatarInitial, { color: p.accentSoft }]}>{initial}</Text>
              ) : (
                <Icon3D icon="person" size={84} color={p.accentSoft} />
              )}
            </View>
          </View>
          {premium ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profileMyPremium')}
              onPress={openPremium}
              style={({ pressed }) => [
                styles.badge,
                { backgroundImage: goldBackground, backgroundColor: '#C69C58' },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="diamond" size={12} color={DARK_INK} />
              <T variant="caption" color={DARK_INK} style={styles.badgeText}>
                {t('profilePremium')}
              </T>
            </Pressable>
          ) : premiumOffered ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('profileGoPremium')}
              onPress={openPremium}
              style={({ pressed }) => [
                styles.badge,
                { backgroundImage: goldBackground, backgroundColor: '#C69C58' },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="sparkles" size={12} color={DARK_INK} />
              <T variant="caption" color={DARK_INK} style={styles.badgeText}>
                {t('profileGoPremium')}
              </T>
            </Pressable>
          ) : null}
        </View>

        <T
          variant="display"
          accessibilityRole="header"
          color={p.onHero}
          style={[
            styles.center,
            !isRTL && { fontFamily: 'CormorantGaramond_700Bold', fontSize: 38, lineHeight: 42 },
          ]}
          numberOfLines={1}
        >
          {name}
        </T>
        <T variant="caption" color={p.onHeroSecondary} style={styles.center} numberOfLines={1}>
          {account ? account.email : t('profileGuestBody')}
        </T>

        {account && API_URL ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('syncNow')}
            accessibilityState={{ disabled: locked || running, busy: running }}
            disabled={locked || running}
            onPress={() => void sync().catch(() => {})}
            style={({ pressed }) => [styles.syncPill, pressed && styles.pressed]}
          >
            {running ? (
              <ActivityIndicator size="small" color={p.accentSoft} />
            ) : (
              <Ionicons name="sync-outline" size={15} color={p.accentSoft} />
            )}
            <T
              variant="caption"
              color={p.onHero}
              accessibilityLiveRegion="polite"
              numberOfLines={1}
              style={styles.flexShrink}
            >
              {syncStatus}
            </T>
          </Pressable>
        ) : null}
      </View>

      {/* Journey: the headline figures, then a second strip. */}
      <View style={styles.section}>
        <T variant="headline" accessibilityRole="header">
          {t('profileJourney')}
        </T>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profileViewProgress')}
          onPress={() => router.push('/progress')}
          style={({ pressed }) => [
            styles.journey,
            { backgroundColor: p.heroTo, backgroundImage: JOURNEY_BACKGROUND, boxShadow: softShadow(p) },
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.journeyGlow} pointerEvents="none" />
          <View style={styles.statsRow}>
            {streaksEnabled ? (
              <BigStat
                icon="flame"
                tint="#F5B94A"
                value={number(stats.streak)}
                label={t('progressCurrentStreak')}
              />
            ) : (
              <BigStat
                icon="book"
                tint="#F5B94A"
                value={number(stats.surahsDone)}
                label={t('profileSurahsDone')}
              />
            )}
            <View style={styles.statDivider} />
            <BigStat
              icon="sparkles"
              tint={p.accentSoft}
              value={number(stats.ayahs)}
              label={t('profileAyahsRead')}
            />
          </View>
          <View style={styles.journeyFoot}>
            <T variant="caption" color="#FFFFFFCC" style={styles.flex} numberOfLines={1}>
              {t('profileJourneyNote')}
            </T>
            <View style={styles.journeyCta}>
              <T variant="caption" color={DARK_INK} style={styles.badgeText}>
                {t('profileViewProgress')}
              </T>
              <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={14} color={DARK_INK} />
            </View>
          </View>
        </Pressable>

        <View
          style={[styles.strip, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}
        >
          <MiniStat icon="ribbon-outline" value={number(stats.khatams)} label={t('profileKhatams')} />
          <View style={[styles.stripDivider, { backgroundColor: p.border }]} />
          <MiniStat icon="headset-outline" value={number(stats.minutes)} label={t('profileListened')} />
          <View style={[styles.stripDivider, { backgroundColor: p.border }]} />
          <MiniStat icon="create-outline" value={number(stats.reflections)} label={t('reflections')} />
        </View>
      </View>

      {!API_URL ? (
        <Card>
          <T secondary>{t('accountUnavailable')}</T>
        </Card>
      ) : account ? null : (
        <Card style={styles.card}>{signInCard}</Card>
      )}

      {/* Shortcuts and account actions, as one grouped list. */}
      <View style={styles.section}>
        <T variant="headline" accessibilityRole="header">
          {t('profileMore')}
        </T>
        <View
          style={[styles.menu, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}
        >
          {premiumOffered ? (
            <MenuRow
              icon="diamond-outline"
              tint={p.accent}
              title={t('profileMyPremium')}
              detail={premium ? t('subscriptionActive') : t('profileGoPremium')}
              onPress={openPremium}
            />
          ) : null}
          <MenuRow
            icon="stats-chart-outline"
            title={t('progress')}
            detail={t('progressStatsBody')}
            onPress={() => router.push('/progress')}
          />
          <MenuRow
            icon="settings-outline"
            title={t('settings')}
            detail={t('settingsSubtitle')}
            onPress={() => router.push('/settings')}
          />
          {account && nativeGoogle ? (
            account.googleConnected ? (
              <MenuRow
                icon="logo-google"
                title={t('googleAccount')}
                detail={t('googleConnected')}
                trailing="check"
              />
            ) : (
              <MenuRow
                icon="logo-google"
                title={t('googleConnect')}
                detail={t('googleConnectHint')}
                busy={busy === 'connect'}
                disabled={locked}
                onPress={() => void run('connect', connectGoogle)}
              />
            )
          ) : null}
          {account ? (
            <>
              <MenuRow
                icon="download-outline"
                title={t('exportData')}
                detail={t('exportDataDetail')}
                busy={busy === 'export'}
                disabled={locked}
                onPress={() => void downloadData().catch(() => undefined)}
              />
              <MenuRow
                icon="log-out-outline"
                title={t('signOut')}
                detail={t('signOutNote')}
                busy={busy === 'signout'}
                disabled={locked}
                onPress={() => void run('signout', signOut)}
                last
              />
            </>
          ) : (
            <MenuRow icon="cloud-outline" title={t('accountSyncTitle')} detail={t('accountScope')} last />
          )}
        </View>
        {account && !deleting ? alert : null}
      </View>

      {account ? (
        deleting ? (
          <Card style={styles.card}>
            <T variant="title" accessibilityRole="header">
              {t('deleteAccount')}
            </T>
            <T variant="caption" secondary>
              {t(googleOnly ? 'deleteGoogleBody' : 'deleteAccountBody')}
            </T>
            {billingSupported ? (
              <>
                <T variant="caption">{t('subscriptionBeforeDeletion')}</T>
                <Action
                  tone="quiet"
                  label={t('subscriptionManage')}
                  onPress={() => void manageSubscription().catch(() => Alert.alert(t('subscriptionFailed')))}
                />
              </>
            ) : null}
            {googleOnly ? null : (
              <Field
                label={t('password')}
                icon="lock-closed-outline"
                onChangeText={setPassword}
                secureTextEntry
                textContentType="password"
                editable={!locked}
              />
            )}
            {alert}
            <Action
              label={t(googleOnly ? 'confirmGoogleDeletion' : 'deleteAccount')}
              icon="trash-outline"
              tone="danger"
              disabled={locked}
              busy={busy === 'delete'}
              onPress={confirmDeletion}
            />
            <Action
              tone="quiet"
              label={t('hifzCancel')}
              disabled={locked}
              onPress={() => {
                setDeleting(false);
                setPassword('');
                setFailure(null);
              }}
            />
          </Card>
        ) : (
          <Action
            tone="danger"
            icon="trash-outline"
            label={t('deleteAccount')}
            disabled={locked}
            onPress={() => {
              setDeleting(true);
              setPassword('');
              setFailure(null);
            }}
          />
        )
      ) : null}

      <View style={styles.footer}>
        <T variant="eyebrow" color={p.accent} style={styles.footerBrand}>
          NOOR
        </T>
        <T variant="caption" secondary>{`${t('profileVersion')} ${APP_VERSION}`}</T>
      </View>
    </ScrollView>
  );
}

/** "thufail.ahamed@…" reads as "Thufail Ahamed". */
function displayName(email: string) {
  const local = email.split('@')[0] ?? email;
  const words = local
    .split(/[._\-+]+/)
    .filter(Boolean)
    .map((w) => w.replace(/\d+$/, ''))
    .filter(Boolean);
  if (!words.length) return local;
  return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

function HeroButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.heroButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={21} color="#FFFFFF" />
    </Pressable>
  );
}

function BigStat({ icon, tint, value, label }: { icon: IconName; tint: string; value: string; label: string }) {
  return (
    <View style={styles.bigStat}>
      <View style={[styles.bigStatIcon, { backgroundColor: `${tint}26`, borderColor: `${tint}55` }]}>
        <Ionicons name={icon} size={20} color={tint} />
      </View>
      <View style={styles.flexShrink}>
        <T variant="caption" color="#FFFFFFB3" numberOfLines={1}>
          {label}
        </T>
        <Text style={styles.bigStatValue} numberOfLines={1} adjustsFontSizeToFit>
          {value}
        </Text>
      </View>
    </View>
  );
}

function MiniStat({ icon, value, label }: { icon: IconName; value: string; label: string }) {
  const p = usePalette();
  return (
    <View style={styles.miniStat}>
      <Icon3D icon={icon} size={30} color={p.accent} />
      <Text style={[styles.miniStatValue, { color: p.text }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <T variant="caption" secondary numberOfLines={2} style={styles.center}>
        {label}
      </T>
    </View>
  );
}

function MenuRow({
  icon,
  title,
  detail,
  onPress,
  tint,
  busy,
  disabled,
  trailing = 'chevron',
  last,
}: {
  icon: IconName;
  title: string;
  detail?: string;
  onPress?: () => void;
  tint?: string;
  busy?: boolean;
  disabled?: boolean;
  trailing?: 'chevron' | 'check';
  last?: boolean;
}) {
  const p = usePalette();
  const isRTL = useStore((s) => s.language) === 'ar';
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ disabled, busy }}
      accessibilityLabel={title}
      accessibilityHint={detail}
      disabled={!onPress || disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border },
        pressed && { backgroundColor: p.surfaceMuted },
      ]}
    >
      <View style={[styles.rowIcon, { backgroundColor: p.surfaceMuted }]}>
        <Icon3D icon={icon} size={32} color={tint ?? p.primary} />
      </View>
      <View style={styles.flex}>
        <T variant="label" numberOfLines={1}>
          {title}
        </T>
        {detail ? (
          <T variant="caption" secondary numberOfLines={2}>
            {detail}
          </T>
        ) : null}
      </View>
      {busy ? (
        <ActivityIndicator color={p.textSecondary} />
      ) : trailing === 'check' ? (
        <Ionicons name="checkmark-circle" size={20} color={p.primary} />
      ) : onPress ? (
        <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={18} color={p.textSecondary} />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { alignSelf: 'center', width: '100%', maxWidth: 536, paddingHorizontal: spacing.md, gap: spacing.lg },
  hero: {
    overflow: 'hidden',
    marginHorizontal: -spacing.md,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.lg,
    borderBottomLeftRadius: radius.xl,
    borderBottomRightRadius: radius.xl,
    alignItems: 'center',
    gap: 6,
  },
  heroRing: {
    position: 'absolute',
    end: -70,
    top: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    borderWidth: 1,
    borderColor: '#E5D0AC26',
  },
  heroRingInner: { end: -14, top: -40, width: 180, height: 180, borderRadius: 90 },
  heroRingLeft: { end: undefined, start: -90, top: 150, width: 220, height: 220, borderRadius: 110 },
  topBar: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  heroButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#FFFFFF1F',
  },
  avatarWrap: { alignItems: 'center', marginBottom: spacing.sm },
  avatarRing: {
    width: 118,
    height: 118,
    borderRadius: 59,
    padding: 4,
    boxShadow: '0px 14px 34px rgba(0, 0, 0, 0.35)',
  },
  avatar: {
    flex: 1,
    borderRadius: 55,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#0A3127',
  },
  avatarInitial: { fontFamily: fonts.displayBold, fontSize: 46, lineHeight: 54 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: -16,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: '#0E3E31',
    boxShadow: '0px 8px 18px rgba(193, 154, 89, 0.4)',
  },
  badgeText: { fontFamily: fonts.extrabold },
  center: { textAlign: 'center' },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.sm,
    maxWidth: '100%',
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: '#FFFFFF14',
    borderWidth: 1,
    borderColor: '#FFFFFF24',
  },
  section: { gap: 12 },
  journey: {
    overflow: 'hidden',
    borderRadius: radius.lg,
    padding: 18,
    gap: 18,
    borderWidth: 1,
    borderColor: '#FFFFFF1A',
  },
  journeyGlow: {
    position: 'absolute',
    end: -60,
    top: -60,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: '#E5D0AC1F',
  },
  statsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  statDivider: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch', backgroundColor: '#FFFFFF33' },
  bigStat: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bigStatIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bigStatValue: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 32,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  journeyFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#FFFFFF2E',
  },
  journeyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: '#C69C58',
    backgroundImage: goldBackground,
  },
  strip: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  stripDivider: { width: StyleSheet.hairlineWidth },
  miniStat: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: 4 },
  miniStatValue: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
    marginTop: 4,
  },
  menu: { borderRadius: radius.lg, borderWidth: 1, overflow: 'hidden' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    minHeight: 64,
  },
  rowIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  footer: { alignItems: 'center', gap: 2, paddingTop: spacing.sm },
  footerBrand: { letterSpacing: 4 },
  pressed: { opacity: 0.82, transform: [{ scale: 0.985 }] },
  loginSky: {
    backgroundColor: '#061F24',
    alignItems: 'center',
    paddingBottom: 105,
    gap: 6,
    paddingHorizontal: 22,
  },
  loginMark: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  loginLine: { width: 34, height: 1, backgroundColor: '#FFE2A888' },
  loginTitle: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 36, lineHeight: 43, textAlign: 'center' },
  loginSubtitle: { textAlign: 'center', maxWidth: 280, fontSize: 15, lineHeight: 21 },
  loginBody: { width: '100%', maxWidth: 510, alignSelf: 'center', paddingHorizontal: 18, marginTop: -40, gap: 8 },
  loginCard: {
    padding: 18,
    borderRadius: 28,
    backgroundColor: paper.surface,
    borderWidth: 1,
    borderColor: paper.border,
    boxShadow: '0px 10px 25px rgba(78,53,16,0.1)',
  },
  guest: { minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  card: { gap: 12 },
  flex: { flex: 1 },
  flexShrink: { flexShrink: 1 },
  fieldGroup: { gap: 5 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    paddingStart: 13,
    paddingEnd: 4,
    gap: 10,
  },
  input: { flex: 1, fontFamily: fonts.medium, fontSize: 16, paddingVertical: 11, paddingEnd: 8, minHeight: 48 },
  visibility: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  action: {
    minHeight: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 12,
  },
  actionText: { textAlign: 'center', flexShrink: 1 },
  googleIcon: { width: 18, height: 18 },
  googleText: { fontSize: 14, fontWeight: '500', textAlign: 'center', flexShrink: 1 },
  tabs: { flexDirection: 'row', borderRadius: radius.md, padding: 4, gap: 4 },
  tab: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rule: { flex: 1, height: StyleSheet.hairlineWidth },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: radius.sm, padding: 10 },
});
