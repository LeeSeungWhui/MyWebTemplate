import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Session } from '../../api/session.ts';
import { useLoad } from '../../lib/hooks.ts';
import { Button, Copy, LoadState, Notice, Page, Panel, styles } from '../../lib/ui.tsx';
import type { Selection } from '../tasks/drafts.ts';
import { formatAmount } from '../tasks/taskAmount.ts';
import { TaskRow } from '../tasks/TaskRow.tsx';
import { statuses } from '../tasks/taskStatus.ts';

const layout = StyleSheet.create({
  metric: { flexGrow: 1, flexBasis: 180, gap: 6 },
});
interface DashboardProps {
  session: Session;
  revision: number;
  open: (target: Selection) => void;
}
export function Dashboard({ session, revision, open }: DashboardProps) {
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
