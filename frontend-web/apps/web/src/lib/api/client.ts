/**
 * 파일명: src/lib/api/client.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 라우터마다 생성하는 SDK와 단일 서버·브라우저 전송 분기
 */

import type { QueryClient } from '@tanstack/react-query';
import { createIsomorphicFn } from '@tanstack/react-start';
import { appendResponseHeader, getRequest, setResponseStatus } from '@tanstack/react-start/server';
import { forwardBff } from '../../server/bffTransport.server';
import type { IdentityChanges } from '../auth/session';
import { type Client, createClient } from './generated/client';

type ApiRouteContext = {
  queryClient: QueryClient;
  apiClient: Client;
  identityChanges: IdentityChanges;
};

// The SDK requires an absolute URL to construct Request and uses it in query keys.
// This synthetic origin never goes on the wire and keeps SSR/hydration keys identical.
const SDK_BASE = 'http://sdk.invalid/api/bff';

type LoginCredentials = { username: string; password: string; rememberMe: boolean };
type WebSession = 'member' | 'guest' | 'unavailable';

const transport = createIsomorphicFn()
  .server(async (request: Request): Promise<Response> => {
    const inboundRequest = getRequest();
    const bffResponse = await forwardBff(request, inboundRequest);
    const cookies = bffResponse.headers.getSetCookie();
    if (cookies.length) appendResponseHeader('set-cookie', cookies);
    if (bffResponse.status === 503 && new URL(inboundRequest.url).pathname !== '/') {
      setResponseStatus(503);
    }
    return bffResponse;
  })
  .client(async (request: Request): Promise<Response> => {
    const { pathname, search } = new URL(request.url);
    return fetch(pathname + search, {
      method: request.method,
      headers: request.headers,
      body: request.body ? await request.arrayBuffer() : undefined,
      signal: request.signal,
      credentials: 'same-origin',
      redirect: 'error',
    });
  });

/** @description 쿠키나 토큰을 설정 및 캐시 키에 넣지 않는 개별 SDK 인스턴스 */
function createApiClient(): Client {
  return createClient({
    baseUrl: SDK_BASE,
    /** @description 생성 SDK Request를 재사용하는 단일 전송 함수 */
    fetch: (input, init) =>
      transport(input instanceof Request && !init ? input : new Request(input, init)),
  });
}

/** @description 비공개 Web 로그인 HTTP 상태만 호출 화면에 전달 */
async function loginWeb(client: Client, credentials: LoginCredentials): Promise<number> {
  const { response } = await client.post({
    url: '/auth/login',
    body: credentials,
    headers: { 'Content-Type': 'application/json' },
  });
  return response?.status ?? 503;
}

/** @description 인증 자격이 아닌 현재 세션의 존재만 반환 */
async function readWebSession(client: Client, signal: AbortSignal): Promise<WebSession> {
  const { data, response } = await client.get<{ 200: { authenticated: boolean } }>({
    url: '/auth/session',
    signal,
  });
  if (!response?.ok || typeof data?.authenticated !== 'boolean') return 'unavailable';
  return data.authenticated ? 'member' : 'guest';
}

/** @description 저장소 폐기 성공 여부만 소비하는 Web 로그아웃 */
async function logoutWeb(client: Client): Promise<boolean> {
  const { response } = await client.post({ url: '/auth/logout' });
  return response?.status === 204;
}

export type { ApiRouteContext, WebSession };
export { createApiClient, loginWeb, logoutWeb, readWebSession };
