/* global module, require */
// eslint-disable-next-line @typescript-eslint/no-require-imports -- Expo loads this config plugin as CommonJS.
const { AndroidConfig, withAndroidManifest, withXcodeProject } = require('expo/config-plugins');

module.exports = function withSubscriptionBilling(config) {
  config = withAndroidManifest(config, (result) => {
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(result.modResults);
    // Google Play may background the app to verify a payment in another app.
    activity.$['android:launchMode'] = 'singleTop';
    return result;
  });

  return withXcodeProject(config, (result) => {
    const project = result.modResults;
    const { uuid } = project.getFirstTarget();
    const attributes = project.getFirstProject().firstProject.attributes;
    const targets = attributes.TargetAttributes ??= {};
    const target = targets[uuid] ??= {};
    const capabilities = target.SystemCapabilities ??= {};
    capabilities['com.apple.InAppPurchase'] = { enabled: 1 };
    return result;
  });
};
