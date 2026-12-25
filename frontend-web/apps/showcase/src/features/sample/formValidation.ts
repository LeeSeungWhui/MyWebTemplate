/**
 * 파일명: src/features/sample/formValidation.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 업무 신청 폼의 팀·일정·메모 입력 검사
 */

import { showcaseFixtureObj } from '../../fixtures/overview.ts';
import { zod } from '../../lib/schema.ts';

const formValidation = zod.object({
  team: zod.enum(showcaseFixtureObj.channelOptionList, { error: '목록에서 팀을 선택해 주세요.' }),
  priority: zod.enum(['normal', 'urgent']),
  date: zod.iso.date({ error: '날짜를 입력해 주세요.' }),
  time: zod.iso.time({ precision: -1, error: '시간을 입력해 주세요.' }),
  isReminder: zod.boolean(),
  note: zod
    .string()
    .check(
      zod.trim(),
      zod.minLength(1, '신청 메모를 입력해 주세요.'),
      zod.maxLength(2000, '신청 메모는 2000자 이하여야 합니다.'),
    ),
});

export { formValidation };
