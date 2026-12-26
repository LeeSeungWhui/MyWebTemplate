import type * as native from 'react-native';
import type * as runtime from '../src/api/runtime.ts';
import type * as api from '../src/api/session.ts';
import type * as theme from '../src/lib/themeStorage.ts';

const mockEvents: string[] = [];
const mockKeychain = new Map<string, string>();
let mockDefaults: Record<string, unknown> = {};
let mockLocked = false;
jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      name: 'MyWebTemplate',
      extra: { api: 'https://api.example.invalid', core: 'https://web.example.invalid', target: 'local' },
    },
  },
}));
jest.mock('expo-secure-store', () => ({
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 6,
  getItemAsync: async (key: string) => {
    mockEvents.push(`read ${key}`);
    return mockKeychain.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => {
    mockEvents.push(`write ${key}`);
    mockKeychain.set(key, value);
  },
  deleteItemAsync: async (key: string) => {
    mockEvents.push(`delete ${key}`);
    if (mockLocked) throw new Error('locked');
    mockKeychain.delete(key);
  },
}));
// NSUserDefaults: the real `Settings` reads it when the app launches and writes through.
jest.mock('react-native/Libraries/Settings/NativeSettingsManager', () => ({
  __esModule: true,
  default: {
    getConstants: () => ({ settings: { ...mockDefaults } }),
    setValues: (values: object) => {
      mockEvents.push(...Object.keys(values).map((key) => `mark ${key}`));
      Object.assign(mockDefaults, values);
    },
  },
}));

const session = 'app.refresh.local.https___api.example.invalid';
function launch(os: typeof native.Platform.OS): typeof runtime & typeof api & typeof theme {
  jest.resetModules();
  const { Platform }: typeof native = require('react-native');
  jest.replaceProperty(Platform, 'OS', os);
  return {
    ...require('../src/api/session.ts'),
    ...require('../src/api/runtime.ts'),
    ...require('../src/lib/themeStorage.ts'),
  };
}
const events = () => mockEvents.splice(0);
beforeEach(() => {
  events();
  mockLocked = false;
  mockDefaults = {};
  mockKeychain.clear();
  mockKeychain.set(session, 'left-behind').set('app.theme', 'dark');
});
afterEach(() => {
  jest.restoreAllMocks();
});

test('the first launch of an iOS install deletes the leftover session, marks it, then reads', async () => {
  const { vault, readTheme } = launch('ios');
  expect(await vault?.read()).toBeNull();
  expect(events()).toEqual([`delete ${session}`, `mark ${session}.installed`, `read ${session}`]);
  expect(await readTheme()).toBe('dark');

  // A later launch of the same install keeps the session it stored.
  await vault?.write('current');
  events();
  expect(await launch('ios').vault?.read()).toBe('current');
  expect(events()).toEqual([`read ${session}`]);

  // Removing the app clears its defaults, not the Keychain.
  mockDefaults = {};
  expect(await launch('ios').vault?.read()).toBeNull();
});

test('a failed deletion leaves no mark and reads nothing until a deletion succeeds', async () => {
  mockLocked = true;
  const { vault, ClearFailure } = launch('ios');
  await expect(vault?.read()).rejects.toThrow(ClearFailure);
  await expect(launch('ios').vault?.read()).rejects.toThrow('기기 로그인 정보를 지우지 못했습니다.');
  expect(events()).toEqual([`delete ${session}`, `delete ${session}`]);
  expect(mockDefaults).toEqual({});
  mockLocked = false;
  await vault?.clear();
  await vault?.write('current');
  expect(await launch('ios').vault?.read()).toBe('current');
});

test.each(['ios', 'android', 'web'] as const)(
  '%s keeps the chosen theme in its own store; automatic leaves none',
  async (os) => {
    const browser = new Map<string, string>();
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => browser.get(key) ?? null,
        setItem: (key: string, value: string) => browser.set(key, value),
        removeItem: (key: string) => browser.delete(key),
      },
    });
    const [used, unused] = os === 'web' ? [browser, mockKeychain] : [mockKeychain, browser];
    mockKeychain.clear();
    const { readTheme, saveTheme } = launch(os);
    expect(await readTheme()).toBe('auto');
    for (const mode of ['dark', 'light'] as const) {
      await saveTheme(mode);
      expect([...used]).toEqual([['app.theme', mode]]);
      expect(await launch(os).readTheme()).toBe(mode);
    }
    await saveTheme('auto');
    expect(used.size).toBe(0);
    expect(await readTheme()).toBe('auto');
    // A value from another version is not a theme.
    used.set('app.theme', 'sepia');
    expect(await readTheme()).toBe('auto');
    expect(unused.size).toBe(0);
  },
);

test('Android deletes its store with the app and keeps no mark; Expo Web stores no session', async () => {
  const { vault } = launch('android');
  expect(await vault?.read()).toBe('left-behind');
  await vault?.clear();
  expect(events()).toEqual([`read ${session}`, `delete ${session}`]);
  expect(launch('web').vault).toBeUndefined();
});
