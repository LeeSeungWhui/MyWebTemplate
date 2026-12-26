/**
 * 파일명: src/features/settings/Settings.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-26 프로필·알림·화면 모드와 웹 보안 설정 안내
 */

import { type ComponentRef, type ReactNode, useCallback, useRef, useState } from 'react';
import { Linking, type TextInput, View } from 'react-native';
import { core } from '../../api/runtime.ts';
import type { Session } from '../../api/session.ts';
import { Failure } from '../../lib/failure.ts';
import { useAction, useLoad, useValidation } from '../../lib/hooks.ts';
import { Button, Copy, Feedback, Field, LoadState, Page, Panel, styles, Toggle } from '../../lib/ui.tsx';
import { checkName } from '../auth/accountInput.ts';
import { type Preferences, preferences } from './preferences.ts';
import { securityPage } from './securityPage.ts';

/** 설정 화면 계약 */
interface SettingsProps {
  /** 회원 세션 */
  session: Session;
  /** 올리면 다시 조회하는 번호 */
  revision: number;
  /** 저장 가능 여부. 복귀 확인 중이거나 실패하면 false */
  writable: boolean;
  /** 이메일 */
  username: string;
  /** 화면 모드 선택기 */
  themePicker: ReactNode;
  /** 로그아웃 */
  logout: () => void;
}

/**
 * @description 이름과 알림을 따로 저장하고, 비밀번호 변경은 Core 웹으로 보내는 설정
 * @param props - 회원 상태와 화면 모드 선택기
 * @returns 설정 화면
 * @throws 없음
 */
const Settings = ({ session, revision, writable, username, themePicker, logout }: SettingsProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */
  const load = useLoad(
    useCallback((signal: AbortSignal) => session.profile(signal), [session]),
    revision,
  );
  const { refresh, data } = load;

  /* 3. UI·폼 ====================================================================================================================== */
  const nameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [name, setName] = useState<string>();
  const [draft, setDraft] = useState<Partial<Preferences>>({});

  /* 4. 커스텀 훅 ================================================================================================================== */
  const profile = useAction();
  const notifications = useAction();
  const security = useAction();
  const validate = useValidation();

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  const saving = profile.busy || notifications.busy;
  const blocked = saving || load.pending || !writable;
  const accountName = name ?? data?.userNm ?? '';
  const values = data ? { ...preferences(data), ...draft } : undefined;
  return (
    <Page>
      <View style={styles.split}>
        <Copy kind="title">설정</Copy>
        <Button label="로그아웃" icon="log-out" onPress={logout} />
      </View>
      <Copy tone="muted">{username}</Copy>
      <LoadState load={load} />
      {data && values && (
        <>
          <Panel>
            <Copy kind="heading">프로필</Copy>
            <Copy tone="muted">아이디 · {data.userId}</Copy>
            <Copy tone="muted">이메일 · {data.emailTxt}</Copy>
            <Copy tone="muted">권한 · {data.roleCd}</Copy>
            <Field
              label="이름"
              inputRef={nameRef}
              value={accountName}
              editable={!saving}
              autoComplete="name"
              onChangeText={(text) => {
                setName(text);
                profile.clear();
              }}
            />
            <Feedback action={profile} />
            <Button
              label="프로필 저장"
              primary
              disabled={blocked || profile.disabled}
              onPress={() =>
                void profile.submit(async () => {
                  const userNm = validate(checkName(accountName), '이름은 2~80자로 입력해 주세요.', nameRef);
                  if (userNm === undefined) return;
                  const result = await session.update({ userNm });
                  load.publish(result);
                  setName(undefined);
                  refresh();
                  return '이름을 저장했습니다.';
                })
              }
            />
          </Panel>
          <Panel>
            <Copy kind="heading">알림 설정</Copy>
            {(['emailNotifyYn', 'smsNotifyYn', 'pushNotifyYn'] as const).map((key, index) => (
              <Toggle
                key={key}
                label={['이메일 수신', '문자 수신', '푸시 수신'][index] ?? key}
                value={values[key]}
                disabled={saving}
                change={(next) => {
                  notifications.clear();
                  setDraft((prev) => ({ ...prev, [key]: next }));
                }}
              />
            ))}
            <Feedback action={notifications} />
            <Button
              label="알림 설정 저장"
              primary
              disabled={blocked || notifications.disabled}
              onPress={() =>
                void notifications.submit(async () => {
                  const result = await session.update(preferences(values));
                  load.publish(result);
                  setDraft({});
                  refresh();
                  return '알림 설정을 저장했습니다.';
                })
              }
            />
          </Panel>
        </>
      )}
      <Panel>
        <Copy kind="heading">화면 모드</Copy>
        {themePicker}
      </Panel>
      <Panel>
        <Copy kind="heading">비밀번호 변경</Copy>
        <Copy tone="muted">
          비밀번호 변경 및 모든 기기 로그아웃은 기본 브라우저의 웹 보안 설정에서 진행합니다. 기본 브라우저에서 웹에
          별도로 로그인해 주세요. 앱의 로그인 정보는 전달하지 않습니다.
        </Copy>
        <Feedback action={security} />
        <Button
          label="웹 보안 설정 열기"
          icon="external-link"
          disabled={security.disabled}
          onPress={() =>
            void security.submit(async () => {
              try {
                await Linking.openURL(securityPage(core));
              } catch {
                throw new Failure('브라우저를 열지 못했습니다. 연결 상태를 확인해 주세요.');
              }
            })
          }
        />
      </Panel>
    </Page>
  );
};

export { Settings };
