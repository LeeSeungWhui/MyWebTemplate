/**
 * 파일명: src/features/auth/Auth.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-19–22 로그인·회원가입·비밀번호 찾기·재설정
 */

import { usePreventRemove } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { type ComponentRef, useRef, useState } from 'react';
import { type TextInput, View } from 'react-native';
import { core, registration, vault } from '../../api/runtime.ts';
import type { Credentials } from '../../api/session.ts';
import { Attempt } from '../../lib/attempt.ts';
import { useAction, useValidation } from '../../lib/hooks.ts';
import { Button, Copy, Feedback, Field, Notice, Page, Panel, styles, Toggle } from '../../lib/ui.tsx';
import { checkEmail, checkName, checkPassword } from './accountInput.ts';
import { type AuthRoute, authTitles } from './authRoutes.ts';
import { checkResetLink } from './resetLink.ts';

/** 인증 화면 계약 */
interface AuthProps {
  /** 보여 줄 화면 */
  route: AuthRoute;
  /** 다른 인증 화면으로 이동 */
  open: (name: AuthRoute) => void;
  /** 로그인. 성공하면 이 화면은 사라진다. */
  login: (body: Credentials) => Promise<void>;
  /** 뒤로 가기 */
  back: () => void;
}

/**
 * @description 네 인증 화면이 함께 쓰는 폼. 첫 입력 오류만 알리고 제출하는 동안 나갈 수 없다.
 * @param props - 화면 종류와 이동 동작
 * @returns 인증 화면
 * @throws 없음
 */
const Auth = ({ route, open, login, back }: AuthProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [secret, setSecret] = useState('');
  const [link, setLink] = useState('');
  const [remember, setRemember] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [attempt] = useState(() => new Attempt());
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const addressRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const linkRef = useRef<ComponentRef<typeof TextInput>>(null);

  /* 4. 커스텀 훅 ================================================================================================================== */
  const action = useAction();
  const validate = useValidation();
  usePreventRemove(action.busy, () => {});

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 입력 변경. 새 멱등 키를 쓰게 하고, 계정이나 링크가 바뀌면 429 대기도 지운다.
   * @param update - 바꿀 입력의 상태 설정 함수
   * @returns 입력칸의 변경 처리 함수
   * @throws 없음
   */
  const change = (update: (value: string) => void) => (text: string) => {
    attempt.edit();
    const accountChanged =
      (update === setAddress && address.trim().toLowerCase() !== text.trim().toLowerCase()) ||
      (update === setLink && link.trim() !== text.trim());
    action.clear(accountChanged);
    update(text);
  };

  /**
   * @description 비밀번호 검사
   * @returns 통과한 비밀번호. 실패하면 undefined
   * @throws 없음
   */
  const readPassword = () => validate(checkPassword(secret), '비밀번호를 8~256자로 입력해 주세요.', passwordRef);

  /**
   * @description 화면 순서대로 검사한 입력의 제출. 성공하면 비밀번호와 링크를 비운다.
   * @returns 없음
   * @throws 없음
   */
  const submit = () => {
    void action.submit(async () => {
      if (route === 'reset') {
        const token = validate(
          checkResetLink(link, core),
          '메일에 있는 올바른 재설정 링크 전체를 입력해 주세요.',
          linkRef,
        );
        if (token === undefined) return;
        const newPassword = readPassword();
        if (newPassword === undefined) return;
        await registration.reset({ token, newPassword });
      } else {
        const signupName =
          route === 'signup' ? validate(checkName(name), '이름은 2~80자로 입력해 주세요.', nameRef) : '';
        if (signupName === undefined) return;
        const email = validate(checkEmail(address), '올바른 이메일 주소를 입력해 주세요.', addressRef);
        if (email === undefined) return;
        if (route === 'login') {
          const password = readPassword();
          if (password === undefined) return;
          await login({ username: email, password, rememberMe: remember });
          return;
        }
        if (route === 'signup') {
          const password = readPassword();
          if (password === undefined) return;
          await registration.signup({ userNm: signupName, emailTxt: email, password }, attempt.id(randomUUID));
        } else {
          await registration.request(email);
        }
      }
      setSecret('');
      setLink('');
      setCompleted(true);
    });
  };

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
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
          {route === 'reset' && <Button label="새 링크 요청" onPress={() => open('forgot')} disabled={!editable} />}
        </Panel>
      )}
    </Page>
  );
};

export { Auth };
