import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { themeMode, type Mode } from './themeMode.ts';

const themeKey = 'app.theme';
export async function readTheme() {
  return themeMode(
    Platform.OS === 'web' ? localStorage.getItem(themeKey) : await SecureStore.getItemAsync(themeKey),
  );
}
export async function saveTheme(value: Mode) {
  if (Platform.OS === 'web') {
    if (value === 'auto') localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, value);
  } else if (value === 'auto') await SecureStore.deleteItemAsync(themeKey);
  else await SecureStore.setItemAsync(themeKey, value);
}
