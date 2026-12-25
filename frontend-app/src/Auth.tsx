import { useRef, useState } from 'react';
import { TextInput, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { usePreventRemove } from '@react-navigation/native';
import type { Credentials } from './api/session.ts';
import {
  Attempt,
  checkEmail,
  checkLoginPassword,
  checkName,
  checkPassword,
  checkResetLink,
} from './model.ts';
import { core, registration, vault } from './runtime.ts';
import { useAction, useValidation } from './hooks.ts';
import { Button, Copy, Feedback, Field, Notice, Page, Panel, Toggle, styles } from './ui.tsx';

export const authTitles = {
  login: '로그인',
  signup: '회원가입',
  forgot: '비밀번호 찾기',
  reset: '비밀번호 재설정',
};
export type AuthRoute = keyof typeof authTitles;
export function Auth({
  route,
  open,
  login,
  back,
}: {
  route: AuthRoute;
  open: (name: AuthRoute) => void;
  login: (body: Credentials) => Promise<void>;
  back: () => void;
}) {
  const action = useAction();
  const validate = useValidation();
  usePreventRemove(action.busy, () => {});
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [secret, setSecret] = useState('');
  const [link, setLink] = useState('');
  const [remember, setRemember] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [attempt] = useState(() => new Attempt());
  const nameRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const addressRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const linkRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const change = (update: (value: string) => void) => (text: string) => {
    attempt.edit();
    const accountChanged =
      (update === setAddress && address.trim().toLowerCase() !== text.trim().toLowerCase()) ||
      (update === setLink && link.trim() !== text.trim());
    action.clear(accountChanged);
    update(text);
  };
  function submit() {
    void action.submit(async () => {
      if (route === 'reset') {
        const token = validate(
          checkResetLink(link, core),
          '메일에 있는 올바른 재설정 링크 전체를 입력해 주세요.',
          linkRef,
        );
        if (token === undefined) return;
        const newPassword = validate(
          checkPassword(secret),
          '비밀번호를 8~256자로 입력해 주세요.',
          passwordRef,
        );
        if (newPassword === undefined) return;
        await registration.reset({ token, newPassword });
      } else {
        const signupName =
          route === 'signup' ? validate(checkName(name), '이름은 2~80자로 입력해 주세요.', nameRef) : '';
        if (signupName === undefined) return;
        const email = validate(checkEmail(address), '올바른 이메일 주소를 입력해 주세요.', addressRef);
        if (email === undefined) return;
        if (route === 'login') {
          const password = validate(
            checkLoginPassword(secret),
            '비밀번호를 8~4096자로 입력해 주세요.',
            passwordRef,
          );
          if (password === undefined) return;
          return login({ username: email, password, rememberMe: remember });
        }
        if (route === 'signup') {
          const password = validate(
            checkPassword(secret),
            '비밀번호를 8~256자로 입력해 주세요.',
            passwordRef,
          );
          if (password === undefined) return;
          await registration.signup(
            { userNm: signupName, emailTxt: email, password },
            attempt.id(randomUUID),
          );
        } else {
          await registration.request(email);
        }
      }
      setSecret('');
      setLink('');
      setCompleted(true);
    });
  }
  const editable = !action.busy;
  return (
    <Page>
      <View style={styles.row}>
        <Button compact icon="arrow-left" label="뒤로" disabled={action.busy} onPress={back} />
      </View>
      <Copy kind="title">{authTitles[route]}</Copy>
      {completed ? (
        <Panel>
          <Notice>
            {route === 'signup'
              ? '가입되었습니다. 새 계정으로 로그인해 주세요.'
              : route === 'forgot'
                ? '가입된 주소라면 재설정 메일을 보냈습니다. 스팸함도 확인해 주세요.'
                : '비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.'}
          </Notice>
          {route === 'forgot' && <Button primary label="메일 링크로 재설정" onPress={() => open('reset')} />}
          <Button label="로그인으로 돌아가기" onPress={() => open('login')} />
        </Panel>
      ) : (
        <Panel>
          {route === 'signup' && (
            <Field
              label="이름"
              editable={editable}
              inputRef={nameRef}
              value={name}
              onChangeText={change(setName)}
              autoComplete="name"
            />
          )}
          {route === 'reset' ? (
            <>
              <Copy tone="muted">메일의 링크를 복사해 붙여넣으세요. 링크는 저장하지 않습니다.</Copy>
              <Field
                label="재설정 링크"
                editable={editable}
                inputRef={linkRef}
                value={link}
                onChangeText={change(setLink)}
                secureTextEntry
                autoComplete="off"
                importantForAutofill="no"
              />
            </>
          ) : (
            <Field
              label="이메일"
              placeholder="name@example.com"
              inputRef={addressRef}
              editable={editable}
              value={address}
              onChangeText={change(setAddress)}
              autoComplete="email"
              keyboardType="email-address"
              returnKeyType={route === 'forgot' ? 'done' : 'next'}
              onSubmitEditing={route === 'forgot' ? submit : () => passwordRef.current?.focus()}
            />
          )}
          {route !== 'forgot' && (
            <Field
              label={route === 'reset' ? '새 비밀번호' : '비밀번호'}
              inputRef={passwordRef}
              value={secret}
              editable={editable}
              onChangeText={change(setSecret)}
              secureTextEntry
              autoComplete={route === 'login' ? 'current-password' : 'new-password'}
              placeholder="8자 이상"
              onSubmitEditing={submit}
            />
          )}
          {route === 'login' &&
            (vault ? (
              <Toggle label="로그인 유지" value={remember} change={setRemember} disabled={!editable} />
            ) : (
              <Copy tone="muted" kind="label">
                웹 미리보기에서는 새로고침하면 로그아웃됩니다.
              </Copy>
            ))}
          <Feedback action={action} />
          <Button
            label={route === 'forgot' ? '재설정 메일 요청' : authTitles[route]}
            primary
            onPress={submit}
            disabled={action.disabled}
          />
          {route === 'login' && (
            <View style={styles.row}>
              <Button label="회원가입" onPress={() => open('signup')} disabled={!editable} />
              <Button label="비밀번호 찾기" onPress={() => open('forgot')} disabled={!editable} />
            </View>
          )}
          {route === 'forgot' && (
            <Button label="이미 메일을 받았어요" onPress={() => open('reset')} disabled={!editable} />
          )}
          {route === 'reset' && (
            <Button label="새 링크 요청" onPress={() => open('forgot')} disabled={!editable} />
          )}
        </Panel>
      )}
    </Page>
  );
}
