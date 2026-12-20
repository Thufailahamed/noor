import Constants, { ExecutionEnvironment } from 'expo-constants';
import { AppState, Linking, Platform } from 'react-native';
import Purchases, { PACKAGE_TYPE, PURCHASES_ERROR_CODE, type CustomerInfo, type PurchasesPackage } from 'react-native-purchases';
import { create } from 'zustand';
import { authed } from './account';
import { useStore } from './store';

const ENTITLEMENT = 'noor_pro';
const key = Platform.select({
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
})?.trim();

export const billingSupported = Boolean(
  key && (__DEV__ || !key.startsWith('test_')) && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient,
);
export const billingTerms = process.env.EXPO_PUBLIC_BILLING_TERMS_URL?.trim() || Platform.select({
  ios: 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/',
  android: 'https://play.google.com/intl/en_us/about/play-terms/',
});
export const billingPrivacy = process.env.EXPO_PUBLIC_PRIVACY_URL?.trim();

type Account = NonNullable<ReturnType<typeof useStore.getState>['account']>;
type BillingResult = 'active' | 'syncPending' | 'pending' | 'missing' | 'cancelled';

const useBilling = create<{ account: Account | null; info: CustomerInfo | null }>(() => ({ account: null, info: null }));

function active(info: CustomerInfo | null) {
  return Boolean(info?.entitlements.active[ENTITLEMENT]);
}

export function usePremium() {
  const account = useStore((s) => s.account);
  return useBilling((s) => Boolean(account && s.account === account && active(s.info)));
}

/** Whether Premium is active, outside React. */
export function premiumActive() {
  const { account } = useStore.getState();
  const billing = useBilling.getState();
  return Boolean(account && billing.account === account && active(billing.info));
}

function shouldSuppressAds(account: Account | null, billing: ReturnType<typeof useBilling.getState>) {
  return billingSupported && Boolean(account && (billing.account !== account || active(billing.info)));
}

export function suppressSubscriptionAds() {
  return shouldSuppressAds(useStore.getState().account, useBilling.getState());
}

export function useSuppressSubscriptionAds() {
  const account = useStore((s) => s.account);
  return useBilling((s) => shouldSuppressAds(account, s));
}

async function authenticatedId(account: Account) {
  const response = await authed('GET', '/auth/me');
  if (!response.ok) throw new Error('Could not identify the account');
  const { user } = (await response.json()) as { user?: { id: string; email: string } };
  if (!user?.id || user.email !== account.email || (account.id && user.id !== account.id) ||
      useStore.getState().account !== account) {
    throw new Error('Account changed while loading billing');
  }
  return user.id;
}

let queue: Promise<unknown> = Promise.resolve();

function withCustomer<T>(work: (account: Account) => Promise<T>): Promise<T> {
  const requested = useStore.getState().account;
  const operation = queue.then(async () => {
    let account = useStore.getState().account;
    if (!billingSupported || !key || !requested || !account ||
        (requested.id ? requested.id !== account.id : requested.email !== account.email)) {
      throw new Error('Billing requires a signed-in account');
    }

    if (!account.id) {
      // Older installs persisted only the email. The authenticated account supplies its stable ID.
      account = { ...account, id: await authenticatedId(account) };
      useStore.setState({ account });
    }

    const id = account.id;
    if (!id) throw new Error('Billing requires an account ID');
    if (!(await Purchases.isConfigured())) {
      Purchases.configure({ apiKey: key, appUserID: id });
    } else if ((await Purchases.getAppUserID()) !== id) {
      await Purchases.logIn(id);
    }
    if (useStore.getState().account !== account) throw new Error('Account changed while loading billing');
    return work(account);
  });
  queue = operation.catch(() => {});
  return operation;
}

function remember(account: Account, info: CustomerInfo) {
  if (useStore.getState().account === account) useBilling.setState({ account, info });
}

async function syncAccess(account: Account, path: '/verify' | '/restore') {
  if (useStore.getState().account !== account) return false;
  try {
    const response = await authed('POST', `/subscriptions${path}`);
    if (!response.ok) return false;
    const { planIds } = (await response.json()) as { planIds: string[] };
    return planIds.some((id) => id === 'premium_month' || id === 'premium_year');
  } catch {
    return false;
  }
}

let lastSync: { account: Account; at: number } | undefined;

export function watchBilling() {
  if (!billingSupported) return;
  let refreshing = false;
  let refreshAgain = false;
  const refresh = () => {
    const account = useStore.getState().account;
    if (!account) {
      useBilling.setState({ account: null, info: null });
      return;
    }
    if (refreshing) {
      refreshAgain = true;
      return;
    }
    refreshing = true;
    void withCustomer(async (current) => {
      const info = await Purchases.getCustomerInfo();
      const previous = useBilling.getState();
      const lostAccess = previous.account === current && active(previous.info) && !active(info);
      remember(current, info);
      if (lostAccess || (active(info) && (lastSync?.account !== current || Date.now() - lastSync.at > 60_000))) {
        lastSync = { account: current, at: Date.now() };
        await syncAccess(current, '/verify');
      }
    }).catch(() => {
      if (useStore.getState().account === account && useBilling.getState().account !== account) {
        useBilling.setState({ account, info: null });
      }
    }).finally(() => {
      refreshing = false;
      if (refreshAgain) {
        refreshAgain = false;
        refresh();
      }
    });
  };

  refresh();
  const unsubscribe = useStore.subscribe((state, prev) => {
    if (state.account !== prev.account) refresh();
  });
  const listener = AppState.addEventListener('change', (state) => {
    if (state === 'active') refresh();
  });
  const timer = setInterval(() => {
    if (AppState.currentState === 'active' && useStore.getState().account) refresh();
  }, 5 * 60_000);
  return () => {
    unsubscribe();
    listener.remove();
    clearInterval(timer);
  };
}

export function loadPackages() {
  return withCustomer(async (account) => {
    const info = await Purchases.getCustomerInfo();
    remember(account, info);
    if (active(info)) return [];
    const [response, offerings] = await Promise.all([
      authed('GET', '/subscriptions/plans'),
      Purchases.getOfferings(),
    ]);
    if (!response.ok) throw new Error('Subscriptions are unavailable');
    const { purchasingAvailable } = (await response.json()) as { purchasingAvailable: boolean };
    if (!purchasingAvailable) throw new Error('Subscriptions are unavailable');
    return (offerings.current?.availablePackages ?? []).filter(
      (pkg) => pkg.packageType === PACKAGE_TYPE.MONTHLY || pkg.packageType === PACKAGE_TYPE.ANNUAL,
    );
  });
}

export function purchase(pkg: PurchasesPackage): Promise<BillingResult> {
  return withCustomer(async (account) => {
    try {
      await authenticatedId(account);
      await Purchases.invalidateCustomerInfoCache();
      const current = await Purchases.getCustomerInfo();
      if (active(current)) {
        remember(account, current);
        return await syncAccess(account, '/verify') ? 'active' : 'syncPending';
      }
      if (useStore.getState().account !== account) return 'cancelled';
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      remember(account, customerInfo);
      if (!active(customerInfo)) return 'pending';
      return await syncAccess(account, '/verify') ? 'active' : 'syncPending';
    } catch (error) {
      const failure = error as { code?: PURCHASES_ERROR_CODE; userCancelled?: boolean };
      if (failure.userCancelled || failure.code === PURCHASES_ERROR_CODE.PURCHASE_CANCELLED_ERROR) return 'cancelled';
      if (failure.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) return 'pending';
      throw error;
    }
  });
}

export function restore(): Promise<BillingResult> {
  return withCustomer(async (account) => {
    await authenticatedId(account);
    const info = await Purchases.restorePurchases();
    remember(account, info);
    const verified = await syncAccess(account, '/restore');
    if (verified) return 'active';
    return active(info) ? 'syncPending' : 'missing';
  });
}

export async function manageSubscription() {
  try {
    await withCustomer(async (account) => {
      const info = await Purchases.getCustomerInfo();
      remember(account, info);
      if (useStore.getState().account !== account) return;
      if (info.managementURL) await Linking.openURL(info.managementURL);
      else await Purchases.showManageSubscriptions();
    });
  } catch (error) {
    const url = Platform.select({
      ios: 'https://apps.apple.com/account/subscriptions',
      android: 'https://play.google.com/store/account/subscriptions',
    });
    if (!url) throw error;
    await Linking.openURL(url);
  }
}
