import { useContext, useEffect, useState, type ReactNode } from 'react';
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
interface WorkspaceProps {
  session: Session;
  revision: number;
  drafts: Drafts;
  writable: boolean;
  initial: Destination;
  username: string;
  themePicker: ReactNode;
  home: () => void;
  logout: () => void;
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
}: WorkspaceProps) {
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
