/**
 * 파일명: src/features/workspace/Workspace.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 요약·내 업무·설정 탭과 Android 뒤로가기
 */

import { type ReactNode, useContext, useEffect, useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import type { Session } from '../../api/session.ts';
import { Button, Choices, Palette, Shown, styles } from '../../lib/ui.tsx';
import { Settings } from '../settings/Settings.tsx';
import type { Drafts, Selection } from '../tasks/drafts.ts';
import { Tasks } from '../tasks/Tasks.tsx';
import { Dashboard } from './Dashboard.tsx';
import type { Destination } from './destination.ts';

const tabs = { dashboard: '요약', tasks: '내 업무', settings: '설정' };
const layout = StyleSheet.create({
  nav: { paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, gap: 8 },
  hidden: { display: 'none' },
});

/** 작업 공간 계약 */
interface WorkspaceProps {
  /** 회원 세션 */
  session: Session;
  /** 복귀 확인에 성공할 때마다 오르는 번호 */
  revision: number;
  /** 회원의 저장하지 않은 업무 */
  drafts: Drafts;
  /** 저장·삭제 가능 여부. 복귀 확인 중이거나 실패하면 false */
  writable: boolean;
  /** 처음 열 탭 */
  initial: Destination;
  /** 이메일 */
  username: string;
  /** 화면 모드 선택기 */
  themePicker: ReactNode;
  /** 홈으로 이동 */
  home: () => void;
  /** 로그아웃 */
  logout: () => void;
}

/**
 * @description 방문한 탭을 유지하는 회원 작업 공간. 저장하는 동안에는 이동을 막는다.
 * @param props - 회원 상태와 이동 동작
 * @returns 탭과 현재 화면
 * @throws 없음
 */
const Workspace = ({
  session,
  drafts,
  initial,
  revision,
  writable,
  username,
  themePicker,
  home,
  logout,
}: WorkspaceProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const c = useContext(Palette);
  const [tab, setTab] = useState(initial);
  const [visited, setVisited] = useState(() => new Set([initial]));
  const [changes, setChanges] = useState(0);
  const [selection, select] = useState<Selection>(null);
  const [writing, setWriting] = useState(false);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */
  /**
   * @description 탭 전환과 첫 방문 기록
   * @param next - 열 탭
   * @returns 없음
   * @throws 없음
   */
  const go = (next: Destination) => {
    setVisited((prev) => (prev.has(next) ? prev : new Set([...prev, next])));
    setTab(next);
  };

  /* 6. useEffect ================================================================================================================== */
  /** @description Android 뒤로가기: 저장 중이면 무시 → 편집기 닫기 → 요약 탭 → 작업 공간 나가기 */
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (writing) return true;
      if (tab === 'tasks' && selection !== null) {
        select(null);
        return true;
      }
      if (tab !== 'dashboard') {
        go('dashboard');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [selection, tab, writing]);

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <View style={styles.flex}>
      <View style={[layout.nav, { backgroundColor: c.surface, borderColor: c.line }]}>
        <View style={styles.split}>
          <Button compact label="홈" icon="home" onPress={home} disabled={writing} />
          <Choices options={tabs} value={tab} choose={go} disabled={writing} />
        </View>
      </View>
      {visited.has('dashboard') && (
        <View style={tab === 'dashboard' ? styles.flex : layout.hidden}>
          <Shown.Provider value={tab === 'dashboard'}>
            <Dashboard
              session={session}
              revision={revision + changes}
              open={(target) => {
                select(target);
                go('tasks');
              }}
            />
          </Shown.Provider>
        </View>
      )}
      {visited.has('tasks') && (
        <View style={tab === 'tasks' ? styles.flex : layout.hidden}>
          <Shown.Provider value={tab === 'tasks'}>
            <Tasks
              session={session}
              drafts={drafts}
              revision={revision}
              writable={writable}
              selection={selection}
              select={select}
              setWriting={setWriting}
              changed={() => setChanges((n) => n + 1)}
            />
          </Shown.Provider>
        </View>
      )}
      {visited.has('settings') && (
        <View style={tab === 'settings' ? styles.flex : layout.hidden}>
          <Shown.Provider value={tab === 'settings'}>
            <Settings
              session={session}
              revision={revision}
              writable={writable}
              username={username}
              themePicker={themePicker}
              logout={logout}
            />
          </Shown.Provider>
        </View>
      )}
    </View>
  );
};

export { Workspace };
