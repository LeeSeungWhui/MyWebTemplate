/**
 * 파일명: src/components/Icon.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 작은 상태와 방향 표시
 */

const symbols = {
  check: '✓',
  close: '×',
  previous: '‹',
  next: '›',
  info: 'ℹ',
  warning: '!',
  error: '✕',
  up: '↑',
  copy: '⧉',
  menu: '☰',
};

type IconProps = { name: keyof typeof symbols; label?: string };

/** @description 접근 가능 이름을 선택적으로 제공하는 텍스트 기호 */
function Icon({ name, label }: IconProps) {
  if (!label) return <span aria-hidden="true">{symbols[name]}</span>;
  return (
    <span role="img" aria-label={label}>
      {symbols[name]}
    </span>
  );
}

export { Icon };
