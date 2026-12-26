import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { brand, http, vault } from './api/runtime.ts';
import { ClearFailure, Session, type Credentials } from './api/session.ts';
import { Auth } from './features/auth/Auth.tsx';
import { authRoutes, authTitles } from './features/auth/authRoutes.ts';
import { Gate, type GateState } from './features/auth/Gate.tsx';
import { OfflineBanner } from './features/auth/OfflineBanner.tsx';
import { ThemePicker } from './features/settings/ThemePicker.tsx';
import type { Drafts } from './features/tasks/drafts.ts';
import { afterLogin, type Destination } from './features/workspace/destination.ts';
import { Home } from './features/workspace/Home.tsx';
import { Workspace } from './features/workspace/Workspace.tsx';
import { ErrorBoundary } from './lib/ErrorBoundary.tsx';
import { toFailure, type Failure } from './lib/failure.ts';
import type { Mode } from './lib/themeMode.ts';
import { readTheme, saveTheme } from './lib/themeStorage.ts';
import { dark, light, Palette, Shown, styles } from './lib/ui.tsx';

const Stack = createNativeStackNavigator<{
  main: undefined;
  login: undefined;
  signup: undefined;
  forgot: undefined;
  reset: undefined;
  workspace: { target: Destination };
}>();
const shell = StyleSheet.create({
  cover: { ...StyleSheet.absoluteFill, zIndex: 1, elevation: 1 },
});
// One sign-in owns its session and its unsaved drafts; ending it drops both.
type Member = { session: Session; drafts: Drafts; username: string; target?: Destination };

// The stack keeps the screens below the top one mounted.
function Focused({ children }: { children: ReactNode }) {
  return <Shown.Provider value={useIsFocused()}>{children}</Shown.Provider>;
}

export default function App() {
  const [mode, setMode] = useState<Mode>('auto');
  const os = useColorScheme();
  const colors = (mode === 'auto' ? os : mode) === 'dark' ? dark : light;
  const [member, setMember] = useState<Member>();
  const [gate, setGate] = useState<GateState | 'open'>('restoring');
  const [message, setMessage] = useState<string | Failure>('');
  // The check after returning to the app. Until it succeeds nothing is written, but all else works.
  const [checking, setChecking] = useState(false);
  const [offline, setOffline] = useState<Failure>();
  const [covered, setCovered] = useState(false);
  const [themeError, setThemeError] = useState('');
  const [savingTheme, setSavingTheme] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = useRef<Session | null>(null);
  const destination = useRef<Destination>('dashboard');
  const themeTouched = useRef(false);
  const validation = useRef<Session | null>(null);
  const end = useCallback(async (reason: string) => {
    const previous = current.current;
    current.current = null;
    validation.current = null;
    destination.current = 'dashboard';
    setMember(undefined);
    setChecking(false);
    setOffline(undefined);
    setGate('clearing');
    setMessage('');
    try {
      const revoked = previous ? await previous.close() : await vault?.clear();
      setMessage(revoked === false ? '기기에서 로그아웃했지만 서버 종료는 확인하지 못했습니다.' : reason);
      setGate('open');
    } catch {
      setGate('clear');
      setMessage(new ClearFailure());
    }
  }, []);
  const begin = useCallback(() => {
    const session = new Session(
      http,
      () => {
        if (current.current === session) void end('로그인이 만료되었습니다. 다시 로그인해 주세요.');
      },
      vault,
    );
    current.current = session;
    return session;
  }, [end]);
  const restore = useCallback(async () => {
    const session = current.current ?? begin();
    try {
      const username = await session.restore();
      if (current.current !== session) return;
      if (username) setMember({ session, drafts: new Map(), username });
      else current.current = null;
      setGate('open');
    } catch (error) {
      if (current.current === session) {
        setGate(error instanceof ClearFailure ? 'clear' : 'restore');
        setMessage(toFailure(error));
      }
    }
  }, [begin]);
  useEffect(() => {
    void readTheme().then(
      (saved) => {
        if (!themeTouched.current) setMode(saved);
      },
      () => setThemeError('기기 테마 설정을 읽지 못했습니다.'),
    );
    void restore();
  }, [restore]);
  async function login(body: Credentials) {
    const session = begin();
    try {
      const username = await session.login(body);
      if (current.current !== session) return;
      setMessage('');
      setMember({ session, drafts: new Map(), username, target: afterLogin(destination.current) });
      destination.current = 'dashboard';
    } catch (error) {
      if (current.current === session) {
        current.current = null;
        try {
          await session.close();
        } catch {
          setGate('clear');
          setMessage(new ClearFailure());
        }
      }
      throw error;
    }
  }
  const revalidate = useCallback(async () => {
    if (!member || member.session !== current.current || validation.current) return;
    const session = member.session;
    validation.current = session;
    setChecking(true);
    try {
      await session.validate();
      if (current.current === session) {
        setRevision((n) => n + 1);
        setOffline(undefined);
      }
    } catch (error) {
      if (current.current === session) setOffline(toFailure(error));
    } finally {
      if (validation.current === session) {
        validation.current = null;
        setChecking(false);
      }
    }
  }, [member]);
  useEffect(() => {
    if (Platform.OS === 'web') {
      const resume = () => void revalidate();
      window.addEventListener('focus', resume);
      return () => window.removeEventListener('focus', resume);
    }
    const sub = AppState.addEventListener('change', (state) => {
      setCovered(state !== 'active');
      if (state === 'active') void revalidate();
    });
    return () => sub.remove();
  }, [revalidate]);
  async function theme(next: Mode) {
    themeTouched.current = true;
    setMode(next);
    setSavingTheme(true);
    setThemeError('');
    try {
      await saveTheme(next);
    } catch {
      setThemeError('화면 모드는 이 실행에서만 변경됩니다.');
    } finally {
      setSavingTheme(false);
    }
  }
  const themePicker = <ThemePicker mode={mode} choose={theme} saving={savingTheme} error={themeError} />;
  const logout = () => void end('로그아웃했습니다.');
  // After a rendering error the navigation starts over at home; the member keeps session and drafts.
  function restart() {
    destination.current = 'dashboard';
    setMember((prev) => prev && { ...prev, target: undefined });
  }
  return (
    <SafeAreaProvider>
      <Palette.Provider value={colors}>
        <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
          <StatusBar style={colors === dark ? 'light' : 'dark'} />
          <ErrorBoundary retry={restart}>
            {gate !== 'open' ? (
              <Gate
                gate={gate}
                message={message}
                retry={() => {
                  setGate('restoring');
                  setMessage('');
                  void restore();
                }}
                logout={logout}
              />
            ) : (
              <>
                {offline && (
                  <OfflineBanner
                    failure={offline}
                    checking={checking}
                    retry={() => void revalidate()}
                    logout={logout}
                  />
                )}
                <NavigationContainer
                  key={member ? 'member' : 'guest'}
                  documentTitle={{
                    formatter: (options) => (options?.title ? `${options.title} · ${brand}` : brand),
                  }}
                  theme={colors === dark ? DarkTheme : DefaultTheme}
                  initialState={
                    member?.target
                      ? {
                          index: 1,
                          routes: [
                            { name: 'main' },
                            { name: 'workspace', params: { target: member.target } },
                          ],
                        }
                      : undefined
                  }
                >
                  <Stack.Navigator screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="main" options={{ title: '홈' }}>
                      {({ navigation }) => {
                        function open(target: Destination) {
                          if (member) navigation.navigate('workspace', { target });
                          else {
                            destination.current = target;
                            navigation.navigate('login');
                          }
                        }
                        return (
                          <Focused>
                            <Home
                              member={member}
                              notice={typeof message === 'string' ? message : ''}
                              themePicker={themePicker}
                              open={open}
                              signup={() => {
                                destination.current = 'dashboard';
                                navigation.navigate('signup');
                              }}
                              logout={logout}
                            />
                          </Focused>
                        );
                      }}
                    </Stack.Screen>
                    {member ? (
                      <Stack.Screen name="workspace" options={{ title: '내 업무 공간' }}>
                        {({ route, navigation }) => (
                          <Workspace
                            {...member}
                            revision={revision}
                            writable={!checking && !offline}
                            initial={route.params.target}
                            themePicker={themePicker}
                            home={() => navigation.popToTop()}
                            logout={logout}
                          />
                        )}
                      </Stack.Screen>
                    ) : (
                      authRoutes.map((name) => (
                        <Stack.Screen key={name} name={name} options={{ title: authTitles[name] }}>
                          {({ navigation }) => (
                            <Auth
                              route={name}
                              login={login}
                              back={() => navigation.goBack()}
                              open={(next) => {
                                if (next === 'login') {
                                  navigation.popToTop();
                                  navigation.navigate('login');
                                } else navigation.navigate(next);
                              }}
                            />
                          )}
                        </Stack.Screen>
                      ))
                    )}
                  </Stack.Navigator>
                </NavigationContainer>
              </>
            )}
          </ErrorBoundary>
          {covered && <View testID="privacy-cover" style={[shell.cover, { backgroundColor: colors.bg }]} />}
        </SafeAreaView>
      </Palette.Provider>
    </SafeAreaProvider>
  );
}
