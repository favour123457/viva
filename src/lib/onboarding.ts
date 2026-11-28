import AsyncStorage from '@react-native-async-storage/async-storage';

/** The welcome slideshow shows once per phone. */
const KEY = 'viva.onboarded';

export async function hasSeenOnboarding() {
  try {
    return (await AsyncStorage.getItem(KEY)) === '1';
  } catch {
    return true; // storage unavailable: don't trap the user in the slideshow
  }
}

export async function markOnboardingSeen() {
  try {
    await AsyncStorage.setItem(KEY, '1');
  } catch {
    // ignore: the slides just show again next time
  }
}
