/**
 * 파일명: tests/artifact/showcase.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 독립 Showcase 빌드와 Core TLS 인증의 격리 검증
 */

import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';
import project from '../../../../project.json' with { type: 'json' };
import { cspStats, observeBrowserCsp, observeCsp } from './csp.mjs';
import { ArtifactFailure, check } from './fixtures.mjs';
import { verifyComposition, verifyTheme } from './flows.mjs';
import { webOrigin } from './tls.mjs';

const showcaseOrigin = project.local.showcase;
const artifact = new URL('../../../showcase/dist/prod/nitro/server/index.mjs', import.meta.url);
const showcaseRoutes = [
  ['/', `${project.name} Showcase`],
  ['/sample', '업무 화면 샘플'],
  ['/sample/dashboard', '업무 대시보드'],
  ['/sample/crud', '업무 CRUD'],
  ['/sample/form', '업무 신청 폼'],
  ['/sample/admin', '관리자 데모'],
  ['/sample/portfolio', '샘플 포트폴리오'],
  ['/portfolio', 'Showcase 포트폴리오'],
  ['/component', '컴포넌트 카탈로그'],
];

/** @description 픽스처 전용 프로세스의 네트워크 시스템 호출과 리스너 종료 관찰 */
async function withShowcase(appEnv, callback) {
  const directory = await mkdtemp(join(tmpdir(), 'myweb-showcase-'));
  const trace = join(directory, 'connections');
  const server = spawn(
    'strace',
    ['-f', '-qq', '-o', trace, '-e', 'trace=connect', process.execPath, artifact.pathname],
    {
      env: {
        PATH: process.env.PATH,
        NODE_ENV: 'production',
        APP_ENV: appEnv,
        SHOWCASE_ORIGIN: showcaseOrigin,
        NITRO_HOST: '127.0.0.1',
        NITRO_PORT: '4110',
      },
      detached: true,
      stdio: 'ignore',
    },
  );
  try {
    let ready = false;
    for (let attempt = 0; attempt < 40 && server.exitCode === null; attempt += 1) {
      try {
        const response = await fetch('http://127.0.0.1:4110/', {
          signal: AbortSignal.timeout(500),
        });
        await response.body?.cancel();
        if (response.status === 200) {
          ready = true;
          break;
        }
      } catch {
        /* Listener is starting. */
      }
      await pause(100);
    }
    check(ready, 'Showcase fixture-only artifact readiness');
    const result = await callback();
    const outbound = (await readFile(trace, 'utf8')).split('\n').filter((line) => /connect\(.*AF_INET/.test(line));
    check(outbound.length === 0, 'Showcase SSR outbound IPv4/IPv6 connect count');
    return { appEnv, ssrTcpConnect: outbound.length, ...result };
  } finally {
    if (server.pid && server.exitCode === null && server.signalCode === null) {
      const stopped = once(server, 'exit');
      process.kill(-server.pid, 'SIGTERM');
      await stopped;
    }
    await rm(directory, { recursive: true, force: true });
  }
}

/** @description 실제 요청과 worker를 추적하되 쿠키 값은 비교 후 버림 */
async function browserJourney(browser, account) {
  const context = await browser.newContext({
    ignoreHTTPSErrors: true,
    viewport: { width: 1280, height: 820 },
    colorScheme: 'light',
    deviceScaleFactor: 2,
  });
  context.setDefaultTimeout(5000);
  const journal = await observeCsp(context);
  const page = await context.newPage();
  let active = !account;
  const requests = [];
  const responses = [];
  const workers = [];
  const diagnostics = [];
  const nonces = new Set();
  page.on('console', (event) => {
    if (active && ['warning', 'error'].includes(event.type())) diagnostics.push(event.text().split(':')[0]);
  });
  page.on('pageerror', (error) => {
    if (active) diagnostics.push(error.name);
  });
  page.on('worker', (worker) => {
    if (active) workers.push(new URL(worker.url()).origin);
  });
  context.on('request', (request) => {
    if (active) requests.push(request);
  });
  context.on('response', (response) => {
    if (active) responses.push(response);
  });
  try {
    let coreBefore;
    let coreAfter;
    let coreSignedOut;
    if (account) {
      await page.goto(`${webOrigin}/login`);
      await page.getByLabel('이메일').fill(account.username);
      await page.getByLabel('비밀번호', { exact: true }).fill(account.password);
      await button(page, '로그인').click();
      await page.waitForURL(`${webOrigin}/dashboard`);
      coreBefore = await positiveCore(page);
      await page.goto(webOrigin);
      await button(page, '라이트').click();
      const link = page.getByRole('link', { name: 'Showcase 둘러보기', exact: true });
      check(
        (await link.count()) === 1 && (await link.getAttribute('href')) === showcaseOrigin,
        'Core ON one clean Showcase origin link',
      );
      active = true;
      await link.click();
      await page.waitForURL(`${showcaseOrigin}/`);
    }
    let dashboardChart;
    for (const [path, title] of showcaseRoutes) {
      await inspectDocument(page, await page.goto(showcaseOrigin + path), title, nonces);
      if (path === '/') {
        const main = page.getByRole('main');
        for (const [name, href] of [
          ['컴포넌트 카탈로그', '/component'],
          ['포트폴리오 사례', '/portfolio'],
        ]) {
          check(
            (await main.getByRole('link', { name, exact: true }).getAttribute('href')) === href,
            `Showcase home link: ${name}`,
          );
        }
      }
      await inspectDocument(page, await page.reload(), title, nonces);
      if (path === '/sample/dashboard') {
        const metrics = page.getByRole('region', { name: '업무 지표', exact: true });
        const statRows = await metrics
          .locator('dl')
          .evaluateAll((rows) => rows.map((row) => [...row.children].map((item) => item.textContent)));
        check(
          JSON.stringify(statRows) ===
            JSON.stringify([
              ['완료 업무', '42', '전월 대비 +13건'],
              ['진행 업무', '16', '전월 대비 -5건'],
              ['참여 팀', '3'],
            ]),
          'Showcase dashboard fixture totals and month deltas',
        );
        const chart = page.getByRole('img', { name: '월별 업무', exact: true });
        const wideChart = await chart.evaluate((canvas) => canvas.clientWidth);
        await page.setViewportSize({ width: 320, height: 820 });
        try {
          check(
            (await chart.evaluate((canvas) => canvas.clientWidth)) < wideChart,
            'dashboard chart narrows with the viewport',
          );
          dashboardChart = await chartBehavior(page, '월별 업무');
        } finally {
          await page.setViewportSize({ width: 1280, height: 820 });
        }
      }
    }
    await button(page, '다크').focus();
    await page.keyboard.press('Enter');
    check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'Showcase keyboard theme');
    await page.reload();
    check((await page.locator('html').getAttribute('data-theme')) === 'dark', 'Showcase cookie SSR theme');
    const behaviors = { catalog: await catalog(page, context) };
    behaviors.dashboardChart = dashboardChart;
    behaviors.portfolio = await portfolioSpa(page);
    await page.goto(`${showcaseOrigin}/sample/crud`);
    behaviors.crud = await crud(page);
    await page.goto(`${showcaseOrigin}/sample/form`);
    behaviors.form = await form(page);
    await page.goto(`${showcaseOrigin}/sample/admin`);
    behaviors.admin = await admin(page);
    await page.waitForLoadState('networkidle');
    const sidRequestCount = (
      await Promise.all(
        requests.map(async (request) => /(?:^|;\s*)__Host-sid=/.test((await request.headerValue('cookie')) ?? '')),
      )
    ).filter(Boolean).length;
    const sidResponseCount = (
      await Promise.all(
        responses.map(async (response) =>
          (
            await response.headersArray()
          ).some(({ name, value }) => name === 'set-cookie' && /^__Host-sid=/.test(value)),
        ),
      )
    ).filter(Boolean).length;
    const external = requests.filter((request) => new URL(request.url()).origin !== showcaseOrigin);
    check(!external.length, 'Showcase all browser requests same origin');
    check(!sidRequestCount && !sidResponseCount, 'Showcase all observer requests and responses carry zero SID');
    check(!diagnostics.length, `Showcase console: ${diagnostics.join(', ')}`);
    check(
      workers.length && workers.every((origin) => origin === showcaseOrigin),
      'PDF uses only a real same-origin worker',
    );
    if (account) {
      active = false;
      await page.getByRole('link', { name: 'Core로 돌아가기', exact: true }).click();
      await page.waitForURL(`${webOrigin}/`);
      check((await page.locator('html').getAttribute('data-theme')) === 'light', 'Core theme unchanged');
      coreAfter = await positiveCore(page);
      await page.goto(webOrigin);
      await button(page, '로그아웃').click();
      await page.getByText('게스트', { exact: true }).waitFor();
      coreSignedOut = (await page.request.get(`${webOrigin}/api/bff/api/v1/profile/me`)).status();
      check(coreSignedOut === 401, 'Core protected API blocked after logout');
    }
    const csp = cspStats(journal, showcaseOrigin);
    check(
      csp.paths.length === showcaseRoutes.length && csp.violations === 0,
      `Showcase CSP journal ${JSON.stringify(csp)}`,
    );
    return {
      routes: showcaseRoutes.length,
      directAndReload: showcaseRoutes.length * 2,
      uniqueNonces: nonces.size,
      requests: requests.length,
      responses: responses.length,
      sameOriginWorkers: workers.length,
      browserEgress: external.length,
      sidRequestCount,
      sidResponseCount,
      consoleWarningsErrors: diagnostics.length,
      csp,
      coreBefore,
      coreAfter,
      coreSignedOut,
      behaviors,
    };
  } finally {
    await context.close();
  }
}

/** @description 보호 문서에 실제 host-only 인증 쿠키가 전달됐는지 값 없이 판정 */
async function positiveCore(page) {
  const response = await page.goto(`${webOrigin}/dashboard`);
  check(
    response?.status() === 200 && new URL(page.url()).pathname === '/dashboard',
    'Core browser protected document 200',
  );
  check(
    /(?:^|;\s*)__Host-sid=/.test((await response.request().headerValue('cookie')) ?? ''),
    'Core positive control sends SID',
  );
  return response.status();
}

/** @description SSR 문서의 요청별 nonce, 동적 inline style 부재 및 첫 렌더 */
async function inspectDocument(page, response, title, nonces) {
  check(response?.status() === 200, `Showcase document HTTP 200: ${title}`);
  const markup = await response.text();
  const policy = await response.headerValue('content-security-policy');
  const nonce = /script-src 'self' 'nonce-([^']+)'/.exec(policy ?? '')?.[1];
  check(nonce && !nonces.has(nonce), 'distinct nonce per Showcase request');
  nonces.add(nonce);
  check(
    policy.includes("style-src 'self'; style-src-attr 'none'; worker-src 'self'") &&
      policy.includes("frame-ancestors 'none'") &&
      !/unsafe-inline|blob:/.test(policy),
    'strict Showcase CSP',
  );
  check((await response.headerValue('cache-control')) === 'private, no-store', 'Showcase cache policy');
  const scripts = [...markup.matchAll(/<script\b([^>]*)>/g)];
  check(
    scripts.length && scripts.every((match) => match[1].includes(`nonce="${nonce}"`)),
    `SSR HTML CSP script nonce match: ${title}`,
  );
  check(markup.includes(title) && !/\sstyle="/.test(markup), `SSR title and no inline styles: ${title}`);
  await page.getByRole('heading', { name: title, level: 1, exact: true }).waitFor();
}

/** @description 본문에서 접근 가능한 이름이 정확히 일치하는 버튼 */
function button(page, name) {
  return page.getByRole('button', { name, exact: true });
}

/** @description 소비자 동작의 실측 값을 그대로 증거에 반환 */
function observed(value, label) {
  check(value, label);
  return value;
}

/** @description 해당 페이지에서 현재 로딩한 전용 PDF worker 확인 */
function pdfWorker(page) {
  const candidates = page.workers().filter((worker) => /\/assets\/pdf\.worker[^/]+\.js$/.test(worker.url()));
  check(candidates.length === 1, 'exactly one active PDF worker');
  return candidates[0];
}

/** @description 같은 문서에서 Link로 포트폴리오 사이 이동 및 PDF worker 회수 */
async function portfolioSpa(page) {
  const documentStart = await page.evaluate(() => performance.timeOrigin);
  const menu = page.getByRole('navigation', { name: '주 메뉴', exact: true });
  await menu.getByRole('link', { name: '포트폴리오', exact: true }).click();
  await page.getByRole('heading', { name: 'Showcase 포트폴리오', exact: true }).waitFor();
  await page.getByRole('link', { name: '제안서 미리보기', exact: true }).click();
  await page.getByText('1 / 2 페이지 · 100%', { exact: true }).waitFor();
  const worker = pdfWorker(page);
  const closed = once(worker, 'close', { signal: AbortSignal.timeout(5000) });
  await Promise.all([closed, menu.getByRole('link', { name: '샘플', exact: true }).click()]);
  await page.waitForURL(`${showcaseOrigin}/sample`);
  return {
    sameDocument: observed(
      documentStart === (await page.evaluate(() => performance.timeOrigin)),
      'Link navigation stayed in the same document',
    ),
    workerClosed: observed(!page.workers().includes(worker), 'portfolio PDF worker closed on SPA navigation'),
  };
}

/** @description 생성·검색·편집·삭제·필터·페이지 이동과 reload 초기화 */
async function crud(page) {
  await button(page, '다음').click();
  const secondPage = page.getByText('2 / 2 페이지', { exact: true });
  await secondPage.waitFor();
  const pageAfterNext = await secondPage.textContent();
  await page.getByLabel('업무 제목').fill('브라우저 메모리 업무');
  await button(page, '업무 추가').click();
  await button(page, '브라우저 메모리 업무 수정').click();
  await page.getByLabel('업무 제목').fill('편집된 데모 업무');
  await page.getByLabel('업무 상태').selectOption('완료');
  await button(page, '업무 저장').click();
  await button(page, '업무 추가').waitFor();
  const keyword = page.getByLabel('업무 검색');
  const status = page.getByLabel('상태 필터');
  await keyword.fill('편집된');
  await status.selectOption('완료');
  await button(page, '검색').click();
  await page.waitForURL(
    (url) =>
      url.pathname === '/sample/crud' &&
      url.searchParams.get('keyword') === '편집된' &&
      url.searchParams.get('status') === '완료',
  );
  const edited = button(page, '편집된 데모 업무 삭제');
  await edited.waitFor();
  const rows = page.getByRole('table', { name: '데모 업무' }).locator('tbody tr');
  await rows.nth(1).waitFor({ state: 'detached' });
  check(
    (await rows.count()) === 1 && (await rows.first().getByRole('cell', { name: '완료', exact: true }).isVisible()),
    'one matching completed row',
  );
  const matchedEditedRow = await edited.isVisible();
  await edited.click();
  await button(page, '삭제 확인').click();
  const empty = page.getByText('표시할 항목이 없습니다.');
  await empty.waitFor();
  const emptyAfterDelete = await empty.isVisible();
  check(
    (await keyword.inputValue()) === '편집된' && (await status.inputValue()) === '완료',
    'delete keeps the applied filters',
  );
  await page.getByLabel('업무 제목').fill('다시 로드하면 제거');
  await button(page, '업무 추가').click();
  await button(page, '다시 로드하면 제거 수정').waitFor();
  await page.waitForURL((url) => url.pathname === '/sample/crud' && url.search === '');
  check((await keyword.inputValue()) === '' && (await status.inputValue()) === '', 'add resets both filter drafts');
  await page.reload();
  await button(page, '프로젝트 브리프 정리 수정').waitFor();
  return {
    pageAfterNext,
    matchedEditedRow,
    emptyAfterDelete,
    reloadRestored: observed(
      (await button(page, '다시 로드하면 제거 수정').count()) === 0,
      'CRUD reload restores fixture',
    ),
  };
}

/** @description Zod 검증과 로컬 폼 상태 제출 및 reload 초기화 */
async function form(page) {
  await button(page, '데모 제출').click();
  const errorSummary = page.getByRole('alertdialog').filter({ hasText: '목록에서 팀을 선택해 주세요.' });
  await errorSummary.waitFor();
  const rejectedIncomplete = await errorSummary.isVisible();
  await errorSummary.getByRole('button', { name: '확인' }).click();
  const team = page.getByRole('combobox', { name: '담당 팀' });
  await page.waitForFunction(() => document.activeElement?.id === 'request-team');
  await team.fill('개');
  await team.press('ArrowDown');
  await team.press('Enter');
  check((await team.inputValue()) === '개발', 'form confirms the selected team');
  await page.getByLabel('희망 날짜').fill('2026-12-09');
  await page.getByLabel('희망 시간').fill('13:30');
  await page.getByRole('radio', { name: '일반' }).press('ArrowRight');
  check(await page.getByRole('radio', { name: '긴급' }).isChecked(), 'form keyboard selection');
  await button(page, '리마인더 설정').press('Space');
  const note = page.getByRole('textbox', { name: '신청 메모' });
  await note.fill('');
  await button(page, '데모 제출').click();
  const noteError = page.getByRole('alertdialog').filter({ hasText: '신청 메모를 입력해 주세요.' });
  await noteError.waitFor();
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement?.id === 'request-note');
  const noteInvalid = await note.evaluate((field) => {
    const description = field.getAttribute('aria-describedby');
    return {
      name: field.getAttribute('name'),
      invalid: field.getAttribute('aria-invalid') === 'true',
      focused: field === document.activeElement,
      describedError: description ? document.getElementById(description)?.textContent?.trim() : null,
    };
  });
  check(
    noteInvalid.name === 'note' &&
      noteInvalid.invalid &&
      noteInvalid.focused &&
      noteInvalid.describedError === '신청 메모를 입력해 주세요.',
    'invalid note exposes a connected error and receives focus',
  );
  await note.fill('유효한 신청 메모');
  await button(page, '데모 제출').click();
  const result = page.getByText('데모 접수: 개발 · 2026-12-09 13:30 · 긴급 · 리마인더', {
    exact: true,
  });
  await result.waitFor();
  const acceptedValid = await result.isVisible();
  const noteErrorCleared = observed((await noteError.count()) === 0, 'valid submission clears note error');
  await note.fill('');
  await button(page, '데모 제출').click();
  await noteError.waitFor();
  const invalidResubmitClearedSuccess = observed(
    (await result.count()) === 0,
    'invalid form resubmission clears the previous success summary',
  );
  await page.reload();
  return {
    rejectedIncomplete,
    noteInvalid,
    noteErrorCleared,
    acceptedValid,
    invalidResubmitClearedSuccess,
    reloadRestored: observed(
      (await team.inputValue()) === '' && (await page.getByText('데모 접수: ', { exact: false }).count()) === 0,
      'Form reload restores fixture',
    ),
  };
}

/** @description 가상 권한 변경과 상세 드로어의 키보드 복귀 */
async function admin(page) {
  const role = button(page, '정한울 관리자');
  await role.press('Enter');
  const toggled = observed((await role.getAttribute('aria-pressed')) === 'true', 'admin toggle');
  const drawer = await escapeOverlay(page, '정한울 상세', 'dialog', '구성원 상세');
  await page.reload();
  return {
    toggled,
    drawer,
    reloadRestored: observed((await role.getAttribute('aria-pressed')) === 'false', 'admin reload restores fixture'),
  };
}

/** @description 예제 오버레이의 Escape 닫기 및 호출 버튼 포커스 */
async function escapeOverlay(page, name, role, label) {
  const trigger = button(page, name);
  await trigger.focus();
  await page.keyboard.press('Enter');
  const overlay = page.getByRole(role, label ? { name: label } : {});
  await overlay.waitFor();
  const opened = await overlay.isVisible();
  await page.keyboard.press('Escape');
  await overlay.waitFor({ state: 'hidden' });
  return {
    opened,
    closed: !(await overlay.isVisible()),
    focusRestored: observed(
      await trigger.evaluate((element) => element === document.activeElement),
      `Escape focus restored: ${name}`,
    ),
  };
}

/** @description 상호작용 위젯과 카탈로그 오버레이의 사용 경로 검증 */
async function catalog(page, context) {
  await button(page, '관심 등록').press('Space');
  const checkButton = observed(
    (await button(page, '관심 등록').getAttribute('aria-pressed')) === 'true',
    'CheckButton keyboard state',
  );
  await page.getByRole('radio', { name: '일반' }).press('ArrowRight');
  const radiobox = observed(await page.getByRole('radio', { name: '긴급' }).isChecked(), 'Radiobox arrow key');
  await page.getByRole('radio', { name: '이메일 알림' }).press('ArrowRight');
  const radioButton = observed(
    await page.getByRole('radio', { name: '화면 알림' }).isChecked(),
    'RadioButton arrow key',
  );
  const date = page.getByLabel('예제 날짜');
  const time = page.getByLabel('예제 시간');
  await date.fill('2026-12-09');
  await time.fill('11:10');
  const dateInput = await date.inputValue();
  const timeInput = await time.inputValue();
  check(dateInput === '2026-12-09' && timeInput === '11:10', 'DateInput and TimeInput retain the entered values');
  const combo = page.getByRole('combobox', { name: '예제 팀 검색' });
  await verifyComposition(context, page, combo, '디자');
  await combo.press('ArrowDown');
  await combo.press('Enter');
  const combobox = await combo.inputValue();
  check(combobox === '디자인', 'Combobox Korean search');
  await button(page, '빈 표 보기').click();
  const empty = page.getByText('표시할 항목이 없습니다.');
  await empty.waitFor();
  const overlays = {
    modal: await escapeOverlay(page, '모달 열기', 'dialog', '예제 모달'),
    confirm: await escapeOverlay(page, '확인창 열기', 'alertdialog', '예제 확인창'),
    drawer: await escapeOverlay(page, '드로어 열기', 'dialog', '예제 드로어'),
    dropdown: await escapeOverlay(page, '메뉴 열기', 'menu', '메뉴 열기'),
    tooltip: await escapeOverlay(page, '툴팁 도움말', 'tooltip'),
  };
  const toast = button(page, '토스트 열기');
  const toastMessage = page.getByRole('status').filter({ hasText: '데모 알림을 표시했습니다.' });
  await toast.focus();
  await page.keyboard.press('Enter');
  await toastMessage.waitFor();
  const toastOpened = await toastMessage.isVisible();
  await button(page, '닫기').focus();
  await page.keyboard.press('Escape');
  await toastMessage.waitFor({ state: 'hidden' });
  overlays.toast = {
    opened: toastOpened,
    closed: !(await toastMessage.isVisible()),
    focusRestored: observed(
      await toast.evaluate((element) => element === document.activeElement),
      'Toast Escape focus restored',
    ),
  };
  return {
    controls: {
      checkButton,
      radiobox,
      radioButton,
      dateInput,
      timeInput,
      combobox,
      emptyTable: await empty.isVisible(),
    },
    overlays,
    chart: await chartBehavior(page, '카탈로그 차트'),
    editor: await editorBehavior(page),
    pdf: await pdfBehavior(page),
  };
}

/** @description 테마 막대색으로 여러 연속 행이 채워진 구간을 찾아 CSS 좌표로 변환 */
function findChartBars(chart) {
  return chart.evaluate(async (canvas) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { width, height } = canvas;
    const bounds = canvas.getBoundingClientRect();
    const pixels = new Uint32Array(canvas.getContext('2d').getImageData(0, 0, width, height).data.buffer);
    const palette = getComputedStyle(document.documentElement);
    const swatch = document.createElement('canvas');
    swatch.width = 2;
    swatch.height = 1;
    const pen = swatch.getContext('2d');
    pen.fillStyle = palette.getPropertyValue('--accent').trim();
    pen.fillRect(0, 0, 1, 1);
    pen.fillStyle = palette.getPropertyValue('--accent-hover').trim();
    pen.fillRect(1, 0, 1, 1);
    const swatchPixels = pen.getImageData(0, 0, 2, 1).data;
    if (swatchPixels[3] !== 255 || swatchPixels[7] !== 255) {
      throw new Error('Chart accents must both be opaque');
    }
    const [accent, highlight] = new Uint32Array(swatchPixels.buffer);
    const minRows = Math.max(4, Math.ceil(height / 30));
    const minColumns = Math.max(4, Math.ceil(width / 40));
    const run = new Uint32Array(width);
    const best = new Uint32Array(width);
    const bottom = new Uint32Array(width);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const pixel = pixels[y * width + x];
        const matches = pixel === accent || pixel === highlight;
        run[x] = matches ? run[x] + 1 : 0;
        if (run[x] > best[x]) {
          best[x] = run[x];
          bottom[x] = y;
        }
      }
    }
    const bars = [];
    for (let x = 0; x < width; ) {
      if (best[x] < minRows) {
        x += 1;
        continue;
      }
      const start = x;
      while (x < width && best[x] >= minRows) x += 1;
      if (x - start < minColumns) continue;
      const center = Math.floor((start + x) / 2);
      const middle = bottom[center] - (best[center] - 1) / 2;
      bars.push({
        x: bounds.left + ((center + 0.5) * bounds.width) / width,
        y: bounds.top + ((middle + 0.5) * bounds.height) / height,
      });
    }
    return {
      bars,
      backingMatchesDpr:
        Math.abs(width - bounds.width * devicePixelRatio) <= devicePixelRatio &&
        Math.abs(height - bounds.height * devicePixelRatio) <= devicePixelRatio,
    };
  });
}

/** @description 차트 계열·키보드 데이터·별도 호버 지점·Canvas 픽셀 증거 */
async function chartBehavior(page, title) {
  const figure = page.getByRole('figure', { name: title, exact: true });
  const series = button(figure, '진행 업무');
  await series.click();
  const seriesSelected = observed((await series.getAttribute('aria-pressed')) === 'true', 'chart series selected');
  const september = button(figure, '9월: 18');
  const october = button(figure, '10월: 22');
  await september.focus();
  const keyboardValue = figure.getByText('9월 · 진행 업무 18', { exact: true });
  await keyboardValue.waitFor();
  const keyboardTip = await keyboardValue.textContent();
  check((await september.getAttribute('aria-pressed')) === 'true', 'chart keyboard point pressed');

  const chart = figure.getByRole('img', { name: title, exact: true });
  await chart.scrollIntoViewIfNeeded();
  const { bars, backingMatchesDpr } = await findChartBars(chart);
  const pixelsPainted = observed(bars.length === 4, 'chart Canvas has four filled bars');
  check(backingMatchesDpr, 'chart backing pixels follow CSS bounds and device pixel ratio');
  check((await figure.locator('[style]').count()) === 0, 'chart renders without inline styles');
  await page.mouse.move(bars[1].x, bars[1].y);
  const hoverValue = figure.getByText('10월 · 진행 업무 22', { exact: true });
  await hoverValue.waitFor();
  const hoverTip = await hoverValue.textContent();
  check((await october.getAttribute('aria-pressed')) === 'true', 'chart hovered point pressed');

  const idle = figure.getByText('막대 위에 마우스를 올리거나 기간 버튼을 선택해 주세요.', {
    exact: true,
  });
  await series.hover();
  await idle.waitFor();
  check((await october.getAttribute('aria-pressed')) === 'false', 'chart pointer leave cleared');
  await october.focus();
  await hoverValue.waitFor();
  await page.keyboard.press('Escape');
  await idle.waitFor();
  check((await october.getAttribute('aria-pressed')) === 'false', 'chart Escape cleared');
  return {
    seriesSelected,
    keyboardTip,
    hoverTip,
    pixelsPainted,
    backingMatchesDpr,
    clearedOnLeaveAndEscape: true,
  };
}

/** @description 편집기 서식 마크업·실행취소·미완성 원문·초기화 실측 */
async function editorBehavior(page) {
  const editor = page.getByRole('textbox', { name: '카탈로그 편집기' });
  const preview = page.getByRole('region', { name: '편집 미리보기' });
  const initial = await editor.inputValue();
  const formatting = [];
  for (const [label, tag] of [
    ['굵게', 'strong'],
    ['기울임', 'em'],
    ['제목', 'h3'],
    ['목록', 'li'],
    ['코드', 'code'],
  ]) {
    await editor.fill('실제 미리보기');
    await editor.press('Control+a');
    await button(page, label).click();
    const formatted = preview.locator(tag).filter({ hasText: '실제 미리보기' });
    await formatted.waitFor();
    const rendered = await formatted.isVisible();
    await button(page, '실행취소').click();
    const undone = observed((await editor.inputValue()) === '실제 미리보기', `editor Undo: ${label}`);
    formatting.push({ label, tag, rendered, undone });
  }
  await editor.fill('**굵게 시작');
  const unclosed = preview.getByText('**굵게 시작', { exact: true });
  await unclosed.waitFor();
  const unclosedPreserved = await unclosed.isVisible();
  await button(page, '초기화').click();
  return {
    formatting,
    unclosedPreserved,
    reset: observed((await editor.inputValue()) === initial, 'editor reset'),
  };
}

/** @description 로컬 worker Canvas·페이지 확대와 샘플 누락 토글 시 종료 이벤트 실측 */
async function pdfBehavior(page) {
  await page.getByText('1 / 2 페이지 · 100%', { exact: true }).waitFor();
  const worker = pdfWorker(page);
  const canvas = page.getByRole('img', { name: '카탈로그 PDF 1 페이지' });
  const pixelsPainted = observed(
    await canvas.evaluate((element) => element.getContext('2d').getImageData(40, 50, 1, 1).data[1] < 200),
    'PDF Canvas page drawn',
  );
  await button(page, '다음 페이지').click();
  await button(page, '확대').click();
  const zoomed = page.getByText('2 / 2 페이지 · 125%', { exact: true });
  await zoomed.waitFor();
  const zoomedPage = await zoomed.textContent();
  const closed = once(worker, 'close', { signal: AbortSignal.timeout(5000) });
  await Promise.all([closed, button(page, '누락된 PDF 보기').click()]);
  const missing = page.getByText('PDF 샘플이 없습니다.');
  await missing.waitFor();
  return {
    pixelsPainted,
    zoomedPage,
    missingVisible: await missing.isVisible(),
    workerClosedOnMissing: observed(
      !page.workers().includes(worker),
      'catalogue PDF worker closed on missing fixture toggle',
    ),
  };
}

/** @description Core가 기동된 artifact 스모크에 동시 Showcase 양성 대조 추가 */
function verifyShowcasePair(browser, account) {
  return withShowcase('prod', () => browserJourney(browser, account));
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const startedAt = new Date().toISOString();
  let outcome;
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  try {
    const listeners = execFileSync('ss', ['-H', '-ltn', '( sport = :4101 or sport = :4102 or sport = :4110 )'], {
      encoding: 'utf8',
    });
    check(!listeners.trim(), 'backend and Showcase listeners initially off');
    const results = [];
    for (const env of ['dev', 'test', 'prod']) {
      results.push(
        await withShowcase(env, async () => {
          const journey = await browserJourney(browser);
          const response = await fetch(`${showcaseOrigin}/_serverFn`, {
            method: 'POST',
            headers: { origin: showcaseOrigin },
          });
          await response.body?.cancel();
          check(response.status === 404, 'Showcase same-origin server functions denied before route');
          const themeBrowser = observeBrowserCsp(browser);
          const theme = await verifyTheme(themeBrowser, showcaseOrigin);
          check(theme.invalidCookieClearedInAuto, 'Showcase reselecting auto clears invalid cookie');
          const themeCsp = themeBrowser.summary(showcaseOrigin);
          check(
            themeCsp.documents > 0 && themeCsp.violations === 0,
            `Showcase theme CSP journal ${JSON.stringify(themeCsp)}`,
          );
          return {
            ...journey,
            serverFunctionStatus: response.status,
            theme: { ...theme, csp: themeCsp },
          };
        }),
      );
    }
    outcome = { status: 'PASS', backendListeners: 0, results };
  } catch (error) {
    outcome = {
      status: 'FAIL',
      reason: error instanceof ArtifactFailure ? error.message : String(error.message).split('\n')[0],
    };
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  console.log(JSON.stringify({ startedAt, ...outcome, finishedAt: new Date().toISOString() }, null, 2));
}

export { showcaseRoutes, verifyShowcasePair, withShowcase };
