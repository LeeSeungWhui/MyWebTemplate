/**
 * 파일명: tests/artifact/fixtures.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 격리 API를 통한 일회용 테스트 사용자 및 검색 데이터
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { webOrigin } from './tls.mjs';

const apiOrigin = 'http://127.0.0.1:4101';
const sessionOrigin = 'http://127.0.0.1:4102';
const bffPrefix = '/api/bff';
const tasksPath = '/dashboard/tasks';

class ArtifactFailure extends Error {}

/** @description 사용자 자격을 출력하지 않는 확인 구문 */
function check(condition, description) {
  if (!condition) throw new ArtifactFailure(description);
}

/** @description 실행별로 격리된 사용자 세 명과 업무 표식 */
function createFixtures() {
  const runId = randomBytes(12).toString('hex');
  return ['a', 'b', 'c'].map((label) => ({
    username: `v2-009-${runId}-${label}@example.invalid`,
    password: randomBytes(24).toString('base64url'),
    marker: `QA_V2009_${runId}_${label}_MARK`,
    otherTitle: `회의 ${runId} ${label}`,
  }));
}

/** @description 테스트에서만 읽는 마스킹 쿠키의 규격 확인 */
function authCookiePair(headers, { persistent = false, expired = false } = {}) {
  const cookies = headers.getSetCookie();
  check(cookies.length === 1, 'one Web authentication Set-Cookie');
  const [pair, ...attributes] = cookies[0].split(/;\s*/);
  check(
    (expired ? /^__Host-sid=$/ : /^__Host-sid=[\w-]{43}$/).test(pair),
    'only opaque __Host-sid',
  );
  check(
    ['path=/', 'secure', 'httponly', 'samesite=lax'].every((attribute) =>
      attributes.some((entry) => entry.toLowerCase() === attribute),
    ),
    'required __Host-sid security attributes',
  );
  check(!attributes.some((entry) => /^domain=/i.test(entry)), 'no cookie Domain');
  const maxAge = attributes.find((entry) => /^max-age=/i.test(entry));
  check(
    expired
      ? maxAge === 'Max-Age=0'
      : persistent
        ? /^Max-Age=[1-9]\d*$/.test(maxAge ?? '')
        : !maxAge,
    'expected cookie lifetime',
  );
  return pair;
}

/** @description Web 로그인은 본문을 반환하지 않으며 SID는 메모리에만 보관 */
async function loginRequest(tls, account, rememberMe = false) {
  const response = await tls.fetch(`${bffPrefix}/auth/login`, {
    method: 'POST',
    headers: { origin: webOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ username: account.username, password: account.password, rememberMe }),
  });
  check(
    response.status === 204 && (await response.text()) === '',
    `BFF login status and empty body: ${response.status}`,
  );
  return authCookiePair(response.headers, { persistent: rememberMe });
}

/** @description 공개 API의 fixture 생성은 App JSON 계약으로만 인증 */
async function provisionFixtures(accounts) {
  for (const account of accounts) {
    const signup = await fetch(`${apiOrigin}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': randomUUID() },
      body: JSON.stringify({
        email: account.username,
        name: 'V2 Go QA',
        password: account.password,
      }),
    });
    await signup.body?.cancel();
    check(signup.status === 201, `fixture signup HTTP ${signup.status}`);
    const login = await fetch(`${apiOrigin}/api/v1/auth/app/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: account.username, password: account.password }),
    });
    check(
      login.status === 200 && login.headers.getSetCookie().length === 0,
      `fixture App JSON login ${login.status}`,
    );
    const { result } = await login.json();
    check(result?.accessToken && result?.refreshToken, 'fixture App JSON credentials present');
    for (const title of [`한글 검증 ${account.marker}`, account.otherTitle]) {
      const created = await fetch(`${apiOrigin}/api/v1/dashboard`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${result.accessToken}`,
        },
        body: JSON.stringify({ title, status: 'ready' }),
      });
      await created.body?.cancel();
      check(created.status === 201, `fixture task creation HTTP ${created.status}`);
    }
  }
}

export {
  ArtifactFailure,
  apiOrigin,
  authCookiePair,
  bffPrefix,
  check,
  createFixtures,
  loginRequest,
  provisionFixtures,
  sessionOrigin,
  tasksPath,
  webOrigin,
};
