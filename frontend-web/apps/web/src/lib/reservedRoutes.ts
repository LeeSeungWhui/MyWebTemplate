/**
 * 파일명: src/lib/reservedRoutes.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 승인된 보호 화면 복귀 경로만 남기는 내부 경로 정책
 */

const DASHBOARD_PAGE = '/dashboard';
const RETURN_PATH_LIST = [DASHBOARD_PAGE, '/dashboard/tasks', '/dashboard/settings'];

/**
 * @description 허용된 보호 페이지의 경로 및 검색값만 유지하는 복귀 위치
 * @param value - 라우터가 전달한 복귀 후보
 * @returns 승인된 내부 경로 또는 대시보드 기본값
 * @throws 없음
 */
const sanitizeInternalPath = (value: string | undefined): string => {
  if (!value || /[\\#]|[^!-~]/.test(value)) return DASHBOARD_PAGE;
  const [path] = value.split('?', 1);
  return RETURN_PATH_LIST.includes(path) ? value : DASHBOARD_PAGE;
};

export { sanitizeInternalPath };
