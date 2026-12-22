/**
 * 파일명: src/components/buttonClassName.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 버튼의 강조·크기·호출자 클래스를 합성하는 공용 조합기
 */

/** 버튼 강조와 크기 옵션 */
interface ButtonStyleOptions {
  /** 강조 색상 */
  tone?: 'primary' | 'secondary' | 'danger' | 'link' | 'choice';
  /** 높이와 글자 크기 */
  size?: 'sm' | 'md' | 'lg' | 'segment';
  /** 호출자가 덧붙이는 클래스 */
  className?: string;
}

const toneClassMap: { primary: string; secondary: string; danger: string; link: string; choice: string } = {
  primary: 'border-transparent bg-accent text-on-accent shadow-xs hover:bg-accent-hover',
  secondary:
    'border-control bg-surface text-content shadow-xs hover:border-accent/60 hover:bg-surface-subtle hover:text-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent',
  link: 'justify-start bg-transparent text-sm font-semibold text-accent underline-offset-[0.25rem] hover:underline',
  choice:
    'justify-center rounded-md border border-transparent bg-transparent px-1.5 text-xs font-medium hover:text-accent aria-pressed:border-accent-border aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent tablet:px-3 tablet:text-sm',
  danger: 'border-transparent bg-danger text-on-accent shadow-xs hover:bg-danger/90',
};

const sizeClassMap: { sm: string; md: string; lg: string; segment: string } = {
  segment: 'min-h-9 py-1.5',
  sm: 'min-h-9 py-1.5',
  md: 'min-h-10 py-2',
  lg: 'min-h-12 py-2.5',
};

const spacingClassMap: { sm: string; md: string; lg: string; segment: string } = {
  segment: 'px-2.5 text-sm tablet:px-3',
  sm: 'px-3 text-sm',
  md: 'px-4 text-sm',
  lg: 'px-6 text-base',
};

/**
 * @description 네이티브 버튼과 링크가 공유하는 버튼 클래스 조합
 * @param props - 강조·크기·호출자 클래스 옵션
 * @returns 합성된 버튼 클래스 문자열
 * @throws 없음
 */
const buttonClassName = ({ tone = 'primary', size = 'md', className }: ButtonStyleOptions = {}): string =>
  `inline-flex items-center gap-2 rounded-md transition-colors duration-150 disabled:opacity-55 ${toneClassMap[tone]} ${sizeClassMap[size]} ${tone !== 'choice' && tone !== 'link' ? `justify-center border font-medium ${spacingClassMap[size]}` : ''} ${className ?? ''}`;

export { buttonClassName };
