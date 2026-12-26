/**
 * 파일명: src/features/workspace/Home.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: SCR-18 게스트와 회원의 홈
 */

import Feather from '@expo/vector-icons/Feather';
import { type ReactNode, useContext } from 'react';
import { StyleSheet, View } from 'react-native';
import { brand } from '../../api/runtime.ts';
import { Button, Copy, Notice, Page, Palette, Panel, styles } from '../../lib/ui.tsx';
import type { Destination } from './destination.ts';

const layout = StyleSheet.create({
  mark: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  intro: { gap: 16, paddingVertical: 16 },
});

/** 홈에 보일 세션 정보 */
interface HomeSession {
  /** 기기에 저장하지 못했을 때의 안내. 없으면 빈 문자열 */
  warning: string;
}

/** 홈에 보일 회원 */
interface HomeMember {
  /** 이메일 */
  username: string;
  /** 현재 세션 */
  session: HomeSession;
}

/** 홈 화면 계약 */
interface HomeProps {
  /** 로그인한 회원. 게스트면 생략 */
  member?: HomeMember;
  /** 로그아웃·만료 결과. 없으면 빈 문자열 */
  notice: string;
  /** 화면 모드 선택기 */
  themePicker: ReactNode;
  /** 작업 공간의 탭 열기. 게스트면 로그인부터 연다. */
  open: (target: Destination) => void;
  /** 회원가입 열기 */
  signup: () => void;
  /** 로그아웃 */
  logout: () => void;
}

/**
 * @description 앱 소개와 화면 모드, 게스트 또는 회원의 시작 동작
 * @param props - 회원과 이동 동작
 * @returns 홈 화면
 * @throws 없음
 */
const Home = ({ member, notice, themePicker, open, signup, logout }: HomeProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const c = useContext(Palette);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <Page>
      <View style={styles.split}>
        <View style={[layout.mark, { backgroundColor: c.accent }]}>
          <Feather name="check-square" color={c.onAccent} size={29} />
        </View>
        {themePicker}
      </View>
      <View style={layout.intro}>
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
        <Button label="대시보드" primary icon="grid" onPress={() => open('dashboard')} />
        {member ? (
          <View style={styles.row}>
            <Button label="내 업무" icon="list" onPress={() => open('tasks')} />
            <Button label="설정" icon="settings" onPress={() => open('settings')} />
            <Button label="로그아웃" onPress={logout} />
          </View>
        ) : (
          <>
            <Button label="로그인" onPress={() => open('dashboard')} />
            <Button label="회원가입" onPress={signup} />
          </>
        )}
      </Panel>
    </Page>
  );
};

export { Home };
