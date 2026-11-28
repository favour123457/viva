// App entry. Polyfills for Solana's web3.js must load BEFORE anything else, so this file uses
// require() (plain `import`s are hoisted and would run expo-router first).
const { NativeModules, TurboModuleRegistry } = require('react-native');

// crypto.getRandomValues: only if the native module is in this APK (older dev builds don't have it)
if (TurboModuleRegistry?.get?.('RNGetRandomValues') || NativeModules?.RNGetRandomValues) {
  require('react-native-get-random-values');
}
// Buffer: used by web3.js and our transaction code
if (typeof global.Buffer === 'undefined') global.Buffer = require('buffer').Buffer;

require('expo-router/entry');
