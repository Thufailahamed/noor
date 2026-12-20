/* global module, process */
// Adds the AdMob app ids from the environment to app.json. Google's sample ids are used until real ones are set,
// so a build never carries a real id by accident, and never fails for lack of one.
const SAMPLE_IOS = 'ca-app-pub-3940256099942544~1458002511';
const SAMPLE_ANDROID = 'ca-app-pub-3940256099942544~3347511713';

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    './plugins/with-subscription-billing',
    'expo-video',
    [
      'react-native-google-mobile-ads',
      {
        iosAppId: process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID || SAMPLE_IOS,
        androidAppId: process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID || SAMPLE_ANDROID,
        userTrackingUsageDescription:
          'NOOR shows ads to stay free. Allowing this gives you ads that are more relevant to you. Your reading is never shared.',
      },
    ],
  ],
});
