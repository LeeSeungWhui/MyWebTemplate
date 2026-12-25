/**
 * 파일명: src/components/toneClassMap.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 안내·라벨·오버레이 기호가 공유하는 상태별 색상 클래스
 */

const toneClassMap: { neutral: string; info: string; success: string; warning: string; error: string } = {
  neutral: 'border-line bg-surface-subtle text-muted',
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

export { toneClassMap };
