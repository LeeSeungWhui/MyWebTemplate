/**
 * 파일명: src/components/Stat.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 지표와 설명 표시
 */

type StatProps = { label: string; value: string | number; hint?: string };

/** @description 지표명, 값 및 비교 기준을 의미 구조로 표시 */
function Stat({ label, value, hint }: StatProps) {
  return (
    <dl className="min-w-0 space-y-1.5 rounded-lg border border-line bg-surface p-5 shadow-xs wrap-anywhere">
      <dt className="text-xs font-medium text-muted">{label}</dt>
      <dd className="text-heading font-semibold tracking-tight tabular-nums">{value}</dd>
      {hint && <dd className="text-xs text-muted">{hint}</dd>}
    </dl>
  );
}

export { Stat };
