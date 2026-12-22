import '../global.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Platform, StyleSheet, useColorScheme, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Feather } from '@expo/vector-icons';
import Catalog from './Component';
import { UiOverlay } from './common/store/SharedStore';
import { Auth, authTitles, type AuthRoute } from './Auth.tsx';
import { Workspace } from './Workspace.tsx';
import { Session, type Credentials } from './api/session.ts';
import { explanation } from './api/transport.ts';
import { afterLogin, type Destination, type Mode } from './model.ts';
import { brand, http, readTheme, saveTheme, vault } from './runtime.ts';
import { Button, Choices, Copy, dark, light, Notice, Page, Palette, Panel, styles } from './ui.tsx';

const Stack = createNativeStackNavigator<{
  main: undefined;
  component: undefined;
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
  center: { flex: 1, justifyContent: 'center', padding: 24 },
});
type Member = { session: Session; username: string; target?: Destination };
type Gate = 'restore' | 'restoring' | 'clear' | 'clearing' | 'checking' | 'retry' | 'open';

export default function App() {
  const [mode, setMode] = useState<Mode>('auto');
  const os = useColorScheme();
  const colors = (mode === 'auto' ? os : mode) === 'dark' ? dark : light;
  const [member, setMember] = useState<Member>();
  const [gate, setGate] = useState<Gate>('restoring');
  const [message, setMessage] = useState('');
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
    setGate('clearing');
    setMessage('');
    try {
      const revoked = previous ? await previous.close() : await vault?.clear();
      setMessage(revoked === false ? '기기에서 로그아웃했지만 서버 종료는 확인하지 못했습니다.' : reason);
      setGate('open');
    } catch {
      setGate('clear');
      setMessage('기기 로그인 정보를 지우지 못했습니다. 잠금을 확인한 뒤 다시 시도하세요.');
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
      if (username) setMember({ session, username });
      else current.current = null;
      setGate('open');
    } catch (error) {
      if (current.current === session) {
        setGate('restore');
        setMessage(explanation(error));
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
      setMember({ session, username, target: afterLogin(destination.current) });
      destination.current = 'dashboard';
    } catch (error) {
      if (current.current === session) {
        current.current = null;
        try {
          await session.close();
        } catch {
          setGate('clear');
          setMessage('기기 로그인 정보를 지우지 못했습니다.');
        }
      }
      throw error;
    }
  }
  const revalidate = useCallback(async () => {
    if (!member || member.session !== current.current || validation.current) return;
    const session = member.session;
    validation.current = session;
    setGate('checking');
    setMessage('');
    try {
      await session.validate();
      if (current.current === session) {
        setRevision((n) => n + 1);
        setGate('open');
      }
    } catch (error) {
      if (current.current === session) {
        setGate('retry');
        setMessage(explanation(error));
      }
    } finally {
      if (validation.current === session) validation.current = null;
    }
  }, [member]);
  useEffect(() => {
    if (!member) return;
    const resume = () => void revalidate();
    if (Platform.OS === 'web') {
      window.addEventListener('focus', resume);
      return () => window.removeEventListener('focus', resume);
    }
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') resume();
      else if (current.current === member.session) setGate('checking');
    });
    return () => sub.remove();
  }, [member, revalidate]);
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
  const startup = gate !== 'open' && !member;
  const overlay = (
    <View style={[shell.center, { backgroundColor: colors.bg }]}>
      <Panel>
        <Copy kind="heading">
          {gate === 'clearing'
            ? '로그아웃 중…'
            : gate === 'clear'
              ? '저장 정보 삭제 필요'
              : '로그인 상태 확인'}
        </Copy>
        {message ? <Notice error>{message}</Notice> : <Copy>잠시 기다려 주세요.</Copy>}
        {gate === 'restore' && (
          <Button
            primary
            label="다시 확인"
            onPress={() => {
              setGate('restoring');
              setMessage('');
              void restore();
            }}
          />
        )}
        {gate === 'retry' && <Button primary label="다시 확인" onPress={revalidate} />}
        {gate === 'clear' && (
          <Button primary label="다시 삭제" onPress={() => void end('로그아웃했습니다.')} />
        )}
        {(gate === 'retry' || gate === 'restore') && (
          <Button label="로그아웃" onPress={() => void end('로그아웃했습니다.')} />
        )}
      </Panel>
    </View>
  );
  return (
    <SafeAreaProvider>
      <Palette.Provider value={colors}>
        <SafeAreaView style={[styles.flex, { backgroundColor: colors.bg }]}>
          <StatusBar style={colors === dark ? 'light' : 'dark'} />
          {startup ? (
            overlay
          ) : (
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
                  {({ navigation }) => {
                    function open(target: Destination) {
                      if (member) navigation.navigate('workspace', { target });
                      else {
                        destination.current = target;
                        navigation.navigate('login');
                      }
                    }
                    return (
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
                        <Notice>{message}</Notice>
                        <Panel>
                          {member ? (
                            <>
                              <Copy kind="heading">{member.username}</Copy>
                              <Notice>{member.session.warning}</Notice>
                            </>
                          ) : (
                            <Copy kind="heading">내 업무 공간</Copy>
                          )}
                          <Button label="대시보드" primary icon="grid" onPress={() => open('dashboard')} />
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
                        <Button
                          icon="layers"
                          label="컴포넌트 카탈로그"
                          onPress={() => navigation.navigate('component')}
                        />
                      </Page>
                    );
                  }}
                </Stack.Screen>
                <Stack.Screen
                  name="component"
                  options={{ headerShown: true, title: '컴포넌트 카탈로그', headerBackTitle: '홈' }}
                >
                  {() => (
                    <>
                      <Catalog />
                      <UiOverlay />
                    </>
                  )}
                </Stack.Screen>
                {member ? (
                  <Stack.Screen name="workspace" options={{ title: '내 업무 공간' }}>
                    {({ route, navigation }) => (
                      <Workspace
                        {...member}
                        revision={revision}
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
          )}
          {member && gate !== 'open' && (
            <Modal
              visible
              animationType="none"
              onRequestClose={() => {
                if (gate === 'retry') void revalidate();
              }}
            >
              {overlay}
            </Modal>
          )}
        </SafeAreaView>
      </Palette.Provider>
    </SafeAreaProvider>
  );
}
