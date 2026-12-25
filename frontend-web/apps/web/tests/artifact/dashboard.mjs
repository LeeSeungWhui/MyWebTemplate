/**
 * 파일명: tests/artifact/dashboard.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 실제 TLS Nitro 아티팩트의 대시보드·업무·설정 Go 스모크
 */

import { randomBytes, randomUUID } from 'node:crypto';
import { setTimeout as pause } from 'node:timers/promises';
import {
  ArtifactFailure,
  apiOrigin,
  authCookiePair,
  bffPrefix,
  check,
  loginRequest,
  tasksPath,
  webOrigin,
} from './fixtures.mjs';
import { verifyAutoTheme, verifyComposition } from './flows.mjs';

const taskApi = `${bffPrefix}/api/v1/task`;
const changeApi = `${bffPrefix}/api/v1/auth/password-change`;
const resetApi = `${bffPrefix}/api/v1/auth/password-reset/complete`;
const profileApi = `${bffPrefix}/api/v1/profile/me`;
const revokeApi = `${bffPrefix}/auth/revoke-all`;
const settingsPath = '/dashboard/settings';
const securityPath = `${settingsPath}?tab=security`;

/** @description 요청 본문이나 세션 값을 로그에 저장하지 않는 원본 TLS 호출 */
async function api(tls, path, cookie, method = 'GET', body) {
  return tls.fetch(path, {
    method,
    headers: {
      ...(cookie ? { cookie } : {}),
      ...(method !== 'GET' ? { origin: webOrigin } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}

/** @description 합성 클릭 없이 실제 사용자 포커스가 지정된 조작에 남았는지 확인 */
async function hasFocus(locator) {
  return locator.evaluate((control) => document.activeElement === control);
}

/** @description 실제 BFF 쿠키를 메모리에서 새 테스트 브라우저 문맥에 인계 */
async function browserContext(browser, cookie, options = {}) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1468, height: 900 },
    ...options,
  });
  context.setDefaultTimeout(5000);
  if (cookie)
    await context.addCookies([
      {
        name: '__Host-sid',
        value: cookie.slice('__Host-sid='.length),
        url: webOrigin,
        secure: true,
        httpOnly: true,
        sameSite: 'Lax',
      },
    ]);
  return context;
}

/** @description 의도한 HTTP 상태와 무관한 브라우저 오류·경고를 별도 집계 */
function observe(context, diagnostics, consoleKinds) {
  context.on('request', (request) => {
    if (new URL(request.url()).pathname.startsWith('/_serverFn')) diagnostics.serverFunctions += 1;
  });
  context.on('page', (page) => {
    page.on('pageerror', () => {
      diagnostics.pageErrors += 1;
    });
    page.on('console', (message) => {
      if (message.type() === 'warning') diagnostics.consoleWarnings += 1;
      if (message.type() !== 'error') return;
      const location = message.location().url;
      const status = /Failed to load resource: the server responded with a status of (\d+)/.exec(message.text())?.[1];
      const loaderCode = /\b(?:BFF_500|API_TRANSPORT)\b/.exec(message.text())?.[0];
      if (
        (location.startsWith(webOrigin + changeApi) && ['400', '429'].includes(status)) ||
        (location === webOrigin + revokeApi && status === '503') ||
        (location === `${webOrigin}/dashboard` && ['500', '503'].includes(status))
      ) {
        diagnostics.expectedHttp += 1;
      } else if (loaderCode && new URL(page.url()).pathname === '/dashboard') {
        // React reports every error an error boundary caught, including the loader failures injected here.
        diagnostics.expectedHttp += 1;
      } else {
        diagnostics.consoleErrors += 1;
        const reactError = /Minified React error #(\d+)/.exec(message.text())?.[1];
        const safeCode = /\bBFF_(?:500|503|502)\b/.exec(message.text())?.[0];
        const label = status ? `HTTP ${status}` : 'console error';
        consoleKinds.push({
          page: new URL(page.url()).pathname,
          kind: reactError ? `React ${reactError}` : (safeCode ?? label),
        });
      }
    });
  });
}

/** @description 요청·응답 관찰 뒤에만 상태 전환을 확인하는 폼 조작 */
async function submit(page, action, path, method) {
  const response = page.waitForResponse(
    (candidate) => new URL(candidate.url()).pathname === path && candidate.request().method() === method,
  );
  await action.click();
  return response;
}

/** @description 네이티브 Escape와 DOM 정리 및 포커스 복구 */
async function dismissOverlay(page, overlay, opener) {
  await overlay.waitFor();
  await page.keyboard.press('Escape');
  await overlay.waitFor({ state: 'detached' });
  check(await hasFocus(opener), 'native Escape restores opener focus');
}

/** @description 범위를 벗어난 주소와 마지막 쪽의 유일한 업무 삭제가 필터를 유지한 채 남은 마지막 쪽으로 이동 */
async function verifyLastPage(tls, page, cookie, opener) {
  const label = `쪽 이동 ${randomUUID().slice(0, 8)}`;
  for (const taskNm of [`${label} 첫째`, `${label} 둘째`]) {
    const added = await api(tls, taskApi, cookie, 'POST', { taskNm, taskSt: 'ready' });
    check(added.status === 201, `last page fixture task is created (HTTP ${added.status})`);
    await added.body?.cancel();
  }
  const listPath = `${tasksPath}?${new URLSearchParams({ q: label, pageSize: '1' })}`;
  const direct = await api(tls, `${listPath}&page=99`, cookie);
  const moved = new URL(direct.headers.get('location') ?? '/', webOrigin);
  await direct.body?.cancel();
  check(
    direct.status === 307 &&
      moved.pathname === tasksPath &&
      moved.searchParams.get('page') === '2' &&
      moved.searchParams.get('q') === label &&
      moved.searchParams.get('pageSize') === '1',
    `a direct address past the last page is redirected by the server (HTTP ${direct.status})`,
  );
  await page.goto(`${webOrigin}${listPath}&page=99`);
  await page.getByText('2 / 2 페이지', { exact: true }).waitFor();
  await page.getByRole('button', { name: `${label} 첫째 삭제`, exact: true }).click();
  await page.getByRole('button', { name: '업무 삭제 확인' }).click();
  await page.waitForURL((url) => url.searchParams.get('page') === '1');
  await page.getByRole('button', { name: `${label} 둘째`, exact: true }).waitFor();
  check(
    new URL(page.url()).searchParams.get('q') === label && (await hasFocus(opener)),
    'deleting the only task of the last page keeps the filter and moves focus to the add button',
  );
}

/** @description 실재 업무의 작성·조회·변경·B 계정 차단·재조회·삭제 */
async function verifyTasks(tls, context, page, cookieA, cookieB) {
  await page.getByRole('link', { name: '업무', exact: true }).click();
  await page.getByRole('heading', { name: '업무 목록' }).waitFor();
  const opener = page.getByRole('button', { name: '업무 추가' });
  await opener.click();
  await dismissOverlay(page, page.getByRole('dialog', { name: '업무 추가' }), opener);
  await opener.click();
  const title = `한글 QA ${'긴 업무 제목 문장 '.repeat(12).trim()}`;
  const description = '한글로 작성한 긴 업무 설명입니다. '.repeat(40).trim();
  const titleField = page.getByLabel('제목', { exact: true });
  const details = page.getByLabel('설명', { exact: true });
  await verifyComposition(context, page, titleField, title);
  await verifyComposition(context, page, details, description, false);
  check(
    (await titleField.inputValue()) === title && (await details.inputValue()).trim() === description,
    'long Korean title and description survive IME',
  );
  await page.getByLabel('금액').fill('12.5');
  let createRequests = 0;
  const createUrl = `${webOrigin}${taskApi}`;
  await page.route(createUrl, async (route) => {
    if (route.request().method() === 'POST') {
      createRequests += 1;
      await pause(200);
    }
    await route.continue();
  });
  const added = page.waitForResponse(
    (response) => new URL(response.url()).pathname === taskApi && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: '업무 저장' }).click();
  const pendingSave = page.getByRole('button', { name: '저장 중…' });
  await pendingSave.waitFor();
  check(await pendingSave.isDisabled(), 'task save disabled during pending request');
  await titleField.press('Enter');
  const add = await added;
  await page.unroute(createUrl);
  check(
    add.status() === 201 &&
      createRequests === 1 &&
      /^[\da-f-]{36}$/.test(add.request().headers()['idempotency-key'] ?? ''),
    'one create with idempotency key after duplicate submit attempt',
  );
  const { result: created } = await add.json();
  check(
    Number.isSafeInteger(created.taskId) &&
      created.taskId > 0 &&
      created.taskNm === title &&
      created.taskDesc === description &&
      created.taskAmt === '12.5',
    'added live task round-trip',
  );
  const detailApi = `${taskApi}/${created.taskId}`;
  const createdToast = page.getByRole('status').filter({ hasText: '업무를 등록했습니다.' });
  await createdToast.waitFor();
  const toastClose = createdToast.locator('..').getByRole('button', { name: '닫기', exact: true });
  await toastClose.focus();
  await dismissOverlay(page, createdToast, opener);
  const row = page.getByRole('button', { name: title, exact: true });
  const shown = await submit(page, row, detailApi, 'GET');
  check(shown.status() === 200, 'A browser reads live task detail');
  await page.getByText(description, { exact: true }).waitFor();
  const edit = page.getByRole('button', { name: `${title} 수정`, exact: true });
  await edit.click();
  await titleField.waitFor();
  const updateApi = `${detailApi}/update`;
  const deleteApi = `${detailApi}/delete`;
  const editedTitle = `${title} 수정됨`;
  await titleField.fill(editedTitle);
  await page.getByLabel('업무 상태').selectOption('done');
  const updated = await submit(page, page.getByRole('button', { name: '업무 저장' }), updateApi, 'POST');
  check(updated.status() === 200, 'A browser updates live task');
  check(
    JSON.stringify(updated.request().postDataJSON()) === JSON.stringify({ taskNm: editedTitle, taskSt: 'done' }),
    'the update sends only the edited fields',
  );
  const deleteButton = page.getByRole('button', { name: `${editedTitle} 삭제`, exact: true });
  await deleteButton.waitFor();
  const statuses = [];
  for (const [method, path, body] of [
    ['GET', detailApi, undefined],
    ['POST', updateApi, { taskNm: '타 사용자 수정 시도' }],
    ['POST', deleteApi, undefined],
  ]) {
    const denied = await api(tls, path, cookieB, method, body);
    statuses.push(denied.status);
    await denied.body?.cancel();
    check(denied.status === 404, `B ${method} ${path} cannot access live A task (HTTP ${denied.status})`);
  }
  const unchanged = await api(tls, detailApi, cookieA);
  check(unchanged.status === 200, 'A can still read same live ID');
  const { result: ownerRead } = await unchanged.json();
  check(
    ownerRead.taskNm === editedTitle &&
      ownerRead.taskSt === 'done' &&
      ownerRead.taskDesc === description &&
      ownerRead.taskAmt === '12.5',
    'A task unchanged after B requests',
  );
  await deleteButton.click();
  const confirm = page.getByRole('alertdialog', { name: '업무 삭제' });
  await dismissOverlay(page, confirm, deleteButton);
  await deleteButton.click();
  check(
    (await submit(page, page.getByRole('button', { name: '업무 삭제 확인' }), deleteApi, 'POST')).status() === 200,
    'A confirms deletion',
  );
  await deleteButton.waitFor({ state: 'detached' });
  await page.getByText('업무를 삭제했습니다.', { exact: true }).waitFor();

  await page.getByLabel('페이지당 업무').selectOption('1');
  await page.getByRole('button', { name: '필터 적용' }).click();
  await page.waitForURL((url) => url.searchParams.get('pageSize') === '1');
  await page.getByLabel('업무 검색').fill('한글');
  await page.getByRole('button', { name: '다음' }).click();
  await page.waitForURL((url) => url.searchParams.get('page') === '2');
  check(
    (await page.getByLabel('업무 검색').inputValue()) === '한글',
    'page-only navigation keeps the unsubmitted filter draft',
  );
  const secondPage = context.newPage();
  await page.reload();
  await page.getByText('2 / 2 페이지', { exact: true }).waitFor();
  const restored = await secondPage;
  await restored.goto(page.url());
  await restored.getByText('2 / 2 페이지', { exact: true }).waitFor();
  const keyword = page.getByLabel('업무 검색');
  const status = page.getByLabel('상태 필터');
  await verifyComposition(context, page, keyword);
  await status.selectOption('ready');
  await keyword.press('Enter');
  await page.waitForURL((url) => url.searchParams.get('q') === '한글' && url.searchParams.get('taskSt') === 'ready');
  const applied = page.getByText('검색어: 한글', { exact: true });
  await applied.waitFor();
  check(await hasFocus(keyword), 'applying the own search keeps focus in its input');
  await keyword.press('ControlOrMeta+a');
  await verifyComposition(context, page, keyword, '이어서 입력', false);
  check((await keyword.inputValue()) === '이어서 입력', 'the next composition starts in the same input');
  await page.goBack();
  await applied.waitFor({ state: 'detached' });
  check((await keyword.inputValue()) === '' && (await status.inputValue()) === '', 'Back restores the applied filters');
  await page.goForward();
  await applied.waitFor();
  check(
    (await keyword.inputValue()) === '한글' && (await status.inputValue()) === 'ready',
    'Forward restores the applied filters',
  );
  await restored.goto(page.url());
  await page.reload();
  check(
    (await page.getByLabel('업무 검색').inputValue()) === '한글' &&
      (await restored.getByLabel('상태 필터').inputValue()) === 'ready',
    'new tab and reload restore URL filters',
  );
  await restored.close();
  await verifyLastPage(tls, page, cookieA, opener);
  return {
    created: 201,
    duplicateCreateBlocked: true,
    detail: 200,
    updated: 200,
    foreignMethods: statuses,
    ownerUnchanged: true,
    deleted: 200,
    ime: true,
    paginationRestored: true,
    filtersRestored: true,
    historyFilters: true,
    lastPageRecovered: true,
    nativeEscape: ['Modal', 'Confirm', 'Toast'],
    focusRestored: 3,
  };
}

/** @description 설정 정규화 및 롤백 가능한 프로필과 알림 저장 */
async function verifySettings(tls, page, cookie, phase) {
  phase('system tab');
  await page.goto(`${webOrigin}${settingsPath}?tab=system`);
  check(new URL(page.url()).searchParams.get('tab') === 'profile', 'system setting redirects to canonical profile');
  const nav = page.getByRole('navigation', { name: '설정 탭' });
  check(
    (await nav.getByRole('link').count()) === 3 &&
      (await nav.getByRole('link', { name: '프로필' }).getAttribute('aria-current')) === 'page',
    'system normalizes URL and active panel',
  );
  phase('invalid tab');
  await page.goto(`${webOrigin}${settingsPath}?tab=unknown`);
  check(new URL(page.url()).searchParams.get('tab') === 'profile', 'unknown tab redirects to canonical profile');
  phase('profile field');
  const name = page.getByLabel('이름', { exact: true });
  await name.fill('  변경된 프로필  ');
  const save = page.getByRole('button', { name: '프로필 저장' });
  phase('profile request');
  check((await submit(page, save, `${profileApi}/update`, 'POST')).status() === 200, 'profile save HTTP 200');
  phase('profile toast');
  await page.getByText('설정을 저장했습니다.', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page
    .getByText('설정을 저장했습니다.', { exact: true })
    .waitFor({ state: 'detached' })
    .catch(() => check(false, 'profile toast dismisses on Escape'));
  phase('notification tab');
  await nav.getByRole('link', { name: '알림 설정' }).click();
  await page
    .waitForURL((url) => url.searchParams.get('tab') === 'notifications')
    .catch(() => check(false, 'notifications tab applies URL'));
  phase('notification form');
  const email = page.getByRole('switch', { name: '이메일 알림' });
  const enabled = !(await email.isChecked());
  await email.focus();
  await page.keyboard.press('Space');
  check((await email.isChecked()) === enabled, 'keyboard toggles email notification');
  check(
    (
      await submit(page, page.getByRole('button', { name: '알림 설정 저장' }), `${profileApi}/update`, 'POST')
    ).status() === 200,
    'notification save HTTP 200',
  );
  phase('profile readback');
  const profile = await api(tls, profileApi, cookie);
  const { result } = await profile.json();
  check(
    profile.status === 200 && result.userNm === '변경된 프로필' && result.emailNotifyYn === enabled,
    'profile trim and notifications persist independently',
  );
  return {
    canonicalTab: 'profile',
    tabCount: 3,
    profileReadback: true,
    notificationsReadback: true,
  };
}

/** @description 만료된 세션 쿠키가 브라우저에서 사라졌는지 확인 */
async function checkSidRemoved(context) {
  check(!(await context.cookies()).some(({ name }) => name === '__Host-sid'), 'browser removed expired SID');
}

/** @description 앱 토큰으로 공개 API를 직접 호출한 상태 코드 */
async function appStatus(path, { method = 'GET', bearer, body } = {}) {
  const response = await fetch(`${apiOrigin}/api/v1${path}`, {
    method,
    headers: {
      ...(bearer ? { authorization: `Bearer ${bearer}` } : {}),
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  await response.body?.cancel();
  return response.status;
}

/** @description 브라우저 두 개와 앱이 로그인한 계정을 한 브라우저에서 확인해 모두 끝내는 흐름 */
async function verifyRevokeAll({ tls, browser, account, observeContext, setSessionMode }) {
  const cookies = [await loginRequest(tls, account), await loginRequest(tls, account)];
  const appLogin = await fetch(`${apiOrigin}/api/v1/auth/app/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: account.username, password: account.password }),
  });
  const { accessToken, refreshToken } = (await appLogin.json()).result;
  check((await appStatus('/profile/me', { bearer: accessToken })) === 200, 'App token works before revoke-all');
  const [first, second] = await Promise.all(cookies.map((cookie) => browserContext(browser, cookie)));
  try {
    for (const context of [first, second]) observeContext(context);
    const page = await first.newPage();
    let requests = 0;
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === revokeApi) requests += 1;
    });
    await page.goto(webOrigin + securityPath);
    const sameBrowserTab = await first.newPage();
    const otherBrowser = await second.newPage();
    for (const tab of [sameBrowserTab, otherBrowser]) {
      await tab.goto(webOrigin + tasksPath);
      await tab.getByRole('heading', { name: '업무 목록' }).waitFor();
    }
    const opener = page.getByRole('button', { name: '모든 기기 로그아웃', exact: true });
    const confirm = page.getByRole('alertdialog', { name: '모든 기기 로그아웃' });
    const accept = confirm.getByRole('button', { name: '모두 로그아웃', exact: true });
    await opener.click();
    await confirm.waitFor();
    check(await hasFocus(confirm.getByRole('button', { name: '취소', exact: true })), 'revoke-all focuses cancel');
    await dismissOverlay(page, confirm, opener);
    check(requests === 0, 'canceled revoke-all sends nothing');

    await setSessionMode('db-fault');
    await opener.click();
    const failed = await submit(page, accept, revokeApi, 'POST');
    check(failed.status() === 503 && !(await failed.headerValue('set-cookie')), 'failed revoke-all keeps the SID');
    const failure = page.getByRole('alert');
    await failure.waitFor();
    check(
      /^서비스에 일시적으로 연결할 수 없습니다\.\n오류 코드 BFF_503 · 요청 ID [\da-f-]{36}$/.test(
        (await failure.textContent()) ?? '',
      ),
      'failed revoke-all shows the server text and request ID once',
    );
    check((await page.locator('[data-toast-surface]').count()) === 0, 'failed revoke-all raises no central alarm');
    check(new URL(page.url()).pathname === settingsPath, 'failed revoke-all keeps the screen');
    await page.waitForFunction(() => document.activeElement?.textContent === '모든 기기 로그아웃');

    await setSessionMode('healthy');
    await opener.click();
    await failure.waitFor({ state: 'detached' });
    const revoked = await submit(page, accept, revokeApi, 'POST');
    check(revoked.status() === 204 && requests === 2, 'confirmed revoke-all sends one request');
    await Promise.all([page, sameBrowserTab].map((tab) => tab.waitForURL((url) => url.pathname === '/login')));
    await checkSidRemoved(first);
    for (const cookie of cookies) {
      const denied = await api(tls, taskApi, cookie);
      check(denied.status === 401, 'every Web session ends with revoke-all');
      await denied.body?.cancel();
    }
    await otherBrowser.reload();
    await otherBrowser.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === tasksPath);
    await checkSidRemoved(second);
    check((await appStatus('/profile/me', { bearer: accessToken })) === 401, 'App access token ends with revoke-all');
    check(
      (await appStatus('/auth/app/refresh', { method: 'POST', body: { refreshToken } })) === 401,
      'App refresh token ends with revoke-all',
    );
  } finally {
    await Promise.all([first.close(), second.close()]);
  }
  await loginRequest(tls, account);
  return {
    canceledRequests: 0,
    initialFocus: 'cancel',
    outage: 503,
    revoked: 204,
    webSessionsRejected: cookies.length,
    otherBrowserRedirected: true,
    appTokensRejected: ['access', 'refresh'],
    loginAgain: 204,
  };
}

/** @description 동일 로그인 이름으로 이전·새 비밀번호 확인 상태만 확인 */
async function verifyPasswordChange({ tls, page, client, account, cookie, extraCookie, controlCookie, dbOperation }) {
  const reset = randomBytes(32).toString('base64url');
  dbOperation('reset-token', [account.username, reset, false]);
  const before = dbOperation('password-state', [account.username]);
  check(before.sessions >= 2 && before.activeResets === 1, 'positive pre-change session and reset fixtures');
  let profileRequestCount = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === profileApi) profileRequestCount += 1;
  });
  await page.goto(webOrigin + securityPath);
  check(profileRequestCount === 0, 'security tab issues no profile request');
  await page.getByRole('heading', { name: '설정' }).waitFor();
  const current = page.getByLabel('현재 비밀번호', { exact: true });
  const replacement = page.getByLabel('새 비밀번호', { exact: true });
  const confirmation = page.getByLabel('새 비밀번호 확인', { exact: true });
  const save = page.getByRole('button', { name: '비밀번호 변경', exact: true });
  await save.click();
  const validation = page.getByRole('alertdialog');
  await validation.getByText('현재 비밀번호를 입력해 주세요.', { exact: true }).waitFor();
  await validation.getByRole('button', { name: '확인' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'current-password');
  await current.fill('잘못된 현재 비밀번호');
  await replacement.fill('short');
  await confirmation.fill('mismatch');
  await save.click();
  await validation.getByText('새 비밀번호를 8자 이상 입력해 주세요.', { exact: true }).waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.id === 'new-password');
  const newPassword = randomBytes(24).toString('base64url');
  await replacement.fill(newPassword);
  await save.click();
  await validation.getByText('새 비밀번호가 일치하지 않습니다.', { exact: true }).waitFor();
  await validation.getByRole('button', { name: '확인' }).click();
  await page.waitForFunction(() => document.activeElement?.id === 'confirm-password');
  await confirmation.fill(newPassword);
  const rejected = await submit(page, save, changeApi, 'POST');
  check(rejected.status() === 400, 'wrong password HTTP 400');
  check(!(await rejected.headersArray()).some(({ name }) => name === 'set-cookie'), '400 keeps SID');
  await page.getByText('현재 비밀번호가 올바르지 않습니다', { exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement?.id === 'current-password');
  check(
    JSON.stringify(before) === JSON.stringify(dbOperation('password-state', [account.username])),
    'failed change leaves auth state unchanged',
  );

  let requests = 0;
  const delayed = `${webOrigin}${changeApi}`;
  await page.route(delayed, async (route) => {
    requests += 1;
    await pause(200);
    await route.continue();
  });
  await current.fill(account.password);
  const changed = page.waitForResponse((response) => new URL(response.url()).pathname === changeApi);
  await save.click();
  const pending = page.getByRole('button', { name: '변경 중…' });
  await pending.waitFor();
  check(await pending.isDisabled(), 'pending security submit disabled');
  await confirmation.press('Enter');
  const changedResponse = await changed;
  check(changedResponse.status() === 200 && requests === 1, 'successful password change submitted once');
  const cookieHeader = new Headers();
  for (const entry of await changedResponse.headersArray()) {
    if (entry.name.toLowerCase() === 'set-cookie') cookieHeader.append('set-cookie', entry.value);
  }
  authCookiePair(cookieHeader, { expired: true });
  await page.waitForURL((url) => url.pathname === '/login');
  await checkSidRemoved(client);
  const after = dbOperation('password-state', [account.username]);
  check(
    after.version === before.version + 1 &&
      after.isArgon2id &&
      after.sessions === 0 &&
      after.activeResets === 0 &&
      after.reason === 'PASSWORD_CHANGE',
    'one commit advances auth version and revokes sessions and reset token',
  );
  for (const previous of [cookie, extraCookie]) {
    const response = await api(tls, taskApi, previous);
    check(response.status === 401, 'prior A session cannot be reused');
    await response.body?.cancel();
  }
  const resetReuse = await api(tls, resetApi, undefined, 'POST', {
    token: reset,
    newPassword: randomBytes(24).toString('base64url'),
  });
  check(resetReuse.status === 400, 'old reset token cannot be reused');
  await resetReuse.body?.cancel();
  const loginPath = `${bffPrefix}/auth/login`;
  const previousLogin = await api(tls, loginPath, undefined, 'POST', {
    username: account.username,
    password: account.password,
  });
  check(previousLogin.status === 401, 'old password rejected');
  await previousLogin.body?.cancel();
  await loginRequest(tls, { ...account, password: newPassword });
  const control = await api(tls, taskApi, controlCookie);
  check(control.status === 200, 'unrelated B session remains valid');
  await control.body?.cancel();
  return {
    validationFocus: true,
    wrongPassword: 400,
    noFailedMutation: true,
    submittedOnce: true,
    changed: 200,
    cookieExpiry: true,
    oldSessionsRejected: 2,
    resetRejected: true,
    versionIncrement: 1,
    controlSession: 200,
  };
}

/** @description 실패 시도 한도까지 실제 B 계정 변경 UI를 사용해 Retry-After 확인 */
async function verifyRateLimit(page) {
  await page.goto(webOrigin + securityPath);
  await page.getByLabel('현재 비밀번호', { exact: true }).fill('잘못된 비밀번호');
  const replacement = randomBytes(24).toString('base64url');
  await page.getByLabel('새 비밀번호', { exact: true }).fill(replacement);
  await page.getByLabel('새 비밀번호 확인', { exact: true }).fill(replacement);
  const save = page.getByRole('button', { name: '비밀번호 변경', exact: true });
  for (let count = 0; count <= 10; count += 1) {
    const response = await submit(page, save, changeApi, 'POST');
    check(!(await response.headersArray()).some(({ name }) => name === 'set-cookie'), 'failure keeps SID');
    if (response.status() === 429) {
      const delay = await response.headerValue('retry-after');
      check(/^\d+$/.test(delay ?? ''), 'real 429 retains Retry-After');
      await page.getByText(`${Number(delay)}초 후 다시 시도해 주세요.`, { exact: false }).waitFor();
      return { status: 429, retryAfterObserved: true, attempts: count + 1 };
    }
    check(response.status() === 400, 'failed password change before throttle');
  }
  check(false, 'password change throttle not observed');
}

/** @description 실제 보호 페이지들의 키보드 테마 토글·새 탭·reload 및 좁은 레이아웃 */
async function verifyTheme(page, context, browser, cookie) {
  await page.getByRole('button', { name: '다크', exact: true }).focus();
  await page.keyboard.press('Enter');
  check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'protected dark keyboard toggle');
  const menu = page.getByRole('button', { name: '메뉴', exact: true });
  const drawer = page.getByRole('dialog', { name: '작업 공간' });
  const navigation = page.getByRole('navigation', { name: '작업 공간' });
  await page.setViewportSize({ width: 320, height: 700 });
  await menu.focus();
  await page.keyboard.press('Enter');
  await drawer.waitFor();
  check((await navigation.count()) === 1, 'one mobile workspace navigation');
  check((await page.getByRole('button', { name: '로그아웃', exact: true }).count()) === 1, 'one mobile logout');
  await dismissOverlay(page, drawer, menu);
  await menu.click();
  await navigation.getByRole('link', { name: '설정', exact: true }).click();
  await page.waitForURL((url) => url.pathname === settingsPath);
  await drawer.waitFor({ state: 'detached' });
  await menu.click();
  await drawer.waitFor();
  await page.setViewportSize({ width: 768, height: 900 });
  await drawer.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement?.matches('aside [aria-current="page"]'));
  check((await navigation.count()) === 1, 'desktop navigation restored on resize');
  const paths = ['/dashboard', tasksPath, settingsPath];
  const widths = [320, 768, 1280, 1468];
  for (const [index, path] of paths.entries()) {
    const label = ['대시보드', '업무', '설정'][index];
    await navigation.getByRole('link', { name: label, exact: true }).click();
    await page.waitForURL((url) => url.pathname === path);
    check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'dark theme survives route navigation');
    await page.reload();
    check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'dark theme survives route reload');
    for (const width of widths) {
      await page.setViewportSize({ width, height: 900 });
      check(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        `responsive layout without page overflow at ${width}`,
      );
    }
    check((await page.getByRole('banner').count()) === 1, 'one document banner');
  }
  const other = await context.newPage();
  await other.goto(webOrigin + tasksPath);
  check((await other.locator('html').getAttribute('data-theme')) === 'dark', 'new tab keeps dark');
  const painted = await browserContext(browser, cookie, {
    javaScriptEnabled: false,
    colorScheme: 'light',
  });
  try {
    await painted.addCookies([{ name: 'mw-theme', value: 'dark', url: webOrigin, secure: true }]);
    const first = await painted.newPage();
    await first.goto(webOrigin + tasksPath);
    const color = await first.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor);
    check(
      color === (await other.locator('body').evaluate((body) => getComputedStyle(body).backgroundColor)),
      'protected first paint and hydrated colors agree',
    );
  } finally {
    await painted.close();
    await other.close();
  }
  await page.getByRole('button', { name: '라이트', exact: true }).focus();
  await page.keyboard.press('Space');
  await page.reload();
  check(
    (await page.locator('html').getAttribute('data-theme')) === 'light',
    'protected light keyboard toggle persists',
  );
  await verifyAutoTheme(page);
  return {
    visited: paths.length,
    widths,
    darkNewTab: true,
    firstPaintMatched: true,
    autoFollowsOs: true,
    bannerCount: 1,
  };
}

/** @description 라우트 오류 화면의 “다시 시도”가 문서를 다시 요청하지 않고 복구하는지 확인 */
async function retryRoute(page) {
  let navigations = 0;
  const countNavigation = (request) => {
    if (request.isNavigationRequest()) navigations += 1;
  };
  check((await page.locator('[data-toast-surface]').count()) === 0, 'route error raises no central alarm');
  page.on('request', countNavigation);
  await page.getByRole('button', { name: '다시 시도', exact: true }).click();
  await page.getByText('전체 업무', { exact: true }).waitFor();
  page.off('request', countNavigation);
  check(navigations === 0, 'route retry keeps the document');
}

/** @description 실제 4102 장애 전후 공개와 보호 경로의 HTTP 및 쿠키 차이 */
async function verifyOutage(tls, page, cookie, setSessionMode) {
  const evidence = [];
  for (const mode of ['db-fault', 'stopped']) {
    await setSessionMode(mode);
    const home = await api(tls, '/', cookie);
    const homeHtml = await home.text();
    check(
      home.status === 200 &&
        !home.headers.has('set-cookie') &&
        homeHtml.includes('현재 로그인 상태를 확인할 수 없습니다.'),
      'public home outage HTTP 200 and safe notice',
    );
    for (const path of ['/dashboard', tasksPath, settingsPath, taskApi, profileApi]) {
      const protectedResponse = await api(tls, path, cookie);
      check(
        protectedResponse.status === 503 &&
          !protectedResponse.headers.has('set-cookie') &&
          !protectedResponse.headers.has('location'),
        'protected outage preserves SID and returns 503',
      );
      const body = await protectedResponse.text();
      check(!body.includes(cookie.slice(11)) && !body.includes('Session unavailable'), 'outage body has no internals');
      if (path === taskApi || path === profileApi) continue;
      check(
        body.includes('작업 공간을 열 수 없습니다.') && body.includes('서비스에 일시적으로 연결할 수 없습니다.'),
        'outage document shows only the route error screen',
      );
    }
    evidence.push({ mode, publicStatus: 200, protectedStatus: 503, cookieWrites: 0 });
  }
  check((await page.goto(`${webOrigin}/dashboard`))?.status() === 503, 'browser outage document HTTP 503');
  await setSessionMode('healthy');
  await retryRoute(page);
  const recovery = await api(tls, taskApi, cookie);
  check(recovery.status === 200, 'unchanged SID authorized after recovery');
  await recovery.body?.cancel();
  return { evidence, recovered: 200, documentKept: true };
}

/** @description 준비된 테스트 환경에서 완료한 흐름만 안전한 수치로 기록 */
async function verifyDashboard(tls, browser, accounts, { setSessionMode, setDashboardFault, dbOperation }) {
  const [account, control] = accounts;
  const cookie = await loginRequest(tls, account);
  const extraCookie = await loginRequest(tls, account);
  const controlCookie = await loginRequest(tls, control);
  const diagnostics = {
    consoleErrors: 0,
    consoleWarnings: 0,
    pageErrors: 0,
    expectedHttp: 0,
    serverFunctions: 0,
  };
  const consoleKinds = [];
  const guest = await browserContext(browser);
  const member = await browserContext(browser, cookie);
  const counterpart = await browserContext(browser, controlCookie);
  const result = {};
  let step = 'CTA';
  try {
    for (const context of [guest, member, counterpart]) observe(context, diagnostics, consoleKinds);
    const landing = await guest.newPage();
    check((await landing.goto(webOrigin))?.status() === 200, 'guest home HTTP 200');
    await landing.getByRole('link', { name: '대시보드', exact: true }).click();
    await landing.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === '/dashboard');
    const page = await member.newPage();
    check((await page.goto(webOrigin))?.status() === 200, 'member home HTTP 200');
    await page.getByRole('link', { name: '대시보드', exact: true }).click();
    await page.waitForURL(`${webOrigin}/dashboard`);
    await page.getByText('전체 업무', { exact: true }).waitFor();
    await page.getByText(`한글 검증 ${account.marker}`, { exact: true }).waitFor();
    result.cta = {
      guest: '/login?returnTo=%2Fdashboard',
      member: '/dashboard',
      summary: true,
      recent: true,
    };

    step = 'safe dashboard API error';
    await setDashboardFault(true);
    try {
      const failed = await page.reload();
      check(failed?.status() === 500, 'dashboard loader failure HTTP 500');
      const html = (await failed?.text()) ?? '';
      check(
        /요청을 처리하지 못했습니다\.\s*오류 코드 BFF_500 · 요청 ID [\da-f-]{36}/.test(html),
        'server text, code and request ID in the first HTML',
      );
      check(
        !html.includes('PRIVATE_FIXTURE_BODY') && !html.includes(cookie.slice(11)),
        'neither the upstream body nor the session is in the document',
      );
      await page.getByText(/오류 코드 BFF_500 · 요청 ID [\da-f-]{36}/).waitFor();
      check(
        !(await page.locator('body').textContent())?.includes('PRIVATE_FIXTURE_BODY'),
        'upstream body not rendered',
      );
    } finally {
      await setDashboardFault(false);
    }
    await retryRoute(page);
    result.failure = { safeCode: true, requestId: true, rawBody: 0, recovered: true, documentKept: true };

    step = 'theme';
    result.theme = await verifyTheme(page, member, browser, cookie);
    step = 'tasks';
    try {
      result.tasks = await verifyTasks(tls, member, page, cookie, controlCookie);
    } catch (error) {
      result.tasks = {
        status: 'FAIL',
        reason: error instanceof ArtifactFailure ? error.message : error.name,
      };
    }
    step = 'settings';
    result.settings = await verifySettings(tls, page, cookie, (part) => {
      step = `settings: ${part}`;
    });
    step = 'session outage';
    const outagePage = await counterpart.newPage();
    result.outage = await verifyOutage(tls, outagePage, controlCookie, setSessionMode);
    await outagePage.close();
    step = 'password change';
    result.password = await verifyPasswordChange({
      tls,
      page,
      client: member,
      account,
      cookie,
      extraCookie,
      controlCookie,
      dbOperation,
    });
    step = 'rate limit';
    const controlPage = await counterpart.newPage();
    result.rateLimit = await verifyRateLimit(controlPage);
    step = 'logout';
    await controlPage.getByRole('button', { name: '로그아웃', exact: true }).click();
    await controlPage.waitForURL((url) => url.pathname === '/login');
    await controlPage.goto(webOrigin + tasksPath);
    await controlPage.waitForURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === tasksPath);
    result.logout = { protectedReentryBlocked: true };
    step = 'revoke all';
    result.revokeAll = await verifyRevokeAll({
      tls,
      browser,
      account: control,
      observeContext: (context) => observe(context, diagnostics, consoleKinds),
      setSessionMode,
    });
    check(result.tasks.status !== 'FAIL', 'task smoke failed');
    step = 'browser diagnostics';
    check(
      Object.entries(diagnostics).every(([key, count]) => key === 'expectedHttp' || count === 0),
      `unexpected diagnostics ${JSON.stringify(diagnostics)}`,
    );
    return { ...result, diagnostics };
  } catch (error) {
    const reason = error instanceof ArtifactFailure ? error.message : error.name;
    return { ...result, diagnostics, consoleKinds, status: 'FAIL', reason: `${step}: ${reason}` };
  } finally {
    await Promise.all([guest.close(), member.close(), counterpart.close()]);
  }
}

export { browserContext, verifyDashboard };
