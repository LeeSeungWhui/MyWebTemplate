/**
 * 파일명: src/lib/showcaseUrl.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: Core 빌드의 별도 Showcase 링크 허용 주소
 */

import { project } from '../../../../project.ts';

/**
 * @description OFF 값 또는 정확한 지정 Origin만 인정하는 빌드 설정
 * @param value - 빌드 시 주입된 Showcase 주소
 * @returns 허용된 Showcase Origin 또는 OFF 표시
 * @throws 허용되지 않은 Origin일 때 오류
 */
const resolveShowcaseUrl = (value: string | undefined): string => {
  if (value === undefined || value === '') return '';
  if (value === project.local.showcase || value === project.live.showcase) return value;
  throw new Error('VITE_SHOWCASE_URL must be empty or an exact allowed Showcase origin');
};

export { resolveShowcaseUrl };
