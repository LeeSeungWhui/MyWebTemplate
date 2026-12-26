/**
 * 파일명: src/api/runtime.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 빌드 때 넣은 주소와 기기 보안 저장소의 연결
 */

import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform, Settings } from 'react-native';
import { Registration } from './registration.ts';
import { ClearFailure, type Vault } from './session.ts';
import { Transport } from './transport.ts';

const config = Constants.expoConfig;
if (!config || typeof config.extra?.api !== 'string' || typeof config.extra.core !== 'string')
  throw new Error('앱 공개 설정이 필요합니다.');
const brand = config.name;
const core: string = config.extra.core;
const http = new Transport(config.extra.api);
const registration = new Registration(http);
const sessionKey = `app.refresh.${config.extra.target}.${config.extra.api.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
// iOS Keychain은 앱을 지워도 남지만 NSUserDefaults는 함께 지워진다. 이 표시가 없으면 저장된 세션은
// 이전 설치의 것이므로 읽기 전에 지운다.
const installed = `${sessionKey}.installed`;

/**
 * @description 저장된 세션 삭제와 iOS 설치 표시
 * @returns 삭제 완료
 * @throws 기기 저장소에서 지우지 못한 경우. 표시는 남기지 않는다.
 */
const clear = async () => {
  await SecureStore.deleteItemAsync(sessionKey);
  if (Platform.OS === 'ios') Settings.set({ [installed]: 1 });
};

/** 웹 미리보기는 세션을 저장하지 않는다. */
const vault: Vault | undefined =
  Platform.OS === 'web'
    ? undefined
    : {
        read: async () => {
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

export { brand, core, http, registration, vault };
