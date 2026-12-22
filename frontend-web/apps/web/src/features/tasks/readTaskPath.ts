/**
 * 파일명: src/features/tasks/readTaskPath.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 상세·수정·삭제 작업의 대상 번호 확인
 */

/** 업무 경로 변수 */
interface TaskPath {
  /** 대상 업무 번호 */
  dataNo: number;
}

/**
 * @description 양의 안전한 정수로 된 업무 번호만 경로에 사용
 * @param path - 업무 경로 변수
 * @returns 승인한 경로 변수
 * @throws 잘못된 대상 번호 거절
 */
const readTaskPath = (path: TaskPath): TaskPath => {
  const { dataNo } = path;
  if (!Number.isSafeInteger(dataNo) || dataNo <= 0 || 'dataId' in path) throw new Error('Invalid task ID');
  return { dataNo };
};

export type { TaskPath };
export { readTaskPath };
