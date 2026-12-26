/**
 * 파일명: src/features/tasks/taskDate.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 업무 등록일 표시
 */

/**
 * @description UTC 시각을 기기 시간대의 날짜로 바꾼 등록일
 * @param insertDt - 서버의 UTC 시각
 * @returns YYYY-MM-DD
 * @throws 없음
 */
const taskDate = (insertDt: string) => {
  const date = new Date(insertDt);
  const two = (part: number) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
};

export { taskDate };
