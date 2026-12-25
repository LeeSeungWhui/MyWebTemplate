/**
 * 파일명: src/api/transport.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: SSR 내부 호출과 브라우저 BFF 호출을 나누는 유일한 전송
 */

import { createIsomorphicFn } from '@tanstack/react-start';
import { appendResponseHeader, getRequest, setResponseStatus } from '@tanstack/react-start/server';
import { forwardBff } from '../server/bffTransport.server.ts';

const transport = createIsomorphicFn()
  .server(async (request: Request): Promise<Response> => {
    const inboundRequest = getRequest();
    const bffResponse = await forwardBff(request, inboundRequest);
    const cookieList = bffResponse.headers.getSetCookie();
    if (cookieList.length) appendResponseHeader('set-cookie', cookieList);
    if (bffResponse.status === 503 && new URL(inboundRequest.url).pathname !== '/') {
      setResponseStatus(503);
    }
    return bffResponse;
  })
  .client(async (request: Request): Promise<Response> => {
    if (request.method !== 'GET' && request.method !== 'POST') throw new TypeError('Unsupported API method');
    const { pathname, search } = new URL(request.url);
    const requestBody = request.body ? await request.arrayBuffer() : undefined;
    return fetch(pathname + search, {
      method: request.method,
      headers: request.headers,
      body: requestBody,
      signal: request.signal,
      credentials: 'same-origin',
      redirect: 'error',
    });
  });

export { transport };
