import { useContext } from 'react';
import { View } from 'react-native';
import { Button, Copy, Palette, styles } from '../../lib/ui.tsx';
import { formatAmount } from './taskAmount.ts';
import { taskDate } from './taskDate.ts';
import { statuses } from './taskStatus.ts';

export function TaskRow({
  item,
  open,
}: {
  item: { taskNm: string; taskSt: keyof typeof statuses; taskAmt: string; insertDt: string };
  open: () => void;
}) {
  const c = useContext(Palette);
  return (
    <View style={[styles.divider, { borderColor: c.line }]}>
      <Copy kind="label" tone="accent">
        {statuses[item.taskSt]} · {taskDate(item.insertDt)}
      </Copy>
      <Copy kind="heading">{item.taskNm}</Copy>
      <View style={styles.split}>
        <Copy>{formatAmount(item.taskAmt)}원</Copy>
        <Button compact label="상세 보기" accessibilityLabel={`${item.taskNm} 상세 보기`} onPress={open} />
      </View>
    </View>
  );
}
