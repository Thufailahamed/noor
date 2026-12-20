/* eslint-disable @typescript-eslint/no-require-imports, no-undef */
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
// The canonical Quran files ship inside the app as assets, byte for byte.
config.resolver.assetExts.push('txt', 'xml');

module.exports = config;
