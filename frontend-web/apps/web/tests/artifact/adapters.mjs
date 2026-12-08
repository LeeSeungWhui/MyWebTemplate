/**
 * 파일명: tests/artifact/adapters.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Nitro와 srvx의 정적 자산 및 진행 중인 요청 종료 계측
 */

import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readdir } from 'node:fs/promises';
import { request } from 'node:http';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { bffPrefix, check, webOrigin } from './fixtures.mjs';
import { webListener } from './tls.mjs';
import { readObservations } from './trust.mjs';

/** @description 배포 디렉터리의 JS·CSS·이미지를 실제 리스너에서 수신 */
async function verifyAssets(publicDir) {
  const entries = await readdir(publicDir);
  check(
    !entries.some((name) =>
      ['compiler-report.json', 'nitro', 'nitro.json', 'server'].includes(name),
    ),
    'private build artifacts must not be served as static assets',
  );
  const built = (await readdir(join(publicDir, 'assets'))).sort();
  const css = built.find((file) => file.endsWith('.css'));
  const script = built.find((file) => file.endsWith('.js'));
  check(css && script, 'artifact contains CSS and JS assets');
  return Promise.all(
    [
      [`/assets/${css}`, /^text\/css(?:;|$)/i],
      [`/assets/${script}`, /^(?:text|application)\/javascript(?:;|$)/i],
      ['/favicon.png', /^image\/png(?:;|$)/i],
    ].map(async ([path, mime]) => {
      const response = await fetch(new URL(path, webListener), {
        redirect: 'error',
        signal: AbortSignal.timeout(5_000),
      });
      let bytes = 0;
      for await (const chunk of response.body) bytes += chunk.byteLength;
      const contentType = response.headers.get('content-type') ?? '';
      check(
        response.status === 200 && mime.test(contentType) && bytes > 0,
        'static asset status/MIME',
      );
      return { path, status: response.status, contentType, bytes };
    }),
  );
}

/** @description 예정된 Web 포트의 실제 TCP 수신 주소만 반환 */
function webListeners() {
  return execFileSync('ss', ['-ltnH', 'sport = :4100'], { encoding: 'utf8' })
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => line.trim().split(/\s+/)[3]);
}

/** @description 요청 배수 검사의 짧은 준비 상태 폴링 */
async function waitFor(predicate, reason) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    if (await predicate()) return;
    await pause(25);
  }
  check(false, reason);
}

/** @description SIGTERM 이후 실제 진행 중인 BFF 로그인 응답과 개별 쿠키 헤더 보존 */
async function verifyDrain(web, observations, account) {
  const requestBody = Buffer.from(
    JSON.stringify({ username: account.username, password: account.password }),
  );
  const before = (await readObservations(observations)).length;
  const result = Promise.withResolvers();
  // The response may fail before both drain preconditions are observed.
  void result.promise.catch(() => {});
  const client = request(
    webListener,
    {
      path: `${bffPrefix}/auth/login`,
      method: 'POST',
      agent: false,
      signal: AbortSignal.timeout(6_000),
      headers: {
        origin: webOrigin,
        'content-type': 'application/json',
        'content-length': requestBody.byteLength,
      },
    },
    (response) => {
      response.once('error', result.reject);
      response.once('end', () => {
        const cookies = response.headersDistinct['set-cookie'] ?? [];
        const names = cookies.map((cookie) => cookie.split('=', 1)[0]).sort();
        result.resolve({
          httpStatus: response.statusCode,
          complete: response.complete,
          cookieHeaderLines: cookies.length,
          secureSidCookie:
            names.join(',') === '__Host-sid' &&
            cookies.every(
              (cookie) =>
                !cookie.includes(',') &&
                /;\s*HttpOnly(?:;|$)/i.test(cookie) &&
                /;\s*Secure(?:;|$)/i.test(cookie),
            ),
        });
      });
      response.resume();
    },
  );
  client.once('error', result.reject);

  try {
    client.end(requestBody);
    await waitFor(
      async () => (await readObservations(observations)).length === before + 1,
      'drain request did not reach the real BFF upstream',
    );
    const exit = once(web, 'exit', { signal: AbortSignal.timeout(7_000) });
    void exit.catch(() => {});
    const started = performance.now();
    check(web.kill('SIGTERM'), 'SIGTERM delivery');
    await waitFor(
      () => webListeners().length === 0,
      'web kept accepting connections after SIGTERM',
    );
    const [response, [exitCode, exitSignal]] = await Promise.all([result.promise, exit]);
    check(
      response.httpStatus === 204 && response.complete,
      'active login response truncated by SIGTERM',
    );
    check(response.secureSidCookie, 'single secure HttpOnly SID on the wire');
    check(exitCode === 0 && exitSignal === null, 'adapter graceful exit code');
    return {
      ...response,
      sigterm: true,
      upstreamRequestsInFlight: 1,
      stoppedListeningBeforeExit: true,
      exitCode,
      exitSignal,
      drainMs: Math.round(performance.now() - started),
    };
  } finally {
    client.destroy();
  }
}

export { verifyAssets, verifyDrain, webListeners };
