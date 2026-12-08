/**
 * 파일명: src/lib/auth/session.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core 세션 변경 통지와 승인된 내부 복귀 경로 정책
 */

import type { QueryClient } from '@tanstack/react-query';

const AUTH_CHANNEL = 'myweb:identity';
const DASHBOARD_PAGE = '/dashboard';
const returnPaths = {
  [DASHBOARD_PAGE]: true,
  '/dashboard/tasks': true,
  '/dashboard/settings': true,
};

/** @description 허용된 보호 페이지의 경로 및 검색값만 유지하는 복귀 위치 */
function sanitizeInternalPath(value: string | undefined): string {
  if (!value || /[\\#]|[^!-~]/.test(value)) return DASHBOARD_PAGE;
  const [path] = value.split('?', 1);
  return Object.hasOwn(returnPaths, path) ? value : DASHBOARD_PAGE;
}

type IdentityChanges = {
  subscribe: (onChange: () => void) => () => void;
  notify: () => void;
};

/** @description 탭마다 하나의 채널로 신원 변경 전파 및 본인 통지로 인한 이동 취소 방지 */
function createIdentityChanges(queryClient: QueryClient): IdentityChanges {
  let channel: BroadcastChannel | undefined;
  return {
    /** @description 현재 문서의 단일 수신 연결과 타 탭 캐시 폐기 */
    subscribe(onChange) {
      const opened = new BroadcastChannel(AUTH_CHANNEL);
      channel = opened;
      opened.onmessage = ({ data }) => {
        if (data !== 'changed') return;
        queryClient.clear();
        onChange();
      };
      return () => {
        opened.close();
        channel = undefined;
      };
    },
    /** @description 현재 캐시를 비우고 동일 채널에서 다른 문서에만 통지 */
    notify() {
      queryClient.clear();
      channel?.postMessage('changed');
    },
  };
}

export type { IdentityChanges };
export { createIdentityChanges, sanitizeInternalPath };
