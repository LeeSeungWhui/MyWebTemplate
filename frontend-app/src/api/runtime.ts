import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform, Settings } from 'react-native';
import { Registration } from './registration.ts';
import { ClearFailure, type Vault } from './session.ts';
import { Transport } from './transport.ts';

const config = Constants.expoConfig;
if (!config || typeof config.extra?.api !== 'string' || typeof config.extra.core !== 'string')
  throw new Error('앱 공개 설정이 필요합니다.');
export const brand = config.name;
export const core: string = config.extra.core;
export const http = new Transport(config.extra.api);
export const registration = new Registration(http);
const sessionKey = `app.refresh.${config.extra.target}.${config.extra.api.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
// The iOS Keychain outlives a removed app, its NSUserDefaults do not. Without this mark the stored
// session belongs to an earlier install, so it is deleted before anything reads it.
const installed = `${sessionKey}.installed`;
async function clear() {
  await SecureStore.deleteItemAsync(sessionKey);
  if (Platform.OS === 'ios') Settings.set({ [installed]: 1 });
}
export const vault: Vault | undefined =
  Platform.OS === 'web'
    ? undefined
    : {
        async read() {
          if (Platform.OS === 'ios' && !Settings.get(installed))
            await clear().catch(() => {
              throw new ClearFailure();
            });
          return SecureStore.getItemAsync(sessionKey);
        },
        write: (token) =>
          SecureStore.setItemAsync(sessionKey, token, {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
          }),
        clear,
      };
