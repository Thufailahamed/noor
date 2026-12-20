/* eslint-disable @typescript-eslint/no-require-imports, no-undef */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The canonical Quran files ship inside the app as assets, byte for byte.
config.resolver.assetExts.push('txt', 'xml');

// Use the DOM view already shipped and autolinked by this Expo SDK.
config.resolver.extraNodeModules = {
  ...config.resolver.extraNodeModules,
  '@expo/dom-webview': require('node:path').dirname(
    require.resolve('@expo/dom-webview/package.json', {
      paths: [require.resolve('expo/package.json')],
    }),
  ),
};
module.exports = config;
