/**
 * 파일명: src/features/tasks/taskAmountFormat.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 업무 금액의 공용 표시 형식
 */

const taskAmountFormat = new Intl.NumberFormat('ko-KR', { maximumSignificantDigits: 21 });

export { taskAmountFormat };
