import { useContext, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import { brand } from '../../api/runtime.ts';
import { Button, Copy, Notice, Page, Palette, Panel, styles } from '../../lib/ui.tsx';
import type { Destination } from './destination.ts';

const layout = StyleSheet.create({
  mark: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  intro: { gap: 16, paddingVertical: 16 },
});
interface HomeProps {
  // Absent for a guest.
  member?: { username: string; session: { warning: string } };
  notice: string;
  themePicker: ReactNode;
  open: (target: Destination) => void;
  signup: () => void;
  logout: () => void;
}
export function Home({ member, notice, themePicker, open, signup, logout }: HomeProps) {
  const c = useContext(Palette);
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
}
