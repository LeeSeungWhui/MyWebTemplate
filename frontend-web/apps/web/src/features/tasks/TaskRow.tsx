/**
 * 파일명: src/features/tasks/TaskRow.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 한 행과 펼친 상세
 */

import { Badge } from '@myweb/ui/Badge';
import { Button } from '@myweb/ui/Button';
import { Icon } from '@myweb/ui/Icon';
import type { JSX } from 'react';
import { formatDecimal } from '../../lib/formatDecimal.ts';
import type { Task } from './readTask.ts';
import { TaskDetails } from './TaskDetails.tsx';
import { taskRowClassName } from './taskRowClassName.ts';
import { taskStatusLabelMap } from './taskStatusLabelMap.ts';
import { taskStatusToneMap } from './taskStatusToneMap.ts';

/** 업무 행 계약 */
interface TaskRowProps {
  /** 표시할 업무 */
  task: Task;
  /** 상세를 펼쳤는지 여부 */
  isExpanded: boolean;
  /** 같은 업무의 수정 창이 열렸는지 여부 */
  isEditing: boolean;
  /** 다른 삭제가 끝날 때까지 관리 버튼을 잠글지 여부 */
  isLocked: boolean;
  /** 상세 펼침 전환 */
  onToggle: (taskId: number) => void;
  /** 수정 창 열기 */
  onEdit: (taskId: number) => void;
  /** 삭제 확인창 열기 */
  onDelete: (taskId: number) => void;
  /** 상세 조회 중 삭제된 업무와 서버 안내 전달 */
  onMissing: (taskId: number, message: string) => void;
}

/**
 * @description 제목으로 상세를 펼치고 수정·삭제를 시작하는 업무 행
 * @param props - 업무와 표시 상태·행 동작
 * @returns 업무 목록 항목
 * @throws 없음
 */
const TaskRow = ({
  task,
  isExpanded,
  isEditing,
  isLocked,
  onToggle,
  onEdit,
  onDelete,
  onMissing,
}: TaskRowProps): JSX.Element => {
  /* 1. 상수 ======================================================================================================================= */
  const detailsId = `task-details-${task.taskId}`;

  /* 2. 서버 데이터 ================================================================================================================ */

  /* 3. UI·폼 ====================================================================================================================== */

  /* 4. 커스텀 훅 ================================================================================================================== */

  /* 5. 함수 ======================================================================================================================= */

  /* 6. useEffect ================================================================================================================== */

  /* 7. 렌더링 ===================================================================================================================== */
  return (
    <li
      className={`grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-y-2 py-3 tablet:py-2.5 ${taskRowClassName}`}
    >
      <Button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={detailsId}
        tone="link"
        size="sm"
        onClick={() => onToggle(task.taskId)}
        className="group min-w-0 text-left hover:no-underline!"
      >
        <span className="grid h-4 w-2 shrink-0 place-items-center text-lg leading-none group-aria-expanded:rotate-90">
          <Icon name="next" />
        </span>
        <span className="min-w-0 wrap-anywhere break-keep underline-offset-[0.25rem] group-hover:underline">
          {task.taskNm}
        </span>
      </Button>
      <span>
        <Badge tone={taskStatusToneMap[task.taskSt]}>{taskStatusLabelMap[task.taskSt]}</Badge>
      </span>
      <span className="min-w-0 text-sm tabular-nums wrap-anywhere tablet:text-right">
        <span className="sr-only">금액: </span>
        {formatDecimal(task.taskAmt)}
      </span>
      <div className="flex flex-wrap justify-end gap-1.5">
        <Button
          type="button"
          aria-label={`${task.taskNm} 수정`}
          tone="secondary"
          size="sm"
          disabled={isLocked}
          onClick={() => onEdit(task.taskId)}
        >
          수정
        </Button>
        <Button
          type="button"
          aria-label={`${task.taskNm} 삭제`}
          tone="secondary"
          size="sm"
          disabled={isLocked}
          onClick={() => onDelete(task.taskId)}
        >
          삭제
        </Button>
      </div>
      <div id={detailsId} hidden={!isExpanded} className="col-span-full min-w-0 rounded-md bg-surface-subtle p-4">
        {isExpanded ? <TaskDetails taskId={task.taskId} isEditing={isEditing} onMissing={onMissing} /> : null}
      </div>
    </li>
  );
};

export { TaskRow };
