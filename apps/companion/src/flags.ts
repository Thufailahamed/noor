/** Build-time switches. */
/** NOOR Companion ships without ads; set EXPO_PUBLIC_ADS=1 to turn the inherited AdMob slots back on. */
export const ADS_ENABLED = process.env.EXPO_PUBLIC_ADS === '1';
/** The API still returns Google sign-in to the original app's scheme, so it stays hidden until that is configurable. */
export const GOOGLE_SIGNIN_ENABLED = process.env.EXPO_PUBLIC_GOOGLE_SIGNIN === '1';
