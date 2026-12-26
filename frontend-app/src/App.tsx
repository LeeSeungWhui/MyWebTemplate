import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer, useIsFocused } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Feather from '@expo/vector-icons/Feather';
import { Auth, authTitles, type AuthRoute } from './Auth.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import type { Drafts } from './Tasks.tsx';
import { Workspace } from './Workspace.tsx';
import { ClearFailure, Session, type Credentials } from './api/session.ts';
import { explanation, toFailure, type Failure } from './api/transport.ts';
import { useCountdown } from './hooks.ts';
import { afterLogin, type Destination, type Mode } from './model.ts';
import { brand, http, readTheme, saveTheme, vault } from './runtime.ts';
import { Button, Choices, Copy, dark, light, Notice, Page, Palette, Panel, Shown, styles } from './ui.tsx';

const Stack = createNativeStackNavigator<{
  main: undefined;
  login: undefined;
  signup: undefined;
  forgot: undefined;
  reset: undefined;
  workspace: { target: Destination };
}>();
const authRoutes: AuthRoute[] = ['login', 'signup', 'forgot', 'reset'];
const shell = StyleSheet.create({
  mark: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  intro: { gap: 16, paddingVertical: 16 },
  banner: { padding: 14, gap: 10, borderBottomWidth: 1 },
  cover: { ...StyleSheet.absoluteFill, zIndex: 1, elevation: 1 },
});
// One sign-in owns its session and its unsaved drafts; ending it drops both.
type Member = { session: Session; drafts: Drafts; username: string; target?: Destination };
// Only these states replace the whole screen, and none of them has a member.
type Gate = 'restore' | 'restoring' | 'clear' | 'clearing' | 'open';

// The stack keeps the screens below the top one mounted.
function Focused({ children }: { children: ReactNode }) {
  return <Shown.Provider value={useIsFocused()}>{children}</Shown.Provider>;
}

export default function App() {
  const [mode, setMode] = useState<Mode>('auto');
  const os = useColorScheme();
  const colors = (mode === 'auto' ? os : mode) === 'dark' ? dark : light;
  const [member, setMember] = useState<Member>();
  const [gate, setGate] = useState<Gate>('restoring');
  const [message, setMessage] = useState<string | Failure>('');
  const wait = useCountdown(typeof message === 'string' ? 0 : message.retryAt);
  const notice = typeof message === 'string' ? message : explanation(message, wait);
  // The check after returning to the app. Until it succeeds nothing is written, but all else works.
  const [checking, setChecking] = useState(false);
  const [offline, setOffline] = useState<Failure>();
  const offlineWait = useCountdown(offline?.retryAt ?? 0);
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
  const themePicker = (
    <View style={styles.stack}>
      <Choices
        options={{ auto: '자동', light: '라이트', dark: '다크' }}
        value={mode}
        choose={theme}
        disabled={savingTheme}
      />
      <Notice error>{themeError}</Notice>
    </View>
  );
  const overlay = (
    <View style={styles.center}>
      <Panel>
        <Copy kind="heading">
          {gate === 'clearing'
            ? '로그아웃 중…'
            : gate === 'clear'
              ? '저장 정보 삭제 필요'
              : '로그인 상태 확인'}
        </Copy>
        {notice ? (
          <Notice error about={message}>
            {notice}
          </Notice>
        ) : (
          <Copy>잠시 기다려 주세요.</Copy>
        )}
        {gate === 'restore' && (
          <>
            <Button
              primary
              label="다시 확인"
              onPress={() => {
                setGate('restoring');
                setMessage('');
                void restore();
              }}
            />
            <Button label="로그아웃" onPress={() => void end('로그아웃했습니다.')} />
          </>
        )}
        {gate === 'clear' && (
          <Button primary label="다시 삭제" onPress={() => void end('로그아웃했습니다.')} />
        )}
      </Panel>
    </View>
  );
  const banner = offline && (
    <View style={[shell.banner, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Notice error about={offline}>
        {explanation(
          {
            message: '연결을 확인하지 못했습니다. 저장·삭제는 연결 후 다시 시도하세요.',
            code: offline.code,
            requestId: offline.requestId,
          },
          offlineWait,
        )}
      </Notice>
      <View style={styles.row}>
        <Button
          compact
          label="다시 확인"
          disabled={checking || offlineWait > 0}
          onPress={() => void revalidate()}
        />
        <Button compact label="로그아웃" onPress={() => void end('로그아웃했습니다.')} />
      </View>
    </View>
  );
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
              overlay
            ) : (
              <>
                {banner}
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
                            <Page>
                              <View style={styles.split}>
                                <View style={[shell.mark, { backgroundColor: colors.accent }]}>
                                  <Feather name="check-square" color={colors.onAccent} size={29} />
                                </View>
                                {themePicker}
                              </View>
                              <View style={shell.intro}>
                                <Copy kind="hero">{brand}</Copy>
                                <Copy kind="heading">오늘 할 일부터 한눈에.</Copy>
                                <Copy tone="muted">업무를 기록하고 진행 상태와 금액을 확인하세요.</Copy>
                              </View>
                              <Notice>{notice}</Notice>
                              <Panel>
                                {member ? (
                                  <>
                                    <Copy kind="heading">{member.username}</Copy>
                                    <Notice>{member.session.warning}</Notice>
                                  </>
                                ) : (
                                  <Copy kind="heading">내 업무 공간</Copy>
                                )}
                                <Button
                                  label="대시보드"
                                  primary
                                  icon="grid"
                                  onPress={() => open('dashboard')}
                                />
                                {member ? (
                                  <View style={styles.row}>
                                    <Button label="내 업무" icon="list" onPress={() => open('tasks')} />
                                    <Button label="설정" icon="settings" onPress={() => open('settings')} />
                                    <Button label="로그아웃" onPress={() => void end('로그아웃했습니다.')} />
                                  </View>
                                ) : (
                                  <>
                                    <Button label="로그인" onPress={() => open('dashboard')} />
                                    <Button
                                      label="회원가입"
                                      onPress={() => {
                                        destination.current = 'dashboard';
                                        navigation.navigate('signup');
                                      }}
                                    />
                                  </>
                                )}
                              </Panel>
                            </Page>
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
                            logout={() => void end('로그아웃했습니다.')}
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
