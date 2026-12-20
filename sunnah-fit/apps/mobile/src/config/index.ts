import { APP_CONFIG } from '@sunnahfit/config';

const env = process.env;
const isDevBuild = typeof __DEV__ !== 'undefined' ? __DEV__ : env.NODE_ENV !== 'production';

export const mobileConfig = {
  apiUrl: env.EXPO_PUBLIC_API_URL || APP_CONFIG.defaultApiUrl,
  demoMode: env.EXPO_PUBLIC_DEMO_MODE !== 'false',
  devToolsEnabled: isDevBuild && env.EXPO_PUBLIC_DEV_TOOLS !== 'false',
  appName: APP_CONFIG.name,
  company: APP_CONFIG.company,
  bundleIdentifier: APP_CONFIG.bundleIdentifier,
  supportEmail: APP_CONFIG.supportEmail,
  websiteUrl: APP_CONFIG.websiteUrl,
  googleClientId: env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '',
  googleIosClientId: env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || '',
  googleAndroidClientId: env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '',
} as const;

export const DEMO_USER_ID = 'local-demo-user';
export const DEMO_USER_EMAIL = 'demo@sunnahfit.local';
export const DEMO_USER_NAME = 'Thufail';
export const APP_TIMEZONE = 'UTC';
