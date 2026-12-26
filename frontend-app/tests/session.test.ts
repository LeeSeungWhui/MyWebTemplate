/** @jest-environment node */
import { strict as assert } from 'node:assert';
import { Registration } from '../src/api/registration.ts';
import { Session, type Vault } from '../src/api/session.ts';
import { Transport } from '../src/api/transport.ts';
import { defaults, type Filters } from '../src/features/tasks/taskFilters.ts';
import { badResponse, Failure, interrupted } from '../src/lib/failure.ts';

const origin = 'https://api.example.invalid';
const success = (result: object, status = 200) =>
  Response.json({ status: true, result, message: 'ok' }, { status });
const tokenValues = (n = 1) => ({
  accessToken: `access-${n}`,
  refreshToken: `refresh-${n}`,
  tokenType: 'bearer',
  expiresIn: 300,
  refreshExpiresIn: 3600,
});
const tokens = (n = 1) => success(tokenValues(n));
const denied = () =>
  Response.json(
    { status: false, code: 'AUTH_401_INVALID', message: '로그인이 필요합니다.' },
    { status: 401 },
  );
const requestId = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const me = () => success({ username: 'test@example.invalid' });
const input = { username: 'test@example.invalid', password: 'test-only', rememberMe: true };
const signal = new AbortController().signal;
function setup(send: (path: string, init: RequestInit) => Response | Promise<Response>) {
  const http = new Transport(origin, async (url, init) => {
    const base = `${origin}/api/v1/`;
    assert.ok(String(url).startsWith(base));
    return send(String(url).slice(base.length), init ?? {});
  });
  let saved: string | null = null;
  let expired = 0;
  const vault: Vault = {
    read: async () => saved,
    write: async (value) => {
      saved = value;
    },
    clear: async () => {
      saved = null;
    },
  };
  const session = new Session(
    http,
    () => {
      expired++;
    },
    vault,
  );
  return { http, session, vault, saved: () => saved, expired: () => expired };
}

test.each(['default', 'injected'])(
  'browser %s fetch receives no Transport receiver; offline stays actionable',
  async (mode) => {
    const original = globalThis.fetch;
    const sent: string[] = [];
    const browserFetch: typeof fetch = async function (this: unknown, url, init) {
      if (this !== undefined && this !== globalThis) throw new TypeError('Illegal invocation');
      sent.push(`${init?.method} ${url}`);
      if (sent.length > 1) throw new TypeError('offline');
      return success({ userNm: '회원', userId: 'member' }, 201);
    };
    try {
      globalThis.fetch =
        mode === 'default'
          ? browserFetch
          : async () => {
              throw new Error('unexpected global request');
            };
      const http = mode === 'default' ? new Transport(origin) : new Transport(origin, browserFetch);
      const registration = new Registration(http);
      const body = { userNm: '회원', emailTxt: input.username, password: input.password };
      const result = await registration.signup(body, 'first');
      assert.equal(result.result.userId, 'member');
      assert.deepEqual(sent, [`POST ${origin}/api/v1/auth/signup`]);
      await assert.rejects(registration.signup(body, 'second'), { status: 0, message: /네트워크 연결/ });
    } finally {
      globalThis.fetch = original;
    }
  },
);

const limited = (retry = '30') => new Response(null, { status: 429, headers: { 'Retry-After': retry } });

test('guest waits follow normalized account and action; failed login cleanup keeps the wait, success ends it', async () => {
  let attempts = 0;
  const t = setup((path) => {
    if (path === 'auth/app/login') return ++attempts === 1 ? limited() : tokens();
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    if (path === 'auth/signup') return success({ userNm: '회원', userId: 'member' }, 201);
    return me();
  });
  await assert.rejects(t.session.login(input), { status: 429 });
  await t.session.close();
  const next = new Session(t.http, () => {});
  await assert.rejects(next.login({ ...input, username: ` ${input.username.toUpperCase()} ` }), {
    status: 429,
  });
  assert.equal(attempts, 1);
  await new Registration(t.http).signup(
    { userNm: '회원', emailTxt: input.username, password: input.password },
    'new',
  );
  await next.login({ ...input, username: 'another@example.invalid' });
  await next.close();
  await new Session(t.http, () => {}).login(input);
  assert.equal(attempts, 3);
});

test('logout releases protected waits before the next account validates', async () => {
  let validations = 0;
  const t = setup((path) => {
    if (path === 'auth/app/login' || path === 'auth/app/refresh') return tokens();
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    return ++validations === 2 ? limited() : me();
  });
  await t.session.login(input);
  await assert.rejects(t.session.validate(), { status: 429 });
  await assert.rejects(t.session.validate(), { status: 429 });
  assert.equal(validations, 2);
  await t.session.close();
  await t.vault.write('next-account');
  await new Session(t.http, () => {}, t.vault).restore();
  assert.equal(validations, 3);
});

test('Retry-After controls the exact retry boundary, including immediate retries and unreadable headers', async () => {
  const start = Date.UTC(2026, 11, 13);
  jest.useFakeTimers({ now: start });
  try {
    let calls = 0;
    const t = setup(() => {
      calls++;
      if (calls === 1) return limited(new Date(start + 30000).toUTCString());
      if (calls === 2) return limited('0');
      return new Response(null, { status: 429 });
    });
    const registration = new Registration(t.http);
    const request = () => registration.request(input.username);
    await assert.rejects(request(), { retryAt: start + 30000 });
    jest.advanceTimersByTime(29999);
    await assert.rejects(request(), { retryAt: start + 30000 });
    assert.equal(calls, 1);
    jest.advanceTimersByTime(1);
    await assert.rejects(request(), { retryAt: start + 30000 });
    await assert.rejects(request(), { retryAt: start + 90000 });
    assert.equal(calls, 3);
  } finally {
    jest.useRealTimers();
  }
});

test('native opt-in rotates once across concurrent 401s and revokes the rotated token with 204', async () => {
  let rotations = 0;
  let reads = 0;
  let revoked = '';
  const t = setup((path, init) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/app/refresh') {
      rotations++;
      return tokens(2);
    }
    if (path === 'auth/app/logout') {
      revoked = String(init.body);
      return new Response(null, { status: 204 });
    }
    if (path === 'auth/me') return me();
    reads++;
    if (new Headers(init.headers).get('Authorization') === 'Bearer access-1') return denied();
    return success({ taskId: 7 });
  });
  await t.session.login(input);
  assert.equal(t.saved(), 'refresh-1');
  await Promise.all([t.session.remove(7), t.session.remove(7)]);
  assert.equal(rotations, 1);
  assert.equal(reads, 4);
  assert.equal(t.saved(), 'refresh-2');
  assert.equal(await t.session.close(), true);
  assert.deepEqual(JSON.parse(revoked), { refreshToken: 'refresh-2' });
  assert.equal(t.saved(), null);
  await assert.rejects(t.session.remove(7), { message: interrupted });
});
test('no opt-in or Web storage, foreground single-flight, expired refresh differs from offline', async () => {
  let count = 0,
    remember: unknown;
  const t = setup((path, init) => {
    if (path === 'auth/app/login') {
      remember = JSON.parse(String(init.body)).rememberMe;
      return tokens();
    }
    if (path === 'auth/me') {
      count++;
      if (count === 1) return me();
      if (count === 2) throw new Error('private diagnostic');
    }
    return denied();
  });
  await t.session.login({ ...input, rememberMe: false });
  assert.equal(t.saved(), null);
  const [a, b] = await Promise.allSettled([t.session.validate(), t.session.validate()]);
  assert.equal(a.status, 'rejected');
  assert.equal(b.status, 'rejected');
  assert.equal(count, 2);
  assert.equal(t.expired(), 0);
  await assert.rejects(t.session.validate(), { status: 401 });
  assert.equal(t.expired(), 1);
  const web = new Session(t.http, () => {});
  await assert.rejects(web.login(input));
  assert.equal(remember, false);
});
test('logout during refresh cannot resurrect persistence or publish stale results', async () => {
  const started = Promise.withResolvers<void>(),
    late = Promise.withResolvers<Response>();
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'auth/app/refresh') {
      started.resolve();
      return late.promise;
    }
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    return denied();
  });
  await t.session.login(input);
  const pending = t.session.profile(signal);
  await started.promise;
  await t.session.close();
  late.resolve(tokens(2));
  await assert.rejects(pending, { message: interrupted });
  assert.equal(t.saved(), null);
  assert.equal(t.expired(), 0);
});
test('restoration keeps a retryable token through outage; account mismatch invalidates identity', async () => {
  let online = false;
  let user = 'A';
  const t = setup((path) => {
    if (!online) throw new Error('offline');
    return path === 'auth/app/refresh' ? tokens(2) : success({ username: user });
  });
  await t.vault.write('existing');
  await assert.rejects(t.session.restore(), /네트워크/);
  assert.equal(t.saved(), 'existing');
  online = true;
  assert.equal(await t.session.restore(), 'A');
  assert.equal(t.saved(), 'refresh-2');
  user = 'B';
  await assert.rejects(t.session.validate(), /만료/);
  assert.equal(t.expired(), 1);
});
test('failed secure write does not misrepresent persistence, stale response after switch is ignored', async () => {
  const late = Promise.withResolvers<Response>();
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    return late.promise;
  });
  t.vault.write = async () => {
    throw new Error('locked');
  };
  await t.session.login(input);
  assert.match(t.session.warning, /이번 실행/);
  const old = t.session.remove(8);
  await t.session.close();
  const next = new Session(t.http, () => {});
  await next.login(input);
  late.resolve(success({ taskId: 8 }));
  await assert.rejects(old, { message: interrupted });
  assert.equal(t.saved(), null);
});
test('bodyless delete; keyed signup and create; no automatic replay on server failure, 404 or malformed success', async () => {
  const calls: { path: string; init: RequestInit }[] = [];
  const t = setup((path, init) => {
    calls.push({ path, init });
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'auth/signup') return success({ userNm: '회원', userId: 'member' }, 201);
    if (path === 'task/2/delete') return success({ taskId: 2 });
    if (path === 'task/2')
      return Response.json(
        { status: false, code: 'TASK_404_NOT_FOUND', message: '존재하지 않는 업무입니다.', requestId },
        { status: 404 },
      );
    if (path === 'task') return new Response('internal-only', { status: 503 });
    return success({ unexpected: true });
  });
  const signup = new Registration(t.http);
  await signup.signup({ userNm: '회원', emailTxt: input.username, password: input.password }, 'signup-key');
  await t.session.login(input);
  await t.session.remove(2);
  await assert.rejects(
    t.session.save({ taskNm: '생성', taskSt: 'ready', taskAmt: '0' }, { key: 'create-key' }),
    /일시적으로/,
  );
  await assert.rejects(t.session.detail(2, signal), {
    message: '존재하지 않는 업무입니다.',
    status: 404,
    code: 'TASK_404_NOT_FOUND',
    requestId,
  });
  await assert.rejects(t.session.list(defaults, signal), { message: badResponse });
  assert.equal(calls.filter((c) => c.path === 'task').length, 1);
  const deletion = calls.find((c) => c.path === 'task/2/delete')!.init;
  assert.equal(deletion.method, 'POST');
  assert.equal(deletion.body, undefined);
  assert.equal(new Headers(deletion.headers).has('Content-Type'), false);
  assert.deepEqual(calls.map((c) => new Headers(c.init.headers).get('Idempotency-Key')).filter(Boolean), [
    'signup-key',
    'create-key',
  ]);
  assert.ok(calls.every((c) => c.init.credentials === 'omit' && !new Headers(c.init.headers).has('Origin')));
});
test('reset expiry and rate limit errors do not reflect secrets or resend during wait', async () => {
  let calls = 0;
  const t = setup((path) => {
    calls++;
    return Response.json(
      { status: false, code: 'AUTH_BAD', message: '비밀 bearer sample' },
      { status: path.endsWith('complete') ? 400 : 429, headers: { 'Retry-After': '30' } },
    );
  });
  const registration = new Registration(t.http);
  await assert.rejects(registration.reset({ token: 'private', newPassword: input.password }), /만료/);
  for (let i = 0; i < 2; i++)
    await assert.rejects(
      registration.request(input.username),
      (e) => e instanceof Failure && e.retryAt > Date.now() && !e.message.includes('sample'),
    );
  assert.equal(calls, 2);
});
test('summary and recent list honor size, sorting and empty states', async () => {
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'task/stats') return success({ totalCount: 0, totalTaskAmt: '0', taskStSummaryList: [] });
    assert.equal(path, 'task?page=1&size=5&sort=insert_dt_desc');
    return Response.json({
      status: true,
      message: 'ok',
      result: { listMetaObj: { ...defaults, size: 5, totalCount: 0 }, taskList: [] },
    });
  });
  await t.session.login(input);
  assert.deepEqual(await t.session.overview(signal), {
    stats: { totalCount: 0, totalTaskAmt: '0', taskStSummaryList: [] },
    recent: [],
  });
});

const fields = { taskNm: '업무', taskDesc: '', taskSt: 'done', taskAmt: '1.25', tagJson: ['가'] };
const item = { ...fields, taskId: 1, insertDt: '2026-12-24T15:30:00.123+00:00', updateDt: '2026-12-24T15:30:00.123+00:00' };
const profile = {
  userId: 'member',
  userNm: '회원',
  emailTxt: 'member@example.invalid',
  roleCd: 'user',
  emailNotifyYn: true,
  smsNotifyYn: false,
  pushNotifyYn: true,
};
const stats = {
  totalCount: 1,
  totalTaskAmt: '1.25',
  taskStSummaryList: [{ taskSt: 'done', taskCnt: 1, taskAmtSum: '1.25' }],
};
const list = (filters: Filters, rows: unknown[], totalCount = rows.length) => ({
  status: true,
  message: 'ok',
  requestId: null,
  result: { listMetaObj: { ...filters, totalCount }, taskList: rows },
});

test('all 15 public operations: exact method, target, payload, keys, authentication and selected result fields', async () => {
  const calls: unknown[] = [];
  const filters: Filters = { page: 2, size: 5, sort: 'task_amt_desc', q: '업무 & +', taskSt: 'done' };
  const signup = { userNm: '회원', emailTxt: input.username, password: input.password };
  const reset = { token: 'sample-link', newPassword: input.password };
  const notifications = { emailNotifyYn: false, smsNotifyYn: true, pushNotifyYn: false };
  const registrationResult = { userId: 'member', userNm: signup.userNm };
  const extra = { privateField: 'do not publish' };
  let refresh = true;
  const t = setup((path, init) => {
    const headers = new Headers(init.headers);
    const body = init.body === undefined ? undefined : JSON.parse(String(init.body));
    calls.push([
      `${init.method} ${path}`,
      body,
      headers.get('Idempotency-Key'),
      headers.get('Authorization'),
    ]);
    assert.equal(headers.get('Content-Type'), body ? 'application/json' : null);
    assert.equal(init.credentials, 'omit');
    if (path === 'auth/signup') return success({ ...registrationResult, ...extra }, 201);
    if (path === 'auth/password-reset/request') return success({ accepted: true, ...extra });
    if (path === 'auth/password-reset/complete') return success({ completed: true, ...extra });
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'auth/app/refresh') return tokens(2);
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    if (path === 'task/stats')
      return success({
        ...stats,
        ...extra,
        taskStSummaryList: [{ ...stats.taskStSummaryList[0], ...extra }],
      });
    if (path.startsWith('task?')) {
      const data = list(path.includes('q=') ? filters : { ...defaults, size: 5 }, [{ ...item, ...extra }], 6);
      Object.assign(data.result, extra);
      Object.assign(data.result.listMetaObj, extra);
      return Response.json(data);
    }
    if (path === 'task/1/delete') return success({ taskId: 1 });
    if (path === 'task' || path === 'task/1' || path === 'task/1/update')
      return success({ ...item, ...extra }, path === 'task' ? 201 : 200);
    if (path === 'profile/me' && refresh) {
      refresh = false;
      return denied();
    }
    if (path === 'profile/me' || path === 'profile/me/update')
      return success({ ...profile, ...body, ...extra });
    throw new Error('unexpected request');
  });
  const registration = new Registration(t.http);
  assert.deepEqual(await registration.signup(signup, 'signup-key'), { result: registrationResult });
  assert.deepEqual(await registration.request(input.username), { result: { accepted: true } });
  await registration.reset(reset);
  assert.equal(await t.session.login(input), input.username);
  assert.deepEqual(await t.session.profile(signal), profile);
  const rename = { userNm: '새 이름', ...extra };
  assert.deepEqual(await t.session.update(rename), { ...profile, userNm: '새 이름' });
  assert.deepEqual(await t.session.update(notifications), { ...profile, ...notifications });
  assert.deepEqual(await t.session.overview(signal), { stats, recent: [item] });
  assert.deepEqual(await t.session.list(filters, signal), {
    taskList: [item],
    listMetaObj: { ...filters, totalCount: 6 },
    last: 2,
  });
  assert.deepEqual(await t.session.detail(1, signal), item);
  assert.deepEqual(await t.session.save(fields, { key: 'create-key' }), item);
  assert.deepEqual(await t.session.save({ taskNm: '제목만' }, { taskId: 1 }), item);
  await t.session.remove(1);
  assert.equal(await t.session.close(), true);
  const auth = 'Bearer access-2';
  assert.deepEqual(calls, [
    ['POST auth/signup', signup, 'signup-key', null],
    ['POST auth/password-reset/request', { email: input.username }, null, null],
    ['POST auth/password-reset/complete', reset, null, null],
    ['POST auth/app/login', input, null, null],
    ['GET auth/me', undefined, null, 'Bearer access-1'],
    ['GET profile/me', undefined, null, 'Bearer access-1'],
    ['POST auth/app/refresh', { refreshToken: 'refresh-1' }, null, null],
    ['GET profile/me', undefined, null, auth],
    ['POST profile/me/update', { userNm: '새 이름' }, null, auth],
    ['POST profile/me/update', notifications, null, auth],
    ['GET task/stats', undefined, null, auth],
    ['GET task?page=1&size=5&sort=insert_dt_desc', undefined, null, auth],
    [
      'GET task?page=2&size=5&sort=task_amt_desc&q=%EC%97%85%EB%AC%B4+%26+%2B&taskSt=done',
      undefined,
      null,
      auth,
    ],
    ['GET task/1', undefined, null, auth],
    ['POST task', fields, 'create-key', auth],
    ['POST task/1/update', { taskNm: '제목만' }, null, auth],
    ['POST task/1/delete', undefined, null, auth],
    ['POST auth/app/logout', { refreshToken: 'refresh-2' }, null, null],
  ]);
});

test('all six sorts reach the API and match metadata; unknown filters never dispatch', async () => {
  const calls: string[] = [];
  let filters: Filters = defaults;
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    calls.push(path);
    return Response.json(list(filters, [item]));
  });
  await t.session.login(input);
  for (const sort of ['task_nm_asc', 'task_nm_desc', 'task_amt_asc', 'task_amt_desc', 'insert_dt_asc', 'insert_dt_desc'] as const) {
    filters = { ...defaults, sort, taskSt: 'done' };
    const rows = await t.session.list(filters, signal);
    assert.deepEqual(rows.listMetaObj, { ...filters, totalCount: 1 });
    assert.equal(calls.pop(), `task?page=1&size=20&sort=${sort}&taskSt=done`);
  }
  for (const unknown of [
    { ...defaults, taskSt: undefined },
    { ...defaults, sort: 'other' },
  ])
    await assert.rejects(t.session.list(unknown as Filters, signal), TypeError);
  assert.deepEqual(calls, []);
});

test('offline creation reuses the attempt key, and mixed targets or unknown fields cannot turn into writes', async () => {
  const calls: unknown[] = [];
  const t = setup((path, init) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    calls.push([path, new Headers(init.headers).get('Idempotency-Key'), JSON.parse(String(init.body))]);
    if (calls.length === 1) throw new Error('offline');
    return success(item, 201);
  });
  await t.session.login(input);
  const target = { key: 'retry' };
  const mixed = { ...fields, amount: 2 };
  const mixedTarget = { taskId: 1, key: 'retry' };
  await assert.rejects(t.session.save(mixed, target), { message: badResponse });
  await assert.rejects(t.session.save(fields, mixedTarget), { message: badResponse });
  await assert.rejects(t.session.save(fields, JSON.parse('{"id":1}')), { message: badResponse });
  assert.deepEqual(calls, []);
  await assert.rejects(t.session.save(fields, target), /네트워크/);
  assert.deepEqual(await t.session.save(fields, target), item);
  assert.deepEqual(calls, [['task', 'retry', fields], ['task', 'retry', fields]]);
});

test('malformed login and refresh never publish or persist credentials; retry stops after the second 401', async () => {
  for (const invalid of [
    { accessToken: '  ' },
    { refreshToken: '' },
    { tokenType: 'Bearer' },
    { expiresIn: 0 },
    { expiresIn: 1.2 },
    { refreshExpiresIn: -1 },
    { refreshExpiresIn: '10' },
    { expiresIn: 2 ** 53 },
  ]) {
    const t = setup(() => success({ ...tokenValues(), ...invalid }));
    await assert.rejects(t.session.login(input), { message: badResponse });
    assert.equal(t.saved(), null);
    await t.vault.write('previous');
    await assert.rejects(t.session.restore(), { message: badResponse });
    assert.equal(t.saved(), 'previous');
  }
  const paths: string[] = [];
  const t = setup((path) => {
    paths.push(path);
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/app/refresh') return tokens(2);
    return denied();
  });
  await assert.rejects(t.session.login(input), { status: 401 });
  assert.equal(t.expired(), 1);
  assert.deepEqual(paths, ['auth/app/login', 'auth/me', 'auth/app/refresh', 'auth/me']);
});

test('unexpected 2xx, malformed JSON, incomplete envelopes and unconfirmed reset actions are not successes', async () => {
  let answer: Response;
  const t = setup(() => answer);
  const registration = new Registration(t.http);
  const signup = { userNm: '회원', emailTxt: input.username, password: input.password };
  const invalid = { message: badResponse };
  answer = success({ userId: 'member', userNm: '회원' });
  await assert.rejects(registration.signup(signup, 'key'), invalid);
  answer = success({ userId: 'member' }, 201);
  await assert.rejects(registration.signup(signup, 'key'), invalid);
  answer = success({ accepted: false });
  await assert.rejects(registration.request(signup.emailTxt), invalid);
  answer = success({ completed: 1 });
  await assert.rejects(registration.reset({ token: 'sample-link', newPassword: input.password }), invalid);
  for (answer of [
    success(tokenValues(), 201),
    new Response(null, { status: 204 }),
    new Response('{bad json'),
    Response.json({ status: true, result: tokenValues() }),
    Response.json({ status: false, message: 'ok', result: tokenValues() }),
    Response.json({ status: true, message: 'ok', requestId: 42, result: tokenValues() }),
    Response.json({ status: true, message: 'ok', result: null }),
  ])
    await assert.rejects(t.session.login(input), invalid);
  assert.equal(t.saved(), null);

  const signed = setup((path) => (path === 'auth/app/login' ? tokens() : path === 'auth/me' ? me() : answer));
  await signed.session.login(input);
  answer = success(item);
  await assert.rejects(signed.session.save(fields, { key: 'key' }), invalid);
  answer = success(item, 201);
  await assert.rejects(signed.session.save(fields, { taskId: 1 }), invalid);
  answer = success(profile, 201);
  await assert.rejects(signed.session.profile(signal), invalid);
  answer = success({});
  assert.equal(await signed.session.close(), false);
  assert.equal(signed.saved(), null);
});

test('list metadata, row fields, matching IDs, stats and nullable profile keys are checked at the consumer', async () => {
  let answer: Response;
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'task?page=1&size=5&sort=insert_dt_desc')
      return Response.json(list({ ...defaults, size: 5 }, []));
    return answer;
  });
  const invalid = { message: badResponse };
  await t.session.login(input);
  for (const total of [0, 20, 21]) {
    answer = Response.json(list(defaults, [], total));
    assert.equal((await t.session.list(defaults, signal)).last, total > 20 ? 2 : 1);
  }
  const good = list(defaults, [item]);
  for (const data of [
    { ...good, result: {} },
    list(defaults, Array(21).fill(item)),
    list(defaults, [null]),
    list(defaults, [{ ...item, taskId: 0 }]),
    list(defaults, [item], -1),
    list(defaults, [item], 1.3),
    ...[
      { page: 2 },
      { size: 5 },
      { sort: 'task_nm_asc' },
      { sort: 'task_nm_desc' },
      { q: '다른 조건' },
      { taskSt: 'done' },
      { taskSt: undefined },
    ].map((patch) => ({
      ...good,
      result: { ...good.result, listMetaObj: { ...good.result.listMetaObj, ...patch } },
    })),
  ]) {
    answer = Response.json(data);
    await assert.rejects(t.session.list(defaults, signal), invalid);
  }
  for (const patch of [
    { taskId: 2 },
    { taskId: '1' },
    { taskNm: undefined },
    { taskDesc: null },
    { taskSt: 'toString' },
    { taskAmt: 1 },
    { taskAmt: '1.50' },
    { tagJson: ['a', 1] },
    { tagJson: '[]' },
    { insertDt: null },
    { updateDt: undefined },
  ]) {
    answer = success({ ...item, ...patch });
    await assert.rejects(t.session.detail(1, signal), invalid);
  }
  answer = success({ ...item, taskId: 2 });
  await assert.rejects(t.session.save(fields, { taskId: 1 }), invalid);
  for (const result of [{ taskId: 2 }, { taskId: '1' }, {}]) {
    answer = success(result);
    await assert.rejects(t.session.remove(1), invalid);
  }
  answer = success({ ...item, taskId: 0 }, 201);
  await assert.rejects(t.session.save(fields, { key: 'key' }), invalid);
  for (const patch of [
    { userId: 1 },
    { userNm: null },
    { emailTxt: undefined },
    { roleCd: null },
    { smsNotifyYn: 0 },
  ]) {
    answer = success({ ...profile, ...patch });
    await assert.rejects(t.session.profile(signal), invalid);
  }
  for (const patch of [
    { totalCount: '1' },
    { totalTaskAmt: null },
    { totalTaskAmt: 1.25 },
    { taskStSummaryList: [null] },
    { taskStSummaryList: [{ taskSt: 'unknown', taskCnt: 1, taskAmtSum: '1' }] },
    { taskStSummaryList: [{ taskSt: 'ready', count: 1, taskAmtSum: '1' }] },
    { taskStSummaryList: [{ taskSt: 'ready', taskCnt: 1, taskAmtSum: 1 }] },
  ]) {
    answer = success({ ...stats, ...patch });
    await assert.rejects(t.session.overview(signal), invalid);
  }
});

test('cancelled reads, invalid targets and failed mutations do not replay or leak diagnostics', async () => {
  const calls: string[] = [];
  const pending = Promise.withResolvers<Response>();
  const started = Promise.withResolvers<void>();
  let code = 403;
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    calls.push(path);
    if (path === 'task/1') {
      started.resolve();
      return pending.promise;
    }
    return Response.json(
      { status: false, code: 'TASK_FAIL', message: '내부 secret sample' },
      { status: code },
    );
  });
  await t.session.login(input);
  for (const taskId of [0, -1, 1.5, 2 ** 53]) {
    await assert.rejects(t.session.detail(taskId, signal), { message: badResponse });
    await assert.rejects(t.session.save(fields, { taskId }), { message: badResponse });
    await assert.rejects(t.session.remove(taskId), { message: badResponse });
  }
  assert.deepEqual(calls, []);
  const controller = new AbortController();
  const reading = t.session.detail(1, controller.signal);
  await started.promise;
  controller.abort();
  pending.resolve(success(item));
  await assert.rejects(reading, { message: interrupted });
  for (code of [403, 409, 422, 503])
    await assert.rejects(
      t.session.update({ userNm: '회원' }),
      (error) => error instanceof Failure && error.status === code && !error.message.includes('sample'),
    );
  assert.deepEqual(calls, ['task/1', ...Array(4).fill('profile/me/update')]);
});

const json = { 'Content-Type': 'application/json' };
const envelope = { status: false, code: 'TASK_409_SAMPLE', message: '서버 문구입니다.', requestId };
async function refused(body: BodyInit, status: number, headers: Record<string, string> = json) {
  const http = new Transport(origin, async () => new Response(body, { status, headers }));
  const error = await http.request('GET', 'auth/me', 200).then(
    () => assert.fail('expected a failure'),
    (reason: unknown) => reason,
  );
  assert.ok(error instanceof Failure);
  return error;
}

test('an accepted server error keeps its text, code and request ID for every status', async () => {
  for (const status of [400, 401, 403, 404, 409, 422, 429, 500, 503])
    for (const type of ['application/json', 'Application/JSON; charset=utf-8', 'application/problem+json']) {
      const { message, code, ...error } = await refused(JSON.stringify(envelope), status, { 'Content-Type': type });
      assert.deepEqual([message, code, error.requestId, error.status], [envelope.message, envelope.code, requestId, status]);
    }
  // The text is not filtered by language, by code prefix or by words that merely sound sensitive.
  for (const message of ['Password token is required.', '“이름”은 필수입니다; 다시 입력하세요.', '😀'.repeat(200)]) {
    const error = await refused(JSON.stringify({ ...envelope, code: 'DB_503_NOT_READY', message: ` ${message}\n` }), 503);
    assert.deepEqual([error.message, error.code], [message, 'DB_503_NOT_READY']);
  }
});

test('an unusable error body leaves the default text without a code or request ID', async () => {
  const fallback = '요청을 처리하지 못했습니다. 입력 내용을 확인해 주세요.';
  const rejected = async (body: string, headers?: Record<string, string>) => {
    const { message, code, requestId: id } = await refused(body, 409, headers);
    assert.deepEqual([message, code, id], [fallback, undefined, undefined], body);
  };
  for (const patch of [
    { status: true },
    { status: 'false' },
    { status: undefined },
    ...[undefined, 409, '', 'AB', 'task_409_sample', '4_TASK', 'TASK-409', 'A'.repeat(65)].map((code) => ({ code })),
    ...[
      undefined,
      null,
      requestId.toUpperCase(),
      requestId.replace('-4e6f-', '-1e6f-'),
      requestId.replace('-8b7a-', '-7b7a-'),
      `${requestId}0`,
    ].map((id) => ({ requestId: id })),
    ...[
      undefined,
      42,
      '',
      '  ',
      '😀'.repeat(201),
      '제어\u0000문자',
      '두\n줄',
      '제어\u0085문자',
      '깨진 \ud83d 글자',
      '깨진 \ude00 글자',
      '<b>오류</b>',
      '1 > 0',
      'Traceback (most recent call last)',
      'NullPointerException',
    ].map((message) => ({ message })),
  ])
    await rejected(JSON.stringify({ ...envelope, ...patch }));
  for (const body of ['', 'null', '[]', '"text"', '{bad json', JSON.stringify([envelope])]) await rejected(body);
  for (const type of ['text/html', 'text/plain', 'text/json', 'application/jsonp', 'application/json-seq'])
    await rejected(JSON.stringify(envelope), { 'Content-Type': type });
  const page = '<html><body>502 Bad Gateway</body></html>';
  for (const [status, message] of [
    [401, '인증 정보를 확인해 주세요.'],
    [404, '해당 항목을 찾을 수 없습니다.'],
    [429, '요청이 많습니다. 잠시 기다려 주세요.'],
    [502, '서비스가 일시적으로 불안정합니다. 잠시 후 다시 시도해 주세요.'],
  ] as const) {
    const error = await refused(page, status, { 'Content-Type': 'text/html' });
    assert.deepEqual([error.message, error.status, error.code], [message, status, undefined]);
  }
});

test('an accepted 429 keeps its text with the wait; a reset 400 keeps the server text only when accepted', async () => {
  let answer = Response.json(
    { ...envelope, code: 'AUTH_429_RATE_LIMIT', message: '로그인 시도가 많습니다.' },
    { status: 429, headers: { 'Retry-After': '30' } },
  );
  const t = setup(() => answer);
  const registration = new Registration(t.http);
  await assert.rejects(
    registration.request(input.username),
    (error) =>
      error instanceof Failure &&
      error.message === '로그인 시도가 많습니다.' &&
      error.code === 'AUTH_429_RATE_LIMIT' &&
      error.retryAt > Date.now() + 29000,
  );
  // The local wait is the App's own text; no request reached the server.
  await assert.rejects(registration.request(input.username), {
    message: '잠시 기다린 뒤 다시 시도해 주세요.',
    status: 429,
    code: undefined,
  });
  const reset = () => registration.reset({ token: 'sample-link', newPassword: input.password });
  answer = Response.json(
    { ...envelope, code: 'AUTH_400_RESET_INVALID_OR_EXPIRED', message: '서버가 정한 재설정 안내입니다.' },
    { status: 400 },
  );
  await assert.rejects(reset(), {
    message: '서버가 정한 재설정 안내입니다.',
    code: 'AUTH_400_RESET_INVALID_OR_EXPIRED',
    status: 400,
  });
  answer = new Response('<html></html>', { status: 400, headers: { 'Content-Type': 'text/html' } });
  await assert.rejects(reset(), {
    message: '링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.',
    code: undefined,
    status: 400,
  });
});

const expiredSession = { message: '로그인이 만료되었습니다. 다시 로그인해 주세요.', status: 401, code: undefined };
const refusal = (status: number) =>
  Response.json({ ...envelope, code: `AUTH_${status}_SAMPLE` }, { status, headers: { 'Retry-After': '30' } });
const cutOff = (status: number) =>
  new Response(
    new ReadableStream({
      start: (body) => body.enqueue(new TextEncoder().encode('{"status":')),
      pull: (body) => body.error(new TypeError('terminated')),
    }),
    { status, headers: json },
  );
function hang({ signal: stop }: RequestInit) {
  const { promise, reject } = Promise.withResolvers<Response>();
  stop?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
  return promise;
}
// A stored token whose refresh is answered by `answers` in turn; anything else is a signed-in API.
function stored(...answers: ((init: RequestInit) => Response | Promise<Response>)[]) {
  const sent: unknown[] = [];
  const t = setup((path, init) => {
    if (path === 'auth/app/logout') return new Response(null, { status: 204 });
    if (path !== 'auth/app/refresh') return me();
    sent.push(JSON.parse(String(init.body)));
    const answer = answers.shift();
    assert.ok(answer, 'unexpected refresh');
    return answer(init);
  });
  return { ...t, sent, start: () => t.vault.write('existing').then(() => t.session.restore()) };
}
const offline = () => {
  throw new TypeError('Failed to fetch');
};

test.each([
  ['a network error', offline],
  ['a response body that is cut off', () => cutOff(200)],
])('refresh replays the same token once after %s', async (_name, lost) => {
  const saved = stored(lost, () => tokens(2));
  assert.equal(await saved.start(), input.username);
  assert.deepEqual(saved.sent, [{ refreshToken: 'existing' }, { refreshToken: 'existing' }]);
  assert.equal(saved.saved(), 'refresh-2');

  const twice = stored(lost, lost, () => tokens(2));
  await assert.rejects(twice.start(), { message: /네트워크 연결/, status: 0 });
  assert.equal(twice.sent.length, 2);
  assert.equal(twice.saved(), 'existing');
  assert.equal(twice.expired(), 0);
  assert.equal(await twice.session.restore(), input.username);
  assert.deepEqual(twice.sent[2], { refreshToken: 'existing' });
});

test('refresh stops waiting after 10 seconds and replays once; other operations wait 15 seconds', async () => {
  jest.useFakeTimers();
  try {
    const once = stored(hang, () => tokens(2));
    const restored = once.start();
    await jest.advanceTimersByTimeAsync(9999);
    assert.equal(once.sent.length, 1);
    await jest.advanceTimersByTimeAsync(1);
    assert.equal(await restored, input.username);
    assert.deepEqual(once.sent, [{ refreshToken: 'existing' }, { refreshToken: 'existing' }]);

    const twice = stored(hang, hang);
    const failed = assert.rejects(twice.start(), { message: /응답 시간이 초과/, status: 0 });
    await jest.advanceTimersByTimeAsync(20000);
    await failed;
    assert.equal(twice.sent.length, 2);
    assert.equal(twice.saved(), 'existing');
    assert.equal(twice.expired(), 0);

    let reads = 0;
    let settled = false;
    const slow = setup((path, init) => {
      if (path === 'auth/app/login') return tokens();
      if (path === 'auth/me') return me();
      reads++;
      return hang(init);
    });
    await slow.session.login(input);
    const reading = assert
      .rejects(slow.session.profile(signal), { message: /응답 시간이 초과/ })
      .finally(() => (settled = true));
    await jest.advanceTimersByTimeAsync(14999);
    assert.equal(settled, false);
    await jest.advanceTimersByTimeAsync(1);
    await reading;
    assert.equal(reads, 1);
  } finally {
    jest.useRealTimers();
  }
});

test('refresh is never replayed after an HTTP answer, a complete bad body or a failed device write', async () => {
  for (const status of [400, 403, 429, 500, 503]) {
    const t = stored(() => refusal(status));
    await assert.rejects(t.start(), { status, code: `AUTH_${status}_SAMPLE` });
    assert.equal(t.sent.length, 1);
    assert.equal(t.saved(), 'existing');
  }
  for (const answer of [() => refusal(401), () => cutOff(401)]) {
    const t = stored(answer);
    await assert.rejects(t.start(), expiredSession);
    assert.deepEqual([t.sent.length, t.expired()], [1, 1]);
  }
  const unread = stored(() => cutOff(503));
  await assert.rejects(unread.start(), { message: /일시적으로 불안정/, status: 503 });
  assert.equal(unread.sent.length, 1);
  for (const body of ['{"status":', '', '[]']) {
    const t = stored(() => new Response(body, { headers: json }));
    await assert.rejects(t.start(), { message: badResponse });
    assert.deepEqual([t.sent.length, t.saved(), t.expired()], [1, 'existing', 0]);
  }
  const locked = stored(() => tokens(2));
  await locked.vault.write('existing');
  let writes = 0;
  locked.vault.write = async () => {
    writes++;
    throw new Error('locked');
  };
  assert.equal(await locked.session.restore(), input.username);
  assert.deepEqual([locked.sent.length, writes], [1, 1]);
  assert.match(locked.session.warning, /이번 실행/);
});

test('logout during either refresh attempt sends nothing more and publishes nothing', async () => {
  const first = stored(hang);
  const waiting = assert.rejects(first.start(), { message: interrupted });
  await new Promise(setImmediate);
  await first.session.close();
  await waiting;
  assert.deepEqual([first.sent.length, first.saved(), first.expired()], [1, null, 0]);

  const second = stored(offline, hang);
  const replaying = assert.rejects(second.start(), { message: interrupted });
  await new Promise(setImmediate);
  assert.equal(second.sent.length, 2);
  await second.session.close();
  await replaying;
  assert.deepEqual([second.sent.length, second.saved(), second.expired()], [2, null, 0]);
});

test('concurrent 401s share one refresh including its replay; a second 401 ends the session', async () => {
  const sent: string[] = [];
  let current = 'Bearer access-2';
  const t = setup((path, init) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    if (path === 'auth/app/refresh') {
      sent.push(String(init.body));
      return sent.length === 1 ? offline() : tokens(2);
    }
    return new Headers(init.headers).get('Authorization') === current ? success({ taskId: 7 }) : refusal(401);
  });
  await t.session.login(input);
  await Promise.all([t.session.remove(7), t.session.remove(7)]);
  assert.deepEqual(sent, Array(2).fill(JSON.stringify({ refreshToken: 'refresh-1' })));
  assert.equal(t.expired(), 0);
  current = 'revoked';
  await assert.rejects(t.session.remove(7), expiredSession);
  assert.equal(sent.length, 3);
  assert.equal(t.expired(), 1);
});

test('save and update accept omission but not null', () => {
  type Task = Parameters<Session['save']>[0];
  type Profile = Parameters<Session['update']>[0];
  const omitted: [Task, Profile] = [{ taskAmt: undefined }, { userNm: undefined }];
  // @ts-expect-error an amount is a decimal string
  const amount: Task = { taskAmt: null };
  // @ts-expect-error a description is cleared with an empty string
  const description: Task = { taskDesc: null };
  // @ts-expect-error tags are a list
  const tags: Task = { tagJson: null };
  // @ts-expect-error a name is a string
  const name: Profile = { userNm: null };
  // @ts-expect-error a preference is a boolean
  const preference: Profile = { emailNotifyYn: null };
  assert.equal([omitted, amount, description, tags, name, preference].length, 6);
});
