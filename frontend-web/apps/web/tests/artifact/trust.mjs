/**
 * 파일명: tests/artifact/trust.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Hop Signature v1·CSRF·실제 PostgreSQL 한도와 장애 분리 검증
 */

import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { canonicalHop, signHop } from '../../src/server/hopSignature.server.ts';
import { readHopKey } from '../../src/server/originPolicy.server.ts';
import { apiOrigin, authCookiePair, bffPrefix, check, loginRequest, tasksPath, webOrigin } from './fixtures.mjs';

const dashboard = `${bffPrefix}/api/v1/dashboard`;
const login = `${bffPrefix}/auth/login`;
const logout = `${bffPrefix}/auth/logout`;
const vectorsPath = new URL('../../../../../docs/contracts/hop-signature-v1-vectors.json', import.meta.url);

/** @description 공유 벡터의 두 audience와 IPv4·IPv6·mapped 표현 대조 */
async function verifyHopVectors() {
  const { vectors } = JSON.parse(await readFile(vectorsPath, 'utf8'));
  return vectors.map((vector) => {
    const fromSet = readHopKey({
      MYWEB_INTERNAL_HOP_KID: vector.kid,
      MYWEB_INTERNAL_HOP_KEYS_JSON: JSON.stringify({ [vector.kid]: vector.secretBase64url }),
    });
    const single = readHopKey({
      MYWEB_INTERNAL_HOP_KID: vector.kid,
      MYWEB_INTERNAL_HOP_SECRET: vector.secretBase64url,
    });
    check(canonicalHop(vector.input) === vector.canonicalUtf8, 'Hop canonical vector');
    for (const key of [fromSet, single]) {
      const signed = signHop(vector.input, key);
      check(
        signed.get('x-myweb-hop-sig') === vector.signature &&
          signed.get('x-myweb-client-ip') === vector.canonicalClientIp &&
          signed.get('x-request-id') === vector.input.requestId,
        'shared Hop signature vector',
      );
    }
    return { vector: vector.name, audience: vector.input.aud, keyModes: 2 };
  });
}

/** @description 헤더의 허용 여부만 수집한 기록 읽기 */
async function readObservations(observations) {
  const lines = (await readFile(observations, 'utf8')).trim();
  return lines ? lines.split('\n').map((line) => JSON.parse(line)) : [];
}

/** @description 사용 가능한 세션을 대상으로 두 업스트림의 장애 단계별 쿠키 보존 확인 */
async function verifyUnavailable(tls, cookie, setSessionMode) {
  for (const mode of ['db-fault', 'stopped']) {
    await setSessionMode(mode);
    for (const [path, method] of [
      [dashboard, 'GET'],
      [logout, 'POST'],
      [`${bffPrefix}/auth/session`, 'GET'],
    ]) {
      const response = await tls.fetch(path, { method, headers: { origin: webOrigin, cookie } });
      const body = await response.text();
      check(
        response.status === 503 &&
          response.headers.getSetCookie().length === 0 &&
          body.includes('BFF_503') &&
          !body.includes(cookie.slice(11)),
        `503 preserves opaque SID (${mode}, ${response.status})`,
      );
    }
    const doc = await tls.fetch(tasksPath, { headers: { cookie } });
    check(
      doc.status === 503 &&
        doc.headers.getSetCookie().length === 0 &&
        !doc.headers.has('location') &&
        (await doc.text()).includes('작업 공간을 열 수 없습니다.'),
      `SSR session outage is not a login redirect: ${doc.status}`,
    );
  }
  await setSessionMode('healthy');
  const recovery = await tls.fetch(dashboard, { headers: { cookie } });
  check(recovery.status === 200, 'same SID works after session recovery');
  await recovery.body?.cancel();
  const revoked = await tls.fetch(`${bffPrefix}/auth/revoke-all`, {
    method: 'POST',
    headers: { cookie, origin: webOrigin },
  });
  check(revoked.status === 204, 'revoke-all BFF action');
  authCookiePair(revoked.headers, { expired: true });
  return {
    database503: true,
    network503: true,
    cookiePreserved: true,
    recovered: 200,
    revoked: 204,
  };
}

/** @description 서로 다른 이메일과 수신 IP 헤더에도 같은 전송 IP 한도를 적용 */
async function verifyRateLimits(tls) {
  const results = [];
  for (const [audience, path] of [
    ['bff-session', login],
    ['public-api', `${bffPrefix}/api/v1/auth/password-reset/request`],
  ]) {
    const statusList = [];
    for (let attempt = 0; attempt <= 10; attempt += 1) {
      const email = `${randomBytes(8).toString('hex')}@example.invalid`;
      const body = audience === 'bff-session' ? { username: email, password: 'wrong-password-fixture' } : { email };
      const response = await tls.fetch(path, {
        method: 'POST',
        headers: {
          origin: webOrigin,
          'content-type': 'application/json',
          'x-real-ip': `192.0.2.${attempt + 1}`,
          'x-forwarded-for': `198.51.100.${attempt + 1}`,
        },
        body: JSON.stringify(body),
      });
      await response.body?.cancel();
      statusList.push(response.status);
      if (response.status !== 429) continue;
      check(/^\d+$/.test(response.headers.get('retry-after') ?? ''), 'retry-after propagates safely');
      break;
    }
    check(
      statusList[0] === (audience === 'bff-session' ? 401 : 200) && statusList.at(-1) === 429,
      `signed client IP rate limit ${audience}: ${statusList.join(',')}`,
    );
    results.push({ audience, requests: statusList.length, first: statusList[0], limited: 429 });
  }
  return results;
}

/** @description 차단 요청 무전송, 고정 업스트림·세션 재검증·IP 한도 관찰 */
async function verifyTrust(tls, { observations, account, setSessionMode }) {
  const accountCookie = await loginRequest(tls, account);
  const before = (await readObservations(observations)).length;
  const matrix = [
    ['encoded separator', 'GET', `${bffPrefix}/api%2Fv1/dashboard`, 400],
    ['userinfo marker', 'GET', `${bffPrefix}/a@localhost/api/v1/dashboard`, 400],
    ['noncanonical parent', 'GET', `${bffPrefix}/api/v1/other/../dashboard`, 400],
    ['unknown endpoint', 'GET', `${bffPrefix}/api/v1/auth/me`, 404],
    ['App login', 'POST', `${bffPrefix}/api/v1/auth/app/login`, 404],
    ['App logout', 'POST', `${bffPrefix}/api/v1/auth/app/logout`, 404],
    ['App refresh', 'POST', `${bffPrefix}/api/v1/auth/app/refresh`, 404],
    ['unexpected method', 'PUT', dashboard, 405],
    ['legacy detail update', 'PUT', `${dashboard}/42`, 405],
    ['legacy detail delete', 'DELETE', `${dashboard}/42`, 405],
    ['legacy profile update', 'PUT', `${bffPrefix}/api/v1/profile/me`, 405],
    ['action update GET', 'GET', `${dashboard}/42/update`, 405],
    ['action delete GET', 'GET', `${dashboard}/42/delete`, 405],
    ['action profile GET', 'GET', `${bffPrefix}/api/v1/profile/me/update`, 405],
    ['unexpected query', 'GET', `${dashboard}?limit=1`, 400],
    ['duplicate query', 'GET', `${dashboard}?page=1&page=2`, 400],
    ['foreign Origin', 'POST', login, 403, 'https://outside.invalid'],
    ['missing Origin', 'POST', logout, 403, null],
    ['same-origin server function', 'POST', '/_serverFn/unregistered', 404],
    ['foreign server function', 'POST', '/_serverFn/unregistered', 404, 'https://outside.invalid'],
  ];
  const denied = [];
  for (const [name, method, path, expected, origin = webOrigin] of matrix) {
    const response = await tls.fetch(path, {
      method,
      headers: { ...(origin ? { origin } : {}), cookie: accountCookie },
    });
    await response.body?.cancel();
    check(response.status === expected && !response.headers.has('location'), `boundary ${name}: ${response.status}`);
    denied.push({ name, status: response.status });
  }
  check((await readObservations(observations)).length === before, 'denied requests made no upstream calls');
  const withoutBearer = await fetch(`${apiOrigin}/api/v1/profile/me`, {
    headers: { cookie: accountCookie },
  });
  await withoutBearer.body?.cancel();
  check(withoutBearer.status === 401, '4101 does not authorize cookie-only traffic');
  for (const path of [`${dashboard}?q=%ED%95%9C`, `${bffPrefix}/api/v1/profile/me`]) {
    const response = await tls.fetch(path, {
      headers: {
        cookie: `${accountCookie}; mw-theme=dark`,
        authorization: 'untrusted-fixture',
        'x-myweb-client-ip': '203.0.113.99',
        'x-forwarded-for': '203.0.113.99',
      },
    });
    await response.body?.cancel();
    check(response.status === 200, `authorized BFF read ${response.status}`);
  }
  const hops = (await readObservations(observations)).slice(before);
  check(
    hops.map((hop) => hop.audience).join() === 'bff-session,public-api,bff-session,public-api' &&
      hops.every(
        (hop) =>
          hop.signed &&
          hop.directPeer &&
          !hop.hasCookie &&
          !hop.forwardedInput &&
          hop.bearer === (hop.audience === 'public-api'),
      ),
    'both requests authorized independently; forwarded header allowlist',
  );
  const outage = await verifyUnavailable(tls, accountCookie, setSessionMode);
  const rateLimits = await verifyRateLimits(tls);
  return {
    denied,
    deniedUpstreamCalls: 0,
    cookieOnlyPublic: withoutBearer.status,
    hops,
    rateLimits,
    outage,
    hopVectors: await verifyHopVectors(),
  };
}

export { readObservations, verifyTrust };
