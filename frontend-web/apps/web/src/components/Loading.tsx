/**
 * 파일명: src/components/Loading.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 대기 상태의 접근 가능한 공지
 */

/** @description 애니메이션 선호 설정을 존중하는 진행 알림 */
function Loading({ label = '불러오는 중입니다.' }: { label?: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm text-muted">
      <span
        aria-hidden="true"
        className="size-4 shrink-0 rounded-full border-2 border-accent-border border-t-accent motion-safe:animate-spin"
      />
      {label}
    </p>
  );
}

export { Loading };
