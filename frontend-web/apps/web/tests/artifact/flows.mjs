/**
 * 파일명: tests/artifact/flows.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 실제 TLS 문서의 CSP·테마·사용자 격리 Go 스모크
 */

import { randomBytes } from 'node:crypto';
import { ArtifactFailure, authCookiePair, bffPrefix, check, loginRequest, tasksPath, webOrigin } from './fixtures.mjs';

const loginPath = `${bffPrefix}/auth/login`;
const logoutPath = `${bffPrefix}/auth/logout`;
const resetPath = `${bffPrefix}/api/v1/auth/password-reset/complete`;
const dashboardPath = `${bffPrefix}/api/v1/task`;
const appSecret = /(?:accessToken|refreshToken|access_token=|refresh_token=|eyJ[A-Za-z0-9_-]+\.)/;

/** @description 문서와 스크립트는 기록하지 않고 응답 및 통계만 검증 */
async function documentSample(tls, path, cookie) {
  const response = await tls.fetch(path, {
    headers: { accept: 'text/html', ...(cookie ? { cookie } : {}) },
  });
  const decoder = new TextDecoder();
  let html = '';
  let chunks = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      chunks += 1;
      html += decoder.decode(chunk, { stream: true });
    }
    html += decoder.decode();
  }
  return { response, html, chunks };
}

/** @description 화면 자격을 저장하지 않는 브라우저 오류 건수 */
function countErrors(page, expectedHttp, expectedDiagnostics = []) {
  const counts = { consoleErrors: 0, consoleWarnings: 0, pageErrors: 0 };
  page.on('console', (message) => {
    if (message.type() === 'error') {
      if (
        expectedHttp &&
        message.location().url === webOrigin + expectedHttp.path &&
        message
          .text()
          .startsWith(`Failed to load resource: the server responded with a status of ${expectedHttp.status} `)
      )
        expectedDiagnostics.push(expectedHttp.status);
      else counts.consoleErrors += 1;
    }
    if (message.type() === 'warning') counts.consoleWarnings += 1;
  });
  page.on('pageerror', () => {
    counts.pageErrors += 1;
  });
  return counts;
}

/** @description 자동 테마의 명시·오염 쿠키 정리와 OS 색상 복귀 확인 */
async function verifyAutoTheme(page) {
  const context = page.context();
  const url = page.url();
  const readThemeCookie = async () => (await context.cookies(url)).find((cookie) => cookie.name === 'mw-theme');
  const assertAuto = async (tab, scheme) => {
    const html = tab.locator('html');
    check((await html.getAttribute('data-theme')) === null, 'auto removes data-theme');
    for (const [name, pressed] of [
      ['자동', 'true'],
      ['라이트', 'false'],
      ['다크', 'false'],
    ]) {
      check(
        (await tab.getByRole('button', { name, exact: true }).getAttribute('aria-pressed')) === pressed,
        `auto theme pressed state: ${name}`,
      );
    }
    check(
      (await html.evaluate((element) => getComputedStyle(element).colorScheme)) === scheme,
      `auto follows OS ${scheme}`,
    );
  };

  check(await readThemeCookie(), 'explicit theme cookie before auto');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.getByRole('button', { name: '자동', exact: true }).press('Space');
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-theme'));
  await assertAuto(page, 'light');
  check(!(await readThemeCookie()), 'auto deletes explicit theme cookie');
  await page.emulateMedia({ colorScheme: 'dark' });
  await assertAuto(page, 'dark');
  await page.reload();
  await assertAuto(page, 'dark');

  const other = await context.newPage();
  try {
    await other.emulateMedia({ colorScheme: 'dark' });
    await other.goto(url);
    await assertAuto(other, 'dark');
    check(!(await readThemeCookie()), 'auto new documents leave theme cookie unset');
  } finally {
    await other.close();
  }

  const cookieUrl = new URL(url);
  await context.addCookies([
    {
      name: 'mw-theme',
      value: 'invalid',
      url: cookieUrl.origin,
      sameSite: 'Lax',
      secure: cookieUrl.protocol === 'https:',
    },
  ]);
  await page.reload();
  check((await readThemeCookie())?.value === 'invalid', 'invalid theme cookie survives reload');
  await assertAuto(page, 'dark');
  await page.getByRole('button', { name: '자동', exact: true }).click();
  check(!(await readThemeCookie()), 'reselecting auto deletes the invalid theme cookie');
  await assertAuto(page, 'dark');
}

/** @description JavaScript 차단 시 첫 색과 JS 허용 시 hydration 색상 대조 */
async function verifyTheme(browser, origin = webOrigin) {
  const { hostname, protocol } = new URL(origin);
  const isSecure = protocol === 'https:';
  const cases = [
    { cookie: 'light', scheme: 'dark', expected: 'light' },
    { cookie: 'dark', scheme: 'light', expected: 'dark' },
    { scheme: 'dark', expected: 'dark' },
    { scheme: 'light', expected: 'light' },
    { cookie: 'invalid', scheme: 'dark', expected: 'dark' },
  ];
  const results = [];
  for (const sample of cases) {
    const context = await browser.newContext({
      ignoreHTTPSErrors: true,
      javaScriptEnabled: false,
      colorScheme: sample.scheme,
    });
    try {
      if (sample.cookie)
        await context.addCookies([{ name: 'mw-theme', value: sample.cookie, url: origin, secure: isSecure }]);
      const page = await context.newPage();
      const response = await page.goto(origin);
      const html = page.locator('html');
      const attr = await html.getAttribute('data-theme');
      const explicit = sample.cookie === 'dark' || sample.cookie === 'light' ? sample.cookie : null;
      const scheme = await html.evaluate((element) => getComputedStyle(element).colorScheme);
      check(
        response?.status() === 200 && attr === explicit && scheme === sample.expected,
        `JS-disabled SSR theme ${sample.expected}`,
      );
      results.push({
        cookie: explicit ?? (sample.cookie ? 'invalid' : 'unset'),
        os: sample.scheme,
        dataTheme: attr,
        scheme,
      });
    } finally {
      await context.close();
    }
  }

  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    colorScheme: 'dark',
    viewport: { width: 1468, height: 900 },
  });
  try {
    const page = await context.newPage();
    const errors = countErrors(page);
    await context.addCookies([{ name: 'mw-theme', value: 'light', url: origin, secure: isSecure }]);
    const html = page.locator('html');
    let release;
    const hydrated = new Promise((resolve) => {
      release = resolve;
    });
    const themeRequests = [];
    page.on('request', (request) => {
      if (request.resourceType() === 'xhr' || request.resourceType() === 'fetch')
        themeRequests.push(new URL(request.url()).pathname);
    });
    await page.route('**/*.js', async (route) => {
      await hydrated;
      await route.continue();
    });
    try {
      await page.goto(origin, { waitUntil: 'commit' });
      await page.waitForFunction(() => getComputedStyle(document.documentElement).colorScheme === 'light');
      check((await html.getAttribute('data-theme')) === 'light', 'before hydration theme');
    } finally {
      release();
    }
    await page.waitForLoadState('load');
    check(
      (await html.evaluate((element) => getComputedStyle(element).colorScheme)) === 'light',
      'hydration preserves first CSS theme',
    );
    const dark = page.getByRole('button', { name: '다크', exact: true });
    const light = page.getByRole('button', { name: '라이트', exact: true });
    await dark.press('Space');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    const themeCookie = (await context.cookies()).find((cookie) => cookie.name === 'mw-theme');
    check(
      themeCookie?.secure === isSecure &&
        !themeCookie.httpOnly &&
        themeCookie.path === '/' &&
        themeCookie.domain === hostname &&
        themeCookie.sameSite === 'Lax',
      'host-only theme cookie attributes',
    );
    await page.reload();
    check((await html.getAttribute('data-theme')) === 'dark', 'theme retained after reload');
    const second = await context.newPage();
    await second.goto(origin);
    check((await second.locator('html').getAttribute('data-theme')) === 'dark', 'theme retained in new tab');
    await light.press('Space');
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
    await second.close();
    await verifyAutoTheme(page);
    check(await html.evaluate((element) => element.scrollWidth <= element.clientWidth), '1468 px viewport fits');
    check(
      themeRequests.length === 0 && Object.values(errors).every((count) => count === 0),
      `theme hydration: request and warning counts ${JSON.stringify({ requests: themeRequests.length, ...errors })}`,
    );
    return {
      jsDisabledCases: results,
      delayedHydrationColorUnchanged: true,
      keyboardToggles: 3,
      autoFollowsOs: true,
      invalidCookieClearedInAuto: true,
      themeReadingRequests: 0,
      ...errors,
    };
  } finally {
    await context.close();
  }
}

/** @description 프로덕션 SSR 헤더, CSP nonce, 로그인 키보드 검증 */
async function verifyHeaders(tls, browser) {
  const documents = await Promise.all([
    documentSample(tls, '/login', 'mw-theme=dark'),
    documentSample(tls, '/login', 'mw-theme=light'),
  ]);
  const nonces = [];
  const samples = documents.map(({ response, html, chunks }, index) => {
    const { headers } = response;
    const csp = headers.get('content-security-policy') ?? '';
    const nonce = /script-src 'self' 'nonce-([^']+)'/.exec(csp)?.[1];
    const scripts = Array.from(html.matchAll(/<script\b[^>]*>/gi), (match) => match[0]);
    check(
      response.status === 200 && nonce && scripts.length > 0 && chunks > 0 && html.endsWith('</html>'),
      'streamed SSR document and scripts',
    );
    check(
      scripts.every((tag) => /\bnonce="([^"]+)"/.exec(tag)?.[1] === nonce),
      'scripts match their request nonce',
    );
    check(
      !csp.includes("'unsafe-inline'") && csp.includes("frame-ancestors 'none'") && !/<[^>]+\sstyle=/.test(html),
      'strict CSP/no inline styles',
    );
    check(
      headers.get('strict-transport-security')?.includes('max-age=') &&
        headers.get('x-content-type-options') === 'nosniff' &&
        headers.get('referrer-policy') === 'strict-origin-when-cross-origin' &&
        headers.get('cache-control') === 'private, no-store',
      'document security headers',
    );
    check(html.includes(`data-theme="${index === 0 ? 'dark' : 'light'}"`), 'concurrent production themes isolated');
    nonces.push(nonce);
    return { nonce: '[MASKED]', scriptCount: scripts.length, chunks, matches: true };
  });
  check(nonces[0] !== nonces[1], 'unique nonces across requests');

  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 320, height: 740 },
  });
  try {
    const page = await context.newPage();
    const errors = countErrors(page);
    await page.goto(`${webOrigin}/login`);
    await page.keyboard.press('Tab');
    check(
      await page
        .getByRole('link', { name: '본문으로 건너뛰기' })
        .evaluate((element) => element === document.activeElement),
      'first keyboard focus is skip link',
    );
    await page.keyboard.press('Enter');
    check(
      await page.getByRole('main').evaluate((element) => element === document.activeElement),
      'skip link focuses main',
    );
    await page.getByRole('button', { name: '로그인', exact: true }).click();
    await page.getByRole('alertdialog').getByText('올바른 이메일 주소를 입력해 주세요.').waitFor();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
    await page.waitForFunction(() => document.activeElement?.id === 'login-email');
    check(
      await page.locator('html').evaluate((element) => element.scrollWidth <= element.clientWidth),
      '320 px viewport fits',
    );
    check(
      Object.values(errors).every((count) => count === 0),
      `login hydrated without warnings ${JSON.stringify(errors)}`,
    );
    return {
      samples,
      distinctNonces: true,
      hydration: { ...errors, skipLink: true, invalidFieldFocus: true, fits320px: true },
      theme: await verifyTheme(browser),
    };
  } finally {
    await context.close();
  }
}

/** @description 두 신원의 HTML, dehydrated 상태와 쿠키 재사용·폐기를 독립 검증 */
async function verifyIsolation(tls, accounts) {
  const cookies = await Promise.all([loginRequest(tls, accounts[0]), loginRequest(tls, accounts[1], true)]);
  const documents = await Promise.all(cookies.map((cookie) => documentSample(tls, tasksPath, cookie)));
  const credentials = [
    ...cookies.map((cookie) => cookie.slice('__Host-sid='.length)),
    ...accounts.map((account) => account.password),
  ];
  const isolated = documents.map(({ response, html, chunks }, index) => {
    const own = accounts[index].marker;
    const foreign = accounts[1 - index].marker;
    const tags = /<script\b[^>]*>[\s\S]*?<\/script>/gi;
    const hydrated = Array.from(html.matchAll(tags), (match) => match[0]).join('');
    check(
      response.status === 200 && response.headers.get('cache-control') === 'private, no-store' && chunks > 0,
      `authorized SSR document ${response.status}`,
    );
    check(
      html.replaceAll(tags, '').includes(own) &&
        hydrated.includes(own) &&
        hydrated.includes('routeQueryList') &&
        hydrated.includes('payload') &&
        hydrated.includes('taskNm') &&
        html.replaceAll(tags, '').includes(accounts[index].otherTitle) &&
        !html.includes(foreign) &&
        !html.includes(accounts[1 - index].otherTitle),
      'independent user SSR and dehydrated state',
    );
    check(
      !appSecret.test(html) && credentials.every((secret) => !html.includes(secret)),
      'HTML/Query do not expose credentials',
    );
    return {
      account: index === 0 ? 'A' : 'B',
      chunks,
      ownMarkup: true,
      ownQuery: true,
      credentials: 0,
    };
  });
  const guest = await documentSample(tls, '/');
  const member = await documentSample(tls, '/', cookies[0]);
  for (const sample of [guest, member]) {
    check(
      sample.response.status === 200 &&
        !sample.response.headers.has('location') &&
        sample.html.includes('href="/login"') &&
        sample.html.includes('href="/dashboard"'),
      'public landing HTTP 200 and both CTA',
    );
  }
  check(
    guest.html.includes('게스트') &&
      member.html.includes('로그인 상태') &&
      credentials.every((secret) => !member.html.includes(secret)),
    'landing session status with no credentials',
  );
  const api = await tls.fetch(dashboardPath, { headers: { cookie: cookies[0] } });
  const json = await api.text();
  check(
    api.status === 200 && !appSecret.test(json) && credentials.every((secret) => !json.includes(secret)),
    'BFF protected JSON does not expose credentials',
  );
  const logout = await tls.fetch(logoutPath, {
    method: 'POST',
    headers: { origin: webOrigin, cookie: cookies[0] },
  });
  check(logout.status === 204, 'logout status');
  authCookiePair(logout.headers, { expired: true });
  const revoked = await tls.fetch(dashboardPath, { headers: { cookie: cookies[0] } });
  check(revoked.status === 401, 'old SID revoked immediately');
  authCookiePair(revoked.headers, { expired: true });
  const after = await documentSample(tls, `${tasksPath}?q=private`, cookies[0]);
  const location = new URL(after.response.headers.get('location'), webOrigin);
  check(
    after.response.status >= 300 &&
      after.response.status < 400 &&
      location.origin === webOrigin &&
      location.pathname === '/login' &&
      location.searchParams.get('returnTo') === `${tasksPath}?q=private`,
    'revoked SSR redirects to safe internal returnTo',
  );
  authCookiePair(after.response.headers, { expired: true });
  const remaining = await documentSample(tls, tasksPath, cookies[1]);
  check(
    remaining.response.status === 200 && remaining.html.includes(accounts[1].marker),
    'another user stays signed in',
  );
  return {
    isolated,
    homepage: { guest: guest.response.status, member: member.response.status, redirects: 0 },
    logout: logout.status,
    revoked: revoked.status,
    remaining: remaining.response.status,
  };
}

/** @description 실제 CDP IME 이벤트가 필터 폼을 조기 제출하지 않는지 검증 */
async function verifyComposition(context, page, filter, text = '한글', checkEnter = true) {
  const before = page.url();
  await filter.focus();
  const cdp = await context.newCDPSession(page);
  try {
    await cdp.send('Input.imeSetComposition', {
      text,
      selectionStart: text.length,
      selectionEnd: text.length,
    });
    check((await filter.inputValue()) === text, 'intermediate composed input');
    if (checkEnter) {
      await filter.press('Enter');
      check(
        page.url() === before && (await filter.inputValue()) === text,
        'single-line composition suppressed early submit',
      );
    }
    await cdp.send('Input.insertText', { text });
  } finally {
    await cdp.detach();
  }
}

/** @description 브라우저 로그인·내부 복귀·다른 탭·로그아웃 테스트 */
async function verifyLoginFlow(browser, account, verifyIme = false) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 820 },
  });
  context.setDefaultTimeout(5_000);
  let step = 'login';
  try {
    const page = await context.newPage();
    const expectedHttpDiagnostics = [];
    const errors = countErrors(page, { path: loginPath, status: 401 }, expectedHttpDiagnostics);
    await page.goto(`${webOrigin}/login?returnTo=%2F%2Fnot-myweb.invalid%2F`);
    await page.getByLabel('이메일').fill(`  ${account.username}  `);
    await page.getByLabel('비밀번호', { exact: true }).fill('wrong-password-fixture');
    const [rejected] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === loginPath),
      page.getByRole('button', { name: '로그인', exact: true }).click(),
    ]);
    check(rejected.request().method() === 'POST' && rejected.status() === 401, 'browser rejects the wrong password');
    const failure = await rejected.json();
    check(
      failure?.status === false &&
        failure.code === 'AUTH_401_INVALID' &&
        typeof failure.message === 'string' &&
        failure.message === failure.message.trim() &&
        /^[가-힣][가-힣 .]{0,199}$/u.test(failure.message),
      'invalid credentials return a safe Korean error envelope',
    );
    const loginAlert = page.getByRole('alert');
    await loginAlert.waitFor();
    check(
      (await loginAlert.textContent())?.trim() ===
        `${failure.message}\n오류 코드 ${failure.code} · 요청 ID ${failure.requestId}` &&
        (await page.getByText(failure.message).count()) === 1,
      'login shows the returned business error and its request ID exactly once',
    );
    await page.getByLabel('비밀번호', { exact: true }).fill(account.password);
    await page.getByLabel('로그인 유지').check();
    const [login] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === loginPath),
      page.getByRole('button', { name: '로그인', exact: true }).click(),
    ]);
    check(
      login.request().method() === 'POST' &&
        login.status() === 204 &&
        login.request().postDataJSON().username === account.username &&
        login.request().postDataJSON().rememberMe === true,
      `browser login transformed payload/status: ${login.status()}`,
    );
    step = 'safe return';
    await page.waitForURL(`${webOrigin}/dashboard`);
    await page.getByRole('link', { name: '업무', exact: true }).click();
    await page.waitForURL((url) => url.pathname === tasksPath);
    await page.getByRole('button', { name: `한글 검증 ${account.marker}`, exact: true }).waitFor();
    const cookies = (await context.cookies()).filter((cookie) => cookie.name !== 'mw-theme');
    check(
      cookies.length === 1 &&
        cookies[0].name === '__Host-sid' &&
        cookies[0].secure &&
        cookies[0].httpOnly &&
        cookies[0].expires > 0,
      'Chrome accepts secure persistent SID only',
    );
    check(
      await page.evaluate(
        () =>
          !/__Host-sid|access_token|refresh_token|accessToken|refreshToken|eyJ[A-Za-z0-9_-]+\./.test(
            document.cookie + JSON.stringify(localStorage) + JSON.stringify(sessionStorage),
          ),
      ),
      'browser JS and storage credential scan',
    );
    step = 'filter';
    const filter = page.getByLabel('업무 검색');
    const otherTask = page.getByRole('button', { name: account.otherTitle, exact: true });
    await otherTask.waitFor();
    if (verifyIme) {
      await verifyComposition(context, page, filter);
      check(
        !new URL(page.url()).searchParams.has('q') && (await otherTask.isVisible()),
        'IME leaves filters unapplied',
      );
      await page.getByRole('button', { name: '필터 적용', exact: true }).click();
    } else {
      await filter.fill('한글');
      await filter.press('Enter');
    }
    await page.waitForURL((url) => url.searchParams.get('q') === '한글');
    await otherTask.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: `한글 검증 ${account.marker}`, exact: true }).waitFor();
    check((await filter.inputValue()) === '한글', 'applied filter keeps the submitted draft');
    const second = await context.newPage();
    await second.goto(page.url());
    await second.getByRole('button', { name: `한글 검증 ${account.marker}`, exact: true }).waitFor();
    step = 'member landing';
    check((await page.goto(webOrigin))?.status() === 200, 'member landing status');
    await page.getByText('로그인 상태', { exact: true }).waitFor();
    check(
      (await page.reload())?.status() === 200 && new URL(page.url()).pathname === '/',
      'member reload stays at landing',
    );
    step = 'logout';
    const [logout] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === logoutPath),
      page.getByRole('button', { name: '로그아웃', exact: true }).click(),
    ]);
    check(logout.request().method() === 'POST' && logout.status() === 204, 'browser logout HTTP status');
    await page.getByText('게스트', { exact: true }).waitFor();
    await second.waitForURL((url) => url.pathname === '/login');
    check(
      new URL(page.url()).pathname === '/' && (await page.reload())?.status() === 200,
      'guest reload remains public',
    );
    check(
      Object.values(errors).every((count) => count === 0),
      `browser flow warning counts ${JSON.stringify(errors)}`,
    );
    return {
      login: login.status(),
      rejectedLogin: rejected.status(),
      expectedHttpDiagnostics: expectedHttpDiagnostics.length,
      logout: logout.status(),
      safeRedirect: true,
      logoutPropagated: true,
      landingRetained: true,
      ime: verifyIme,
      ...errors,
    };
  } catch (error) {
    if (error instanceof Error && !(error instanceof ArtifactFailure))
      check(false, `login browser step failed: ${step} (${error.name})`);
    throw error;
  } finally {
    await context.close();
  }
}

/** @description 실제 공개 인증 화면에서 가입 멱등과 reset 토큰·세션 처리 검증 */
async function verifyAccountRoutes(tls, browser, account, seedReset) {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  context.setDefaultTimeout(15_000);
  let step = 'signup';
  try {
    const page = await context.newPage();
    const expectedHttpDiagnostics = [];
    const errors = countErrors(page, { path: resetPath, status: 400 }, expectedHttpDiagnostics);
    const signupPath = `${bffPrefix}/api/v1/auth/signup`;
    await page.goto(`${webOrigin}/signup`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '가입하기' }).click();
    await page.getByRole('alertdialog').getByText('이름을 2자 이상 입력해 주세요.').waitFor();
    await page.getByRole('alertdialog').getByRole('button', { name: '확인' }).click();
    await page.getByRole('alertdialog').waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.id === 'signup-name');
    await page.getByLabel('이름').fill('QA fixture');
    await page.getByLabel('이메일').fill(account.username);
    await page.getByLabel('비밀번호').fill(account.password);
    const [signup] = await Promise.all([
      page.waitForResponse((response) => new URL(response.url()).pathname === signupPath),
      page.getByRole('button', { name: '가입하기' }).click(),
    ]);
    check(
      signup.request().method() === 'POST' && signup.status() === 201 && !appSecret.test(await signup.text()),
      `signup without credentials: ${signup.status()}`,
    );
    await page.getByText('가입을 완료했습니다. 로그인해 주세요.').waitFor();
    const request = signup.request();
    const replay = await tls.fetch(signupPath, {
      method: 'POST',
      headers: {
        origin: webOrigin,
        'content-type': 'application/json',
        'idempotency-key': request.headers()['idempotency-key'],
      },
      body: request.postData(),
    });
    check(replay.status === 201, `idempotent signup returns original status ${replay.status}`);
    await replay.body?.cancel();
    const cookie = await loginRequest(tls, account);
    step = 'forgot-password';
    const notices = [];
    for (const email of [account.username, account.username.replace('-c@', '-unknown@')]) {
      await page.goto(`${webOrigin}/forgot-password`, { waitUntil: 'networkidle' });
      await page.getByLabel('이메일').fill(email);
      await page.getByRole('button', { name: '재설정 요청' }).click();
      await page.getByText('등록된 계정이라면 재설정 안내를 받을 수 있습니다.').waitFor();
      notices.push(await page.getByRole('status').textContent());
    }
    check(notices[0] === notices[1], 'no account enumeration');
    step = 'reset-password';
    const token = randomBytes(32).toString('base64url');
    const expired = randomBytes(32).toString('base64url');
    const password = randomBytes(24).toString('base64url');
    await seedReset(account.username, token, false);
    await page.goto(`${webOrigin}/reset-password?token=${token}`, { waitUntil: 'networkidle' });
    await page.getByText('유효한 재설정 링크가 필요합니다.', { exact: true }).waitFor();
    check((await page.getByLabel('새 비밀번호').count()) === 0, 'a query token opens no reset form');
    await page.goto(`${webOrigin}/reset-password#token=${token}`, { waitUntil: 'networkidle' });
    await page.waitForURL(`${webOrigin}/reset-password`);
    await page.getByLabel('새 비밀번호').fill(password);
    await page.getByRole('button', { name: '비밀번호 변경' }).click();
    await page.getByText('비밀번호를 변경했습니다. 새 비밀번호로 로그인해 주세요.').waitFor();
    const denied = await tls.fetch(dashboardPath, { headers: { cookie } });
    check(denied.status === 401, 'password reset invalidated the old session');
    await denied.body?.cancel();
    step = 'reset replay and expiry';
    for (const reset of [token, expired]) {
      if (reset === expired) await seedReset(account.username, reset, true);
      // A hash-only change on the same path would not load a new document.
      await page.goto('about:blank');
      await page.goto(`${webOrigin}/reset-password#token=${reset}`, { waitUntil: 'networkidle' });
      await page.waitForURL(`${webOrigin}/reset-password`);
      await page.getByLabel('새 비밀번호').fill(password);
      const [rejected] = await Promise.all([
        page.waitForResponse((response) => new URL(response.url()).pathname === resetPath),
        page.getByRole('button', { name: '비밀번호 변경' }).click(),
      ]);
      check(
        rejected.request().method() === 'POST' &&
          rejected.status() === 400 &&
          (await rejected.json()).code === 'AUTH_400_RESET_INVALID_OR_EXPIRED',
        'password reset replay/expiry rejects with 400',
      );
      await page.getByText('비밀번호 재설정 링크가 올바르지 않거나 만료되었습니다').waitFor();
    }
    check(
      Object.values(errors).every((count) => count === 0),
      `account browser flow warning counts ${JSON.stringify(errors)}`,
    );
    return {
      signup: 201,
      idempotentReplay: 201,
      nonEnumeration: true,
      queryTokenIgnored: true,
      fragmentScrubbed: true,
      resetOneTime: true,
      expiredRejected: true,
      oldSession: 401,
      expectedHttpDiagnostics: expectedHttpDiagnostics.length,
      ...errors,
    };
  } catch (error) {
    if (error instanceof Error && !(error instanceof ArtifactFailure))
      check(false, `account browser step failed: ${step} (${error.name})`);
    throw error;
  } finally {
    await context.close();
  }
}

export {
  verifyAccountRoutes,
  verifyAutoTheme,
  verifyComposition,
  verifyHeaders,
  verifyIsolation,
  verifyLoginFlow,
  verifyTheme,
};
