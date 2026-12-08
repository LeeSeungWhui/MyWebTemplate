/**
 * 파일명: src/components/Alert.tsx
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 상태와 오류 안내
 */

import type { ReactNode } from 'react';

type AlertProps = { children: ReactNode; tone?: 'info' | 'error' | 'success' };

/** @description 오류는 즉시 알리고 나머지 상태는 공손하게 안내 */
function Alert({ tone = 'info', children }: AlertProps) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      data-tone={tone}
      className="rounded-md border border-line bg-surface px-3 py-2 text-sm wrap-break-word break-keep data-[tone=error]:border-danger data-[tone=error]:text-danger data-[tone=success]:text-success"
    >
      {children}
    </div>
  );
}

export { Alert };
