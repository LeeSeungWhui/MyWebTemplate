/**
 * 파일명: tools/artifact-test.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 실제 Nitro·TLS·4101/4102·PostgreSQL 격리 Go 스모크
 */

import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtempDisposable, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { verifyAccessibility } from '../tests/artifact/a11y.mjs';
import { verifyAssets, verifyDrain, webListeners } from '../tests/artifact/adapters.mjs';
import { observeBrowserCsp } from '../tests/artifact/csp.mjs';
import { verifyDashboard } from '../tests/artifact/dashboard.mjs';
import {
  ArtifactFailure,
  apiOrigin,
  check,
  createFixtures,
  provisionFixtures,
  sessionOrigin,
} from '../tests/artifact/fixtures.mjs';
import { verifyAccountRoutes, verifyHeaders, verifyIsolation, verifyLoginFlow } from '../tests/artifact/flows.mjs';
import { verifyShowcasePair } from '../tests/artifact/showcase.mjs';
import { startTls, webListener, webOrigin } from '../tests/artifact/tls.mjs';
import { verifyTrust } from '../tests/artifact/trust.mjs';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const app = fileURLToPath(new URL('../', import.meta.url));
const observer = fileURLToPath(new URL('../tests/artifact/upstream-observer.mjs', import.meta.url));
const startedAt = new Date().toISOString();
const backendDir = join(repo, 'backend');
const python = join(backendDir, '.venv/bin/python');
const productionEntry = 'dist/prod/nitro/server/index.mjs';
const testPorts = [4100, 4101, 4102, 4110, 4443];
const livePorts = [4000, 4001, 4002, 4010];
const knownModes = [
  'headers',
  'isolation',
  'trust',
  'ime',
  'adapters',
  'login-list-filter-logout',
  'dashboard',
  'a11y',
  'showcase',
];
// pnpm forwards its own `--` separator as an argument.
const requested = process.argv.slice(2).filter((argument) => argument !== '--');
const selected = requested.length > 0 ? requested : ['headers', 'isolation', 'trust'];
const evidenceUnit = selected.includes('dashboard') ? 'fe-web-dashboard-002' : 'fe-web-auth-004';
const evidence = process.env.MYWEB_ARTIFACT_EVIDENCE_DIR ?? join(repo, 'output/go-check', evidenceUnit);
const needsBackend = selected.some((mode) => mode !== 'headers');
const needsBrowser = selected.some((mode) => mode !== 'trust' && mode !== 'adapters');
const observesCsp = selected.some((mode) => !['trust', 'adapters', 'a11y'].includes(mode));
const ownedChildren = new Set();
const fixtureAccounts = [];

/** @description 접속하지 않고 지정한 포트의 수신 주소와 소켓 inode만 조회 */
function listeners(ports) {
  const filter = `( ${ports.map((port) => `sport = :${port}`).join(' or ')} )`;
  return execFileSync('ss', ['-ltnHe', filter], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
    .map((line) => `${line.trim().split(/\s+/)[3]} ${/\bino:\d+/.exec(line)?.[0]}`)
    .sort();
}

/** @description 이 실행만 쓰는 포트의 다른 리스너 감지. 운영 포트는 사용 중이어도 됨 */
function assertPortsFree() {
  const occupied = listeners(testPorts).map((entry) => entry.split(' ', 1)[0]);
  check(occupied.length === 0, `test port already in use: ${occupied.join(', ')}`);
}

/** @description secret·요청 원문이 섞일 수 있는 자식 stderr를 보존하지 않음 */
function start(command, args, cwd, env) {
  const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, stdio: 'ignore' });
  ownedChildren.add(child);
  child.once('exit', () => ownedChildren.delete(child));
  child.once('error', () => ownedChildren.delete(child));
  return child;
}

/** @description 지정한 실제 준비 상태가 돌아올 때까지 실행 소유 프로세스 확인 */
async function awaitHttp(child, url, label, status = 200) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    check(child.pid && child.exitCode === null && child.signalCode === null, `${label} did not start`);
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(750) });
      await response.body?.cancel();
      if (response.status === status) return;
    } catch {
      // Listeners are still starting; the product transport has no retry.
    }
    await pause(100);
  }
  check(false, `${label} readiness failed`);
}

/** @description 본 실행이 만든 프로세스만 종료하고 exit을 관찰 */
async function stop(child) {
  if (!child?.pid || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill('SIGTERM');
  const force = setTimeout(() => child.kill('SIGKILL'), 5_000);
  try {
    await exited;
  } finally {
    clearTimeout(force);
  }
}

/** @description 잠재적 자격을 출력하지 않는 DB fixture 조작 */
function dbOperation(operation, input) {
  const run = spawnSync(python, [join(app, 'tests/artifact/db-cleanup.py'), operation], {
    cwd: backendDir,
    env: {
      ...process.env,
      APP_ENV: 'test',
      BACKEND_CONFIG: 'config.test.ini',
      PYTHONDONTWRITEBYTECODE: '1',
    },
    input: input ? JSON.stringify(input) : undefined,
    encoding: 'utf8',
    timeout: 10_000,
  });
  const failure = run.stderr?.trim();
  check(
    run.status === 0,
    /^Test DB fixture [\w-]+: \w+$/.test(failure ?? '')
      ? failure
      : `isolated DB fixture operation failed: ${operation}`,
  );
  return JSON.parse(run.stdout);
}

/** @description 기존 기본 로그 및 pytest cache는 출력 없이 해시로 비교 */
async function hygieneManifest() {
  return Promise.all(
    ['logs', '.pytest_cache'].map(async (directory) => {
      const root = join(backendDir, directory);
      try {
        const entries = await readdir(root, { recursive: true, withFileTypes: true });
        const paths = entries.map((entry) => join(entry.parentPath, entry.name)).sort();
        const files = entries
          .filter((entry) => entry.isFile())
          .map((entry) => join(entry.parentPath, entry.name))
          .sort();
        const hashes = await Promise.all(
          files.map(async (file) =>
            createHash('sha256')
              .update(await readFile(file))
              .digest('hex'),
          ),
        );
        return { paths, hashes };
      } catch (error) {
        if (error?.code === 'ENOENT') return null;
        throw error;
      }
    }),
  );
}

/** @description QA 고정값 또는 예외 타입만 evidence에 기록 */
function describe(error) {
  if (error instanceof ArtifactFailure) return error.message;
  return error instanceof Error ? error.name : 'UnknownError';
}

/** @description 독립 스모크 판정이 하나 실패해도 나머지 결과 유지 */
async function measure(checkFn) {
  try {
    return { status: 'PASS', ...(await checkFn()) };
  } catch (error) {
    return { status: 'FAIL', reason: describe(error) };
  }
}

/** @description 저장소 복구 시 기존 키셋으로 같은 SID를 재검증 */
async function setSessionMode(mode) {
  await stop(session);
  sessionMode = mode;
  if (mode === 'stopped') {
    session = undefined;
    return;
  }
  const fault = mode === 'db-fault';
  const args = fault ? [join(app, 'tests/artifact/session-db-fault.py')] : ['-m', 'internal.BffSessionServer'];
  session = start(python, args, backendDir, { ...backendEnv, PYTHONPATH: backendDir });
  await awaitHttp(session, sessionOrigin + (fault ? '/healthz' : '/readyz'), `session listener (${mode})`);
  if (fault) await awaitHttp(session, `${sessionOrigin}/readyz`, 'exhausted PostgreSQL pool', 503);
}

/** @description 모드마다 세션 저장소·요청 한도·계정을 새로 시작해 앞선 모드의 영향을 없앰 */
async function prepareAccounts() {
  if (sessionMode !== 'healthy') await setSessionMode('healthy');
  dbOperation('reset-limits');
  const accounts = createFixtures();
  fixtureAccounts.push(...accounts);
  await provisionFixtures(accounts.slice(0, 2));
  return accounts;
}

/** @description 운영 필수 설정이 없는 별도 artifact 프로세스의 기동 거부 확인 */
async function verifyProdStartup(executable, env) {
  const checks = [
    { name: 'missing public origin', overrides: { PUBLIC_ORIGIN: undefined } },
    { name: 'insecure public origin', overrides: { PUBLIC_ORIGIN: 'http://127.0.0.1:4100' } },
    { name: 'missing private origin', overrides: { BFF_SESSION_STORE_ORIGIN: undefined } },
    {
      name: 'non-loopback private origin',
      overrides: { BFF_SESSION_STORE_ORIGIN: 'http://example.invalid:4002' },
    },
    { name: 'missing Hop key', overrides: { MYWEB_INTERNAL_HOP_KEYS_JSON: undefined } },
  ];
  for (const { name, overrides } of checks) {
    const child = start(process.execPath, [executable], app, { ...env, ...overrides });
    try {
      const [code] = await once(child, 'exit', { signal: AbortSignal.timeout(4_000) });
      check(Number.isInteger(code) && code !== 0 && webListeners().length === 0, `prod startup rejects ${name}`);
    } finally {
      await stop(child);
    }
  }
  return { invalidConfigsRejected: checks.length };
}

/** @description Vite 없이 프로덕션 Nitro 산출물 하나를 기동 */
async function withArtifact(run) {
  const executable = join(app, productionEntry);
  await access(executable);
  const observations = join(sandbox.path, 'upstream.jsonl');
  const dashboardFault = join(sandbox.path, 'dashboard-fault');
  await writeFile(observations, '');
  const env = {
    ...hopEnv,
    NODE_ENV: 'production',
    APP_ENV: 'prod',
    PUBLIC_ORIGIN: webOrigin,
    BACKEND_ORIGIN: apiOrigin,
    BFF_SESSION_STORE_ORIGIN: sessionOrigin,
    NITRO_HOST: '127.0.0.1',
    NITRO_PORT: '4100',
    SERVER_SHUTDOWN_TIMEOUT: '5',
    NITRO_UNIX_SOCKET: undefined,
    NITRO_SSL_CERT: undefined,
    NITRO_SSL_KEY: undefined,
    CI: undefined,
    TEST: undefined,
    MYWEB_QA_UPSTREAM_OBSERVATIONS: observations,
    MYWEB_QA_DASHBOARD_FAULT: selected.includes('dashboard') ? dashboardFault : undefined,
  };
  report.productionStartup ??= await verifyProdStartup(executable, env);
  const web = start(process.execPath, ['--import', observer, executable], app, env);
  try {
    await awaitHttp(web, `${webListener}/login`, 'production artifact');
    check(webListeners().join() === '127.0.0.1:4100', 'Web listener is not loopback-only');
    return await run({
      observations,
      publicDir: join(app, 'dist/prod/nitro/public'),
      web,
      /** @description 스모크에서만 통계를 실패 상태로 바꾸는 격리 제어 */
      setDashboardFault: (enabled) => writeFile(dashboardFault, enabled ? '1' : ''),
    });
  } finally {
    await stop(web);
  }
}

await mkdir(evidence, { recursive: true });
const sandbox = await mkdtempDisposable(join(evidence, '.artifact-'));
const hopKid = 'go-smoke';
const hopEnv = {
  MYWEB_INTERNAL_HOP_KID: hopKid,
  MYWEB_INTERNAL_HOP_KEYS_JSON: JSON.stringify({ [hopKid]: randomBytes(32).toString('base64url') }),
  MYWEB_INTERNAL_HOP_SECRET: undefined,
  MYWEB_TRUST_LOOPBACK_PROXY: '0',
};
const logDir = join(sandbox.path, 'backend-logs');
const backendEnv = {
  ...hopEnv,
  APP_ENV: 'test',
  ENV: 'test',
  BACKEND_CONFIG: 'config.test.ini',
  MYWEB_ALLOW_NON_TEST_DB: undefined,
  PYTHONDONTWRITEBYTECODE: '1',
  LOG_LEVEL: 'CRITICAL',
  LOG_DIR: logDir,
  AUTH_RATE_LIMIT: '10',
  MYWEB_STATE_TAG_SECRET: randomBytes(32).toString('base64url'),
  MYWEB_SESSION_AEAD_KID: 'go-smoke',
  MYWEB_SESSION_AEAD_KEY: randomBytes(32).toString('base64url'),
};
const report = { webOrigin, backendOrigin: apiOrigin, sessionOrigin, productionEntry, modeResults: {} };
let baseline;
let originalHygiene;
let browser;
let tls;
let session;
let sessionMode;
let backend;
let liveListeners;
let preflightPassed = false;
let failed = false;

try {
  check(
    new Set(selected).size === selected.length && selected.every((mode) => knownModes.includes(mode)),
    'unknown or repeated artifact mode',
  );
  assertPortsFree();
  liveListeners = listeners(livePorts);
  preflightPassed = true;
  originalHygiene = await hygieneManifest();
  await mkdir(logDir);
  if (needsBackend) {
    baseline = dbOperation('snapshot');
    check(
      /^17\d{4}$/.test(baseline.postgresVersion) &&
        baseline.users === 1 &&
        baseline.argon2idDemo === 1 &&
        baseline.otherConnections === 0 &&
        Object.entries(baseline).every(([table, count]) => !table.startsWith('t_') || count === 0),
      'isolated PostgreSQL 17 baseline',
    );
    backend = start(
      python,
      ['-m', 'uvicorn', 'server:app', '--host', '127.0.0.1', '--port', '4101', '--no-access-log', '--no-proxy-headers'],
      backendDir,
      backendEnv,
    );
    await awaitHttp(backend, `${apiOrigin}/readyz`, 'public test backend');
    await setSessionMode('healthy');
    report.database = { name: 'mywebtemplate_test', preflight: baseline };
  }
  tls = await startTls(sandbox.path);
  if (needsBrowser) {
    browser = await chromium.launch({
      executablePath: process.env.MYWEB_TEST_CHROME ?? '/usr/bin/google-chrome',
    });
    report.browserVersion = browser.version();
  }
  const observedBrowser = observesCsp ? observeBrowserCsp(browser) : undefined;
  const smoke = {
    showcase: (_artifact, accounts) => verifyShowcasePair(observedBrowser, accounts[0]),
    headers: () => verifyHeaders(tls, observedBrowser),
    dashboard: (artifact, accounts) =>
      verifyDashboard(tls, observedBrowser, accounts, {
        setSessionMode,
        setDashboardFault: artifact.setDashboardFault,
        dbOperation,
      }),
    isolation: async (_artifact, accounts) => {
      const ssr = await measure(() => verifyIsolation(tls, accounts.slice(0, 2)));
      const browserFlow = await measure(() => verifyLoginFlow(observedBrowser, accounts[0], true));
      const accountRoutes = await measure(() =>
        verifyAccountRoutes(tls, observedBrowser, accounts[2], (...values) => dbOperation('reset-token', values)),
      );
      const passed = [ssr, browserFlow, accountRoutes].every((result) => result.status === 'PASS');
      return {
        status: passed ? 'PASS' : 'FAIL',
        ssr,
        browser: browserFlow,
        accounts: accountRoutes,
      };
    },
    trust: (artifact, accounts) =>
      verifyTrust(tls, {
        observations: artifact.observations,
        account: accounts[1],
        setSessionMode,
      }),
    // axe runs outside the CSP journal: its injected script is not part of the product.
    a11y: (_artifact, accounts) => verifyAccessibility(tls, browser, accounts[0]),
    ime: (_artifact, accounts) => verifyLoginFlow(observedBrowser, accounts[0], true),
    'login-list-filter-logout': (_artifact, accounts) => verifyLoginFlow(observedBrowser, accounts[0]),
    adapters: async (artifact, accounts) => ({
      assets: await verifyAssets(artifact.publicDir),
      drain: await verifyDrain(artifact.web, artifact.observations, accounts[0]),
    }),
  };
  // Each mode owns one server process: the drain check ends its server without affecting the others.
  for (const mode of selected)
    report.modeResults[mode] = await measure(async () => {
      const accounts = mode === 'headers' ? [] : await prepareAccounts();
      return withArtifact((artifact) => smoke[mode](artifact, accounts));
    });
  if (observedBrowser) {
    const details = observedBrowser.summary(webOrigin);
    const allRoutes = [
      '/',
      '/login',
      '/signup',
      '/forgot-password',
      '/reset-password',
      '/dashboard',
      '/dashboard/tasks',
      '/dashboard/settings',
    ];
    const fullRun = ['headers', 'isolation', 'dashboard'].every((mode) => selected.includes(mode));
    const missingRoutes = fullRun ? allRoutes.filter((path) => !details.paths.includes(path)) : [];
    const pass = details.documents > 0 && details.violations === 0 && missingRoutes.length === 0;
    report.coreCsp = { status: pass ? 'PASS' : 'FAIL', ...details, missingRoutes };
    failed ||= !pass;
  }
} catch (error) {
  failed = true;
  report.environment = { status: 'BLOCKED', reason: describe(error) };
} finally {
  const cleanupErrors = [];
  for (const action of [() => browser?.close(), () => tls?.close(), () => stop(session), () => stop(backend)]) {
    try {
      await action();
    } catch (error) {
      cleanupErrors.push(describe(error));
    }
  }
  try {
    if (fixtureAccounts.length > 0)
      report.fixtureCleanup = dbOperation('restore', [fixtureAccounts.map((account) => account.username), baseline]);
    if (preflightPassed) {
      assertPortsFree();
      check(listeners(livePorts).join() === liveListeners.join(), 'a live service listener changed during the run');
    }
    check(ownedChildren.size === 0, 'owned child process remains');
    if (originalHygiene)
      check(
        JSON.stringify(originalHygiene) === JSON.stringify(await hygieneManifest()),
        'default backend logs/cache changed',
      );
  } catch (error) {
    cleanupErrors.push(describe(error));
  }
  try {
    await sandbox.remove();
  } catch (error) {
    cleanupErrors.push(describe(error));
  }
  report.cleanup = cleanupErrors.length
    ? { status: 'FAIL', reasons: cleanupErrors }
    : {
        status: preflightPassed ? 'PASS' : 'NOT_RUN',
        temporaryLogsRemoved: true,
        testListeners: preflightPassed ? 0 : undefined,
        liveListenersUnchanged: liveListeners?.length,
        ownedChildren: ownedChildren.size,
        defaultBackendLogFiles: originalHygiene?.[0]?.hashes.length,
        pytestCacheAbsent: originalHygiene?.[1] === null,
        baselineLogsAndPytestCacheUnchanged: Boolean(originalHygiene),
        databaseRestored: Boolean(report.fixtureCleanup),
      };
  await writeFile(
    join(evidence, 'process-cleanup.log'),
    `${JSON.stringify({ ...report.cleanup, restoredRows: report.fixtureCleanup }, null, 2)}\n`,
  );
  failed ||= cleanupErrors.length > 0;
}
for (const mode of selected) report.modeResults[mode] ??= { status: 'BLOCKED' };
failed ||= selected.some((mode) => report.modeResults[mode].status !== 'PASS');
const output = `${JSON.stringify({ startedAt, ...report, finishedAt: new Date().toISOString() }, null, 2)}\n`;
await writeFile(join(evidence, 'artifact-results.json'), output);
console.log(output.trim());
if (failed) process.exitCode = 1;
