/**
 * 파일명: src/features/tasks/taskStatusOptionList.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 상태 선택 항목
 */

import type { SelectOption } from '@myweb/ui/Select';
import { taskStatusLabelMap } from './taskStatusLabelMap.ts';
import { taskStatusSchema } from './taskStatusSchema.ts';

const taskStatusOptionList: SelectOption[] = taskStatusSchema.options.map((statusValue) => ({
  value: statusValue,
  label: taskStatusLabelMap[statusValue],
}));

export { taskStatusOptionList };
