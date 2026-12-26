/**
 * 파일명: src/App.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 세션·초안·게이트의 소유와 화면 연결
 */

import { DarkTheme, DefaultTheme, NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { brand, http, vault } from './api/runtime.ts';
import { ClearFailure, type Credentials, Session } from './api/session.ts';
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
import { type Failure, toFailure } from './lib/failure.ts';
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

/** 로그인 하나가 세션과 저장하지 않은 초안을 함께 가진다. 끝나면 둘 다 버린다. */
interface Member {
  /** 회원 세션 */
  session: Session;
  /** 저장하지 않은 업무 */
  drafts: Drafts;
  /** 이메일 */
  username: string;
  /** 로그인 직후 열 탭 */
  target?: Destination;
}

/** 스택 화면 감싸개의 계약 */
interface FocusedProps {
  /** 스택 화면 */
  children: ReactNode;
}

/**
 * @description 다른 화면 뒤에 남아 있는 스택 화면의 낭독 방지
 * @param props - 스택 화면
 * @returns 맨 위에 있는지를 아래로 알리는 화면
 * @throws 없음
 */
const Focused = ({ children }: FocusedProps) => <Shown.Provider value={useIsFocused()}>{children}</Shown.Provider>;

/**
 * @description 세션·초안·게이트·화면 모드를 소유하고 게스트와 회원의 화면을 잇는 앱
 * @returns 앱 전체
 * @throws 없음
 */
const App = () => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [mode, setMode] = useState<Mode>('auto');
  const os = useColorScheme();
  const colors = (mode === 'auto' ? os : mode) === 'dark' ? dark : light;
  const [member, setMember] = useState<Member>();
  const [gate, setGate] = useState<GateState | 'open'>('restoring');
  const [message, setMessage] = useState<string | Failure>('');
  // 앱으로 돌아온 뒤의 확인. 성공할 때까지 저장·삭제만 막는다.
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

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 회원 상태와 초안을 버리고 기기와 서버에서 로그아웃
   * @param reason - 게스트 홈에 보일 안내
   * @returns 정리 완료
   * @throws 없음. 기기에서 지우지 못하면 clear 게이트를 보인다.
   */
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

  /**
   * @description 새 세션 시작. 이 세션이 만료되면 로그아웃한다.
   * @returns 현재 세션
   * @throws 없음
   */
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

  /**
   * @description 저장한 토큰으로 시작 복원
   * @returns 복원 완료
   * @throws 없음. 실패하면 restore 또는 clear 게이트를 보인다.
   */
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

  /**
   * @description 로그인하고 로그인 전에 고른 탭 열기
   * @param body - 로그인 입력
   * @returns 로그인 완료
   * @throws 로그인에 실패한 경우. 폼이 안내한다.
   */
  const login = async (body: Credentials) => {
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
  };

  /**
   * @description 앱으로 돌아온 뒤의 로그인 확인. 성공하면 방문한 탭을 다시 조회한다.
   * @returns 확인 완료
   * @throws 없음. 만료가 아닌 실패는 배너로 알린다.
   */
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

  /**
   * @description 화면 모드 적용과 저장
   * @param next - 고른 화면 모드
   * @returns 저장 완료
   * @throws 없음. 저장에 실패하면 이번 실행에만 적용한다.
   */
  const theme = async (next: Mode) => {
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
  };

  /**
   * @description 사용자가 고른 로그아웃
   * @returns 없음
   * @throws 없음
   */
  const logout = () => void end('로그아웃했습니다.');

  /**
   * @description 렌더링 오류 뒤 홈에서 다시 시작. 회원의 세션과 초안은 남긴다.
   * @returns 없음
   * @throws 없음
   */
  const restart = () => {
    destination.current = 'dashboard';
    setMember((prev) => prev && { ...prev, target: undefined });
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description 앱을 켤 때의 화면 모드 읽기와 로그인 복원 */
  useEffect(() => {
    void readTheme().then(
      (saved) => {
        if (!themeTouched.current) setMode(saved);
      },
      () => setThemeError('기기 테마 설정을 읽지 못했습니다.'),
    );
    void restore();
  }, [restore]);

  /** @description 네이티브의 비활성 가림과 활성 복귀 확인, 웹의 초점 복귀 확인 */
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

  /* 7. 렌더링 ===================================================================================================================== */
  const themePicker = <ThemePicker mode={mode} choose={theme} saving={savingTheme} error={themeError} />;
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
                          routes: [{ name: 'main' }, { name: 'workspace', params: { target: member.target } }],
                        }
                      : undefined
                  }
                >
                  <Stack.Navigator screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="main" options={{ title: '홈' }}>
                      {({ navigation }) => (
                        <Focused>
                          <Home
                            member={member}
                            notice={typeof message === 'string' ? message : ''}
                            themePicker={themePicker}
                            open={(target) => {
                              if (member) navigation.navigate('workspace', { target });
                              else {
                                destination.current = target;
                                navigation.navigate('login');
                              }
                            }}
                            signup={() => {
                              destination.current = 'dashboard';
                              navigation.navigate('signup');
                            }}
                            logout={logout}
                          />
                        </Focused>
                      )}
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
};

export default App;
