/**
 * 파일명: src/lib/themeStorage.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 화면 모드의 기기 저장
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { type Mode, themeMode } from './themeMode.ts';

const themeKey = 'app.theme';

/**
 * @description 기기에 저장한 화면 모드 조회
 * @returns 저장한 화면 모드. 없으면 자동
 * @throws 기기 저장소를 읽지 못한 경우
 */
const readTheme = async () =>
  themeMode(Platform.OS === 'web' ? localStorage.getItem(themeKey) : await SecureStore.getItemAsync(themeKey));

/**
 * @description 화면 모드 저장. 자동은 저장값을 지운다.
 * @param value - 저장할 화면 모드
 * @returns 저장 완료
 * @throws 기기 저장소에 쓰지 못한 경우
 */
const saveTheme = async (value: Mode) => {
  if (Platform.OS === 'web') {
    if (value === 'auto') localStorage.removeItem(themeKey);
    else localStorage.setItem(themeKey, value);
  } else if (value === 'auto') await SecureStore.deleteItemAsync(themeKey);
  else await SecureStore.setItemAsync(themeKey, value);
};

export { readTheme, saveTheme };
