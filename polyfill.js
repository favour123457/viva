// Polyfills from the official Solana Mobile template (expo-web3js-minimal): react-native-quick-crypto gives
// web3.js a native crypto.getRandomValues / Buffer. Guarded so an older APK without the native module still runs.
try {
  require('react-native-quick-crypto').install();
} catch (e) {
  console.warn('react-native-quick-crypto not in this build, using fallback', e?.message ?? e);
  const { NativeModules, TurboModuleRegistry } = require('react-native');
  if (TurboModuleRegistry?.get?.('RNGetRandomValues') || NativeModules?.RNGetRandomValues) {
    require('react-native-get-random-values');
  }
}
// Buffer: used by web3.js and our transaction code
if (typeof global.Buffer === 'undefined') global.Buffer = require('buffer').Buffer;
