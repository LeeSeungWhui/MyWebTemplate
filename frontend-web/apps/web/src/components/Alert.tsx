/**
 * 파일명: src/components/Alert.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-09
 * 설명: 상태와 오류 안내
 */

import type { ReactNode } from 'react';

const toneStyles = {
  info: 'border-accent-border bg-accent-soft text-accent',
  success: 'border-success-border bg-success-soft text-success',
  warning: 'border-warning-border bg-warning-soft text-warning',
  error: 'border-danger-border bg-danger-soft text-danger',
};

type AlertProps = { children: ReactNode; tone?: keyof typeof toneStyles };

/** @description 오류는 즉시 알리고 나머지 상태는 공손하게 안내 */
function Alert({ tone = 'info', children }: AlertProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      data-tone={tone}
      className={`relative rounded-md border py-2 pr-3 pl-8 text-sm wrap-break-word break-keep ${toneStyles[tone]}`}
    >
      <span aria-hidden="true" className="absolute top-4 left-3 size-1.5 rounded-full bg-current" />
      {children}
    </div>
  );
}

export { Alert };
