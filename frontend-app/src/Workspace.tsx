import { useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';
import type { Session } from './api/session.ts';
import { useLoad } from './hooks.ts';
import { formatAmount, statuses, type Destination } from './model.ts';
import { Settings } from './Settings.tsx';
import { TaskRow, Tasks, type Drafts, type Selection } from './Tasks.tsx';
import { Button, Choices, Copy, LoadState, Notice, Page, Palette, Panel, Shown, styles } from './ui.tsx';

const tabs = { dashboard: '요약', tasks: '내 업무', settings: '설정' };
const layout = StyleSheet.create({
  nav: { paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1, gap: 8 },
  hidden: { display: 'none' },
  metric: { flexGrow: 1, flexBasis: 180, gap: 6 },
});
export type ScreenProps = { session: Session; revision: number };
function Dashboard({ session, revision, open }: { open: (target: Selection) => void } & ScreenProps) {
  const load = useLoad(
    useCallback((signal: AbortSignal) => session.overview(signal), [session]),
    revision,
  );
  const { refresh } = load;
  const data = load.data;
  return (
    <Page>
      <View style={styles.split}>
        <Copy kind="title">대시보드</Copy>
        <Button icon="refresh-cw" label="새로고침" disabled={load.pending} onPress={refresh} />
      </View>
      <Notice>{session.warning}</Notice>
      <LoadState load={load} />
      {data && (
        <>
          <Panel>
            <View style={styles.row}>
              <View style={layout.metric}>
                <Copy tone="muted" kind="label">
                  전체 업무
                </Copy>
                <Copy kind="hero">{data.stats.totalCount}건</Copy>
              </View>
              <View style={layout.metric}>
                <Copy tone="muted" kind="label">
                  총 금액
                </Copy>
                <Copy kind="title" tone="accent">
                  {formatAmount(data.stats.totalTaskAmt)}원
                </Copy>
              </View>
            </View>
            {data.stats.taskStSummaryList.map((row) => (
              <View style={styles.split} key={row.taskSt}>
                <Copy>
                  {statuses[row.taskSt]} · {row.taskCnt}건
                </Copy>
                <Copy tone="muted">{formatAmount(row.taskAmtSum)}원</Copy>
              </View>
            ))}
          </Panel>
          <View style={styles.split}>
            <Copy kind="heading">최근 업무</Copy>
            <Button label="업무 등록" primary icon="plus" onPress={() => open('new')} />
          </View>
          {data.recent.length ? (
            <Panel>
              {data.recent.map((item) => (
                <TaskRow key={item.taskId} item={item} open={() => open(item.taskId)} />
              ))}
            </Panel>
          ) : (
            <Copy tone="muted">등록한 업무가 없습니다. 첫 업무를 추가하세요.</Copy>
          )}
          <Button label="모든 업무 보기" onPress={() => open(null)} />
        </>
      )}
    </Page>
  );
}

export function Workspace({
  session,
  drafts,
  initial,
  revision,
  writable,
  username,
  themePicker,
  home,
  logout,
}: ScreenProps & {
  drafts: Drafts;
  writable: boolean;
  initial: Destination;
  username: string;
  themePicker: ReactNode;
  home: () => void;
  logout: () => void;
}) {
  const c = useContext(Palette);
  const [tab, setTab] = useState(initial);
  const [visited, setVisited] = useState(() => new Set([initial]));
  const [changes, setChanges] = useState(0);
  const [selection, select] = useState<Selection>(null);
  const [writing, setWriting] = useState(false);
  function go(next: Destination) {
    setVisited((prev) => (prev.has(next) ? prev : new Set([...prev, next])));
    setTab(next);
  }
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
}
