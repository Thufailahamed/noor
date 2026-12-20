const runtimeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

/** Sunnah Fit Expo configuration. Bundle identifiers are environment-overridable. */
export default {
  expo: {
    name: 'Sunnah Fit',
    slug: 'sunnah-fit',
    scheme: 'sunnahfit',
    version: '0.1.0',
    orientation: 'portrait',
    userInterfaceStyle: 'automatic',
    newArchEnabled: true,
    icon: './assets/images/icon.png',
    ios: {
      bundleIdentifier: runtimeEnv?.APP_BUNDLE_IDENTIFIER || 'com.synapx.sunnahfit',
      supportsTablet: true,
      usesAppleSignIn: true,
      infoPlist: {
        ITSAppUsesNonExemptEncryption: false,
      },
    },
    android: {
      package: runtimeEnv?.APP_BUNDLE_IDENTIFIER || 'com.synapx.sunnahfit',
      adaptiveIcon: {
        foregroundImage: './assets/images/adaptive-icon.png',
        backgroundColor: '#081A17',
      },
      edgeToEdgeEnabled: true,
    },
    web: {
      bundler: 'metro',
      output: 'single',
      favicon: './assets/images/icon.png',
    },
    plugins: [
      'expo-router',
      'expo-sqlite',
      'expo-secure-store',
      'expo-font',
      'expo-asset',
      'expo-localization',
      'expo-web-browser',
      'expo-apple-authentication',
      [
        'expo-splash-screen',
        {
          image: './assets/images/splash-icon.png',
          imageWidth: 160,
          resizeMode: 'contain',
          backgroundColor: '#081A17',
          dark: {
            backgroundColor: '#081A17',
            image: './assets/images/splash-icon.png',
          },
        },
      ],
      [
        'expo-camera',
        {
          cameraPermission:
            'Allow Sunnah Fit to use your camera so you can scan food. Photos stay on your device in Phase 1.',
          recordAudioAndroid: false,
          barcodeScannerEnabled: false,
        },
      ],
      [
        'expo-image-picker',
        {
          photosPermission:
            'Allow Sunnah Fit to access your photo library so you can scan food or choose a private profile photograph.',
          cameraPermission:
            'Allow Sunnah Fit to use your camera so you can scan food or take a private profile photograph.',
          microphonePermission: false,
        },
      ],
      [
        'expo-notifications',
        {
          color: '#10B981',
          defaultChannel: 'sunnah-fit-reminders',
        },
      ],
    ],
    experiments: {
      typedRoutes: false,
    },
    extra: {
      apiUrl: runtimeEnv?.EXPO_PUBLIC_API_URL || 'http://localhost:8787',
      demoMode: runtimeEnv?.EXPO_PUBLIC_DEMO_MODE !== 'false',
    },
  },
};
