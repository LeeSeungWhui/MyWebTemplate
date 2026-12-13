/**
 * 파일명: src/components/buttonClassName.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 버튼의 강조·크기·호출자 클래스를 합성하는 공용 조합기
 */

/** 버튼 강조와 크기 옵션 */
interface ButtonStyleOptions {
  /** 강조 색상 */
  tone?: 'primary' | 'secondary' | 'danger';
  /** 높이와 글자 크기 */
  size?: 'sm' | 'md' | 'lg';
  /** 호출자가 덧붙이는 클래스 */
  className?: string;
}

const toneClassMap: { primary: string; secondary: string; danger: string } = {
  primary: 'border-transparent bg-accent text-on-accent shadow-xs hover:bg-accent-hover',
  secondary:
    'border-control bg-surface text-content shadow-xs hover:border-accent/60 hover:bg-surface-subtle hover:text-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent',
  danger: 'border-transparent bg-danger text-on-accent shadow-xs hover:bg-danger/90',
};

const sizeClassMap: { sm: string; md: string; lg: string } = {
  sm: 'min-h-9 px-3 py-1.5 text-sm',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-12 px-6 py-2.5 text-base',
};

/**
 * @description 네이티브 버튼과 링크가 공유하는 버튼 클래스 조합
 * @param props - 강조·크기·호출자 클래스 옵션
 * @returns 합성된 버튼 클래스 문자열
 * @throws 없음
 */
const buttonClassName = ({ tone = 'primary', size = 'md', className }: ButtonStyleOptions = {}): string =>
  `inline-flex items-center justify-center gap-2 rounded-md border font-medium transition-colors duration-150 disabled:opacity-55 ${toneClassMap[tone]} ${sizeClassMap[size]} ${className ?? ''}`;

export { buttonClassName };
