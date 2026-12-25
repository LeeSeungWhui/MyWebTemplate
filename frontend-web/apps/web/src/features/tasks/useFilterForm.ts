/**
 * 파일명: src/features/tasks/useFilterForm.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: URL 필터가 화면 밖에서 바뀔 때만 필터 폼을 새로 여는 상태
 */

import { useImmer } from 'use-immer';
import type { TaskStatus } from './taskStatusList.ts';

/** URL에 적용된 필터. 쪽 번호는 폼과 무관하므로 포함하지 않음 */
interface TaskFilterValues {
  /** 검색어 */
  q?: string;
  /** 진행 상태 */
  taskSt?: TaskStatus;
  /** 쪽 크기 */
  pageSize?: number;
}

/** 폼을 새로 열지 판단하는 값 */
interface FilterFormState {
  /** 폼을 새로 열 때마다 커지는 키 */
  formKey: number;
  /** 현재 폼을 연 값 */
  openedFilters: TaskFilterValues;
  /** 직전 렌더의 URL 필터 */
  urlFilters: TaskFilterValues;
  /** 화면이 스스로 적용해 URL에 도착하기를 기다리는 필터 */
  sentFilterList: TaskFilterValues[];
}

/** 필터 폼에 전달할 값과 화면의 적용 통지 */
interface FilterFormControl {
  /** 필터 폼의 React 키 */
  formKey: number;
  /** 필터 폼의 시작 값 */
  openedFilters: TaskFilterValues;
  /** 스스로 적용할 필터를 기억해 초점과 이어서 입력한 초안을 유지 */
  markSent: (filters: TaskFilterValues) => void;
  /** 이동이 끝남. 도착하지 않은 필터가 남았으면 뒤로가기 등으로 취소된 것이므로 폼을 URL 값으로 되돌림 */
  settleSent: () => void;
  /** 폼 밖의 초기화. URL 도착을 기다리지 않고 새 값으로 다시 엶 */
  reopen: (filters: TaskFilterValues) => void;
}

/**
 * @description 생략한 값을 기본값과 같게 보는 필터 비교
 * @param left - 비교할 필터
 * @param right - 비교할 필터
 * @returns 같은 목록을 뜻하면 참
 * @throws 없음
 */
const isSameFilters = (left: TaskFilterValues, right: TaskFilterValues): boolean =>
  left.q === right.q && left.taskSt === right.taskSt && (left.pageSize ?? 20) === (right.pageSize ?? 20);

/**
 * @description 뒤로가기·링크로 바뀐 필터는 폼을 새로 열고, 스스로 적용한 필터와 쪽 이동은 폼을 유지
 * @param urlFilters - 현재 URL에 적용된 필터
 * @returns 필터 폼의 키·시작 값과 적용 통지
 * @throws 없음
 */
const useFilterForm = (urlFilters: TaskFilterValues): FilterFormControl => {
  const [formState, updateFormState] = useImmer<FilterFormState>({
    formKey: 0,
    openedFilters: urlFilters,
    urlFilters,
    sentFilterList: [],
  });

  // 직전 URL과 비교해 렌더 중에 맞춘다. effect로 옮기면 이전 값이 한 번 보인 뒤 폼이 다시 열린다.
  if (!isSameFilters(urlFilters, formState.urlFilters)) {
    updateFormState((formDraft) => {
      const sentIndex = formDraft.sentFilterList.findLastIndex((sentFilters) => isSameFilters(sentFilters, urlFilters));
      formDraft.urlFilters = urlFilters;
      if (sentIndex >= 0) {
        formDraft.sentFilterList.splice(0, sentIndex + 1);
        return;
      }
      formDraft.formKey += 1;
      formDraft.openedFilters = urlFilters;
      formDraft.sentFilterList = [];
    });
  }

  return {
    formKey: formState.formKey,
    openedFilters: formState.openedFilters,
    markSent: (filters) =>
      updateFormState((formDraft) => {
        // 현재 필터를 다시 적용하면 앞서 보낸 이동은 취소되고 URL은 그대로다.
        if (isSameFilters(filters, formDraft.urlFilters)) formDraft.sentFilterList = [];
        else formDraft.sentFilterList.push(filters);
      }),
    settleSent: () =>
      updateFormState((formDraft) => {
        if (!formDraft.sentFilterList.length) return;
        formDraft.formKey += 1;
        formDraft.openedFilters = formDraft.urlFilters;
        formDraft.sentFilterList = [];
      }),
    reopen: (filters) =>
      updateFormState((formDraft) => {
        formDraft.formKey += 1;
        formDraft.openedFilters = filters;
        formDraft.sentFilterList.push(filters);
      }),
  };
};

export type { TaskFilterValues };
export { useFilterForm };
