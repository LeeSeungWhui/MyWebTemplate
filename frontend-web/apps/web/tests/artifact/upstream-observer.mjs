/**
 * 파일명: tests/artifact/upstream-observer.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 두 고정 업스트림에 전달된 안전한 메타데이터 계측
 */

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { apiOrigin, sessionOrigin } from './fixtures.mjs';

const observations = process.env.MYWEB_QA_UPSTREAM_OBSERVATIONS;
if (!observations) throw new Error('Missing observer destination');
const underlyingFetch = globalThis.fetch;
const dashboardFault = process.env.MYWEB_QA_DASHBOARD_FAULT;

/** @description Hop 이름과 목적지만 기록하고 SID·자격·본문·헤더 원문은 폐기 */
globalThis.fetch = (input, init) => {
  const target = new URL(input instanceof Request ? input.url : String(input));
  if (target.origin === apiOrigin || target.origin === sessionOrigin) {
    const headers = new Headers(
      init?.headers ?? (input instanceof Request ? input.headers : undefined),
    );
    const audience = target.origin === apiOrigin ? 'public-api' : 'bff-session';
    const names = [
      'x-request-id',
      'x-myweb-client-ip',
      'x-myweb-hop-kid',
      'x-myweb-hop-ts',
      'x-myweb-hop-nonce',
      'x-myweb-hop-sig',
    ];
    appendFileSync(
      observations,
      `${JSON.stringify({
        audience,
        path: target.pathname,
        hasCookie: headers.has('cookie'),
        bearer: headers.get('authorization')?.startsWith('Bearer ') ?? false,
        signed: names.every((name) => headers.has(name)),
        directPeer: headers.get('x-myweb-client-ip') === '127.0.0.1',
        forwardedInput: headers.has('x-forwarded-for') || headers.has('x-real-ip'),
      })}\n`,
    );
    if (
      audience === 'public-api' &&
      target.pathname === '/api/v1/dashboard/stats' &&
      dashboardFault &&
      existsSync(dashboardFault) &&
      readFileSync(dashboardFault, 'utf8') === '1'
    ) {
      return Promise.resolve(Response.json({ message: 'PRIVATE_FIXTURE_BODY' }, { status: 500 }));
    }
  }
  return underlyingFetch(input, init);
};
