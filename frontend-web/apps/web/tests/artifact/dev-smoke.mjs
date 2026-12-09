/**
 * 파일명: tests/artifact/dev-smoke.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: pnpm dev 개발 자산·하이드레이션 및 프로세스 반환 스모크
 */

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { ArtifactFailure, check } from './fixtures.mjs';
import { verifyAutoTheme } from './flows.mjs';
import { webListener } from './tls.mjs';

/** @description 현재 격리 개발 포트가 다른 실행에 의해 사용 중인지 확인 */
function listening() {
  return Boolean(execFileSync('ss', ['-ltnH', 'sport = :4100'], { encoding: 'utf8' }).trim());
}

let child;
let browser;
const report = { status: 'FAIL' };
let step = 'readiness';
try {
  check(!listening(), 'dev port already occupied');
  child = spawn('pnpm', ['dev'], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    env: { ...process.env, APP_ENV: 'test', PUBLIC_ORIGIN: webListener },
    detached: true,
    stdio: 'ignore',
  });
  let ready = false;
  for (let attempt = 0; attempt < 70; attempt += 1) {
    check(child.pid && child.exitCode === null, 'dev command exited');
    try {
      const response = await fetch(`${webListener}/login`, { signal: AbortSignal.timeout(1_500) });
      await response.body?.cancel();
      if (response.ok) {
        ready = true;
        break;
      }
    } catch {
      // Vite is still compiling the initial route.
    }
    await pause(100);
  }
  check(ready, 'Vite readiness');
  for (const asset of ['/@vite/client', '/@react-refresh']) {
    const response = await fetch(webListener + asset);
    await response.body?.cancel();
    check(
      response.ok && /javascript/.test(response.headers.get('content-type') ?? ''),
      `Vite asset ${asset} was not served`,
    );
  }
  browser = await chromium.launch({
    executablePath: process.env.MYWEB_TEST_CHROME ?? '/usr/bin/google-chrome',
  });
  const page = await browser.newPage();
  const findings = [];
  const consoleCounts = { errors: 0, warnings: 0, pageErrors: 0 };
  Object.assign(report, {
    consoleCounts,
    browserFindings: findings,
    viteClient: 200,
    reactRefresh: 200,
  });
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      if (message.type() === 'error') consoleCounts.errors += 1;
      else consoleCounts.warnings += 1;
      findings.push(
        message
          .text()
          .replace(/nonce-[^'\s]+/g, 'nonce-[MASKED]')
          .slice(0, 300),
      );
    }
  });
  page.on('pageerror', (error) => {
    consoleCounts.pageErrors += 1;
    findings.push(error.message.slice(0, 300));
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      findings.push(`HTTP ${response.status()}: ${new URL(response.url()).pathname}`);
  });
  step = 'initial document';
  await page.goto(`${webListener}/login`);
  step = 'theme hydration';
  const dark = page.getByRole('button', { name: '다크', exact: true });
  await dark.waitFor({ timeout: 6_000 });
  for (
    let attempt = 0;
    attempt < 30 && (await dark.getAttribute('aria-pressed')) !== 'true';
    attempt += 1
  ) {
    await dark.press('Enter');
    if ((await dark.getAttribute('aria-pressed')) !== 'true') await pause(100);
  }
  check((await dark.getAttribute('aria-pressed')) === 'true', 'dev theme toggle did not hydrate');
  check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'dev theme DOM update');
  step = 'form hydration';
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByText('올바른 이메일 주소를 입력해 주세요.').waitFor({ timeout: 6_000 });
  step = 'auto theme';
  await verifyAutoTheme(page);
  Object.assign(report, {
    command: 'pnpm dev',
    viteClient: 200,
    reactRefresh: 200,
    hydratedForm: true,
    hydratedTheme: true,
    autoFollowsOs: true,
    consoleCounts,
  });
  check(
    Object.values(consoleCounts).every((count) => count === 0),
    'dev console warning/error',
  );
  report.status = 'PASS';
} catch (error) {
  report.reason = error instanceof ArtifactFailure ? error.message : `${step}: ${error.name}`;
} finally {
  await browser?.close();
  if (child?.pid && child.exitCode === null) {
    const exited = once(child, 'exit');
    process.kill(-child.pid, 'SIGTERM');
    await exited;
    for (let attempt = 0; attempt < 30 && listening(); attempt += 1) await pause(100);
  }
  report.remainingListeners = listening() ? 1 : 0;
  if (report.remainingListeners) report.status = 'FAIL';
}
console.log(JSON.stringify(report, null, 2));
if (report.status !== 'PASS') process.exitCode = 1;
