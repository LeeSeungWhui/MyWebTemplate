/**
 * 파일명: src/features/tasks/taskKeywordSchema.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: URL과 필터 폼에서 Python str.strip()과 같은 범위의 공백만 제거
 */

import { zod } from '../../lib/schema.ts';
import { trimTaskSearch } from './trimTaskSearch.ts';

const taskKeywordSchema = zod
  .string()
  .transform(trimTaskSearch)
  .pipe(zod.string().max(100, '검색어는 100자 이하로 입력해 주세요.'));

export { taskKeywordSchema };
