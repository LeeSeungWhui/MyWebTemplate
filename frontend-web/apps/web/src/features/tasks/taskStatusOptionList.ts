/**
 * 파일명: src/features/tasks/taskStatusOptionList.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 상태 선택 항목
 */

import type { SelectOption } from '@myweb/ui/Select';
import { taskStatusLabelMap } from './taskStatusLabelMap.ts';
import { taskStatusList } from './taskStatusList.ts';

const taskStatusOptionList: SelectOption[] = taskStatusList.map((statusValue) => ({
  value: statusValue,
  label: taskStatusLabelMap[statusValue],
}));

export { taskStatusOptionList };
