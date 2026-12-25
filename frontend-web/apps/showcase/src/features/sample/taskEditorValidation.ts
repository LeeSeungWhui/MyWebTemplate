/**
 * 파일명: src/features/sample/taskEditorValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 예제 업무의 제목·상태 검사
 */

import { workItemFixtureObj } from '../../fixtures/workItems.ts';
import { zod } from '../../lib/schema.ts';

const taskEditorValidation = zod.object({
  id: zod.string(),
  title: zod
    .string()
    .check(
      zod.trim(),
      zod.minLength(1, '업무 제목을 입력해 주세요.'),
      zod.maxLength(100, '업무 제목은 100자 이하여야 합니다.'),
    ),
  status: zod.enum(workItemFixtureObj.workStatusList),
});

export { taskEditorValidation };
