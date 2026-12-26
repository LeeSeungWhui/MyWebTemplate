/**
 * 파일명: src/features/tasks/TaskRow.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 목록과 최근 업무의 한 행
 */

import { useContext } from 'react';
import { View } from 'react-native';
import { Button, Copy, Palette, styles } from '../../lib/ui.tsx';
import { formatAmount } from './taskAmount.ts';
import { taskDate } from './taskDate.ts';
import { statuses, type TaskStatus } from './taskStatus.ts';

/** 행에 보일 업무 항목 */
interface TaskRowItem {
  /** 제목 */
  taskNm: string;
  /** 상태 */
  taskSt: TaskStatus;
  /** 10진수 문자열 금액 */
  taskAmt: string;
  /** 등록 시각(UTC) */
  insertDt: string;
}

/** 업무 행 계약 */
interface TaskRowProps {
  /** 보여 줄 업무 */
  item: TaskRowItem;
  /** 상세 열기 */
  open: () => void;
}

/**
 * @description 상태·등록일·제목·금액을 보이고 상세를 여는 행
 * @param props - 업무와 여는 동작
 * @returns 구분선이 있는 업무 한 건
 * @throws 없음
 */
const TaskRow = ({ item, open }: TaskRowProps) => {
  /* 1. 상수 ======================================================================================================================= */

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */
  const c = useContext(Palette);

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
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
};

export { TaskRow };
