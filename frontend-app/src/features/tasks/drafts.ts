/**
 * 파일명: src/features/tasks/drafts.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 초안과 저장 요청에 보낼 변경 항목
 */

import type { Attempt } from '../../lib/attempt.ts';
import type { TaskStatus } from './taskStatus.ts';

/** 편집하는 업무 항목 */
interface Draft {
  /** 제목 */
  taskNm: string;
  /** 설명 */
  taskDesc: string;
  /** 상태 */
  taskSt: TaskStatus;
  /** 태그. 표시만 하고 수정 요청에는 넣지 않는다. */
  tagJson: string[];
  /** 10진수 문자열 금액 */
  taskAmt: string;
}

/** 저장하지 않은 편집 하나 */
interface LocalDraft {
  /** 편집을 시작할 때의 업무. 나중에 다시 조회한 값은 수정으로 보지 않는다. */
  saved: Draft;
  /** 화면의 현재 입력 */
  fields: Draft;
  /** 실패한 저장이 보낸 항목 */
  sent?: Partial<Draft>;
  /** 등록 재시도 키 */
  attempt: Attempt;
}

/** 작업 공간에서 연 업무. null은 목록, new는 등록 */
type Selection = number | 'new' | null;
type Open = NonNullable<Selection>;
/** 로그인한 회원이 내비게이션 위에서 가지며 메모리에만 있다. */
type Drafts = Map<Open, LocalDraft>;

/**
 * @description 업무에서 편집 항목만 옮긴 초안
 * @param item - 저장된 업무. 생략하면 새 업무
 * @returns 편집을 시작할 값
 * @throws 없음
 */
const taskDraft = (item?: Draft): Draft => {
  if (!item) return { taskNm: '', taskDesc: '', taskSt: 'ready', taskAmt: '0', tagJson: [] };
  const { taskNm, taskDesc, taskSt, tagJson, taskAmt } = item;
  return { taskNm, taskDesc, taskSt, tagJson, taskAmt };
};

/**
 * @description 이번 편집이 바꾼 항목만 골라 다른 기기의 최신 값을 지키는 수정 요청.
 * 실패한 저장도 반영됐을 수 있어 그때 보낸 항목은 되돌렸어도 다시 보낸다. Backend가 설명의 앞뒤 공백을 지운다.
 * @param saved - 편집을 시작할 때의 업무
 * @param draft - 저장할 입력
 * @param sent - 앞서 실패한 저장이 보낸 항목
 * @returns 바뀐 항목. 태그는 포함하지 않는다.
 * @throws 없음
 */
const taskChanges = (saved: Draft, draft: Draft, sent: Partial<Draft> = {}): Partial<Omit<Draft, 'tagJson'>> => ({
  ...('taskNm' in sent || draft.taskNm !== saved.taskNm ? { taskNm: draft.taskNm } : {}),
  ...('taskDesc' in sent || (draft.taskDesc !== saved.taskDesc && draft.taskDesc.trim() !== saved.taskDesc)
    ? { taskDesc: draft.taskDesc }
    : {}),
  ...('taskSt' in sent || draft.taskSt !== saved.taskSt ? { taskSt: draft.taskSt } : {}),
  ...('taskAmt' in sent || draft.taskAmt !== saved.taskAmt ? { taskAmt: draft.taskAmt } : {}),
});

export type { Draft, Drafts, Open, Selection };
export { taskChanges, taskDraft };
