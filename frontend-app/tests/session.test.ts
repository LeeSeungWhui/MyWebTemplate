/** @jest-environment node */
import { strict as assert } from 'node:assert';
import { Session, Registration, type Vault } from '../src/api/session.ts';
import { badResponse, Failure, interrupted, Transport } from '../src/api/transport.ts';
import { defaults, type Filters } from '../src/model.ts';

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
    return success({ dataNo: 7 });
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
  late.resolve(success({ dataNo: 8 }));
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
    if (path === 'dashboard/2/delete') return success({ dataNo: 2 });
    if (path === 'dashboard/2')
      return Response.json(
        { status: false, code: 'DASH_404_NOT_FOUND', message: '존재하지 않는 업무입니다.' },
        { status: 404 },
      );
    if (path === 'dashboard') return new Response('internal-only', { status: 503 });
    return success({ unexpected: true });
  });
  const signup = new Registration(t.http);
  await signup.signup({ userNm: '회원', emailTxt: input.username, password: input.password }, 'signup-key');
  await t.session.login(input);
  await t.session.remove(2);
  await assert.rejects(
    t.session.save({ dataNm: '생성', statCd: 'ready', amt: 0 }, { key: 'create-key' }),
    /일시적으로/,
  );
  await assert.rejects(t.session.detail(2, signal), { message: '존재하지 않는 업무입니다.', status: 404 });
  await assert.rejects(t.session.list(defaults, signal), { message: badResponse });
  assert.equal(calls.filter((c) => c.path === 'dashboard').length, 1);
  const deletion = calls.find((c) => c.path === 'dashboard/2/delete')!.init;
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
    if (path === 'dashboard/stats') return success({ totalCount: 0, totalAmount: 0, statusSummaryList: [] });
    assert.equal(path, 'dashboard?page=1&size=5&sort=reg_dt_desc');
    return Response.json({
      status: true,
      message: 'ok',
      count: 0,
      result: { listMetaObj: { ...defaults, size: 5, totalCount: 0 }, dataTemplateList: [] },
    });
  });
  await t.session.login(input);
  assert.deepEqual(await t.session.overview(signal), {
    stats: { totalCount: 0, totalAmount: 0, statusSummaryList: [] },
    recent: [],
  });
});

const fields = { dataNm: '업무', dataDesc: '', statCd: 'done', amt: 1.25, tagJson: ['가'] };
const item = { ...fields, dataNo: 1, regDt: null };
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
  totalAmount: 1.25,
  statusSummaryList: [{ statCd: 'done', count: 1, amountSum: 1.25 }],
};
const list = (filters: Filters, rows: unknown[], totalCount = rows.length) => ({
  status: true,
  message: 'ok',
  requestId: null,
  count: rows.length,
  result: { listMetaObj: { ...filters, totalCount }, dataTemplateList: rows },
});

test('all 15 public operations: exact method, target, payload, keys, authentication and selected result fields', async () => {
  const calls: unknown[] = [];
  const filters: Filters = { page: 2, size: 5, sort: 'amt_desc', q: '업무 & +', statCd: 'done' };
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
    if (path === 'dashboard/stats')
      return success({
        ...stats,
        ...extra,
        statusSummaryList: [{ ...stats.statusSummaryList[0], ...extra }],
      });
    if (path.startsWith('dashboard?')) {
      const data = list(path.includes('q=') ? filters : { ...defaults, size: 5 }, [{ ...item, ...extra }], 6);
      Object.assign(data.result, extra);
      Object.assign(data.result.listMetaObj, extra);
      return Response.json(data);
    }
    if (path === 'dashboard/1/delete') return success({ dataNo: 1 });
    if (path === 'dashboard' || path === 'dashboard/1' || path === 'dashboard/1/update')
      return success({ ...item, ...extra }, path === 'dashboard' ? 201 : 200);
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
    dataTemplateList: [item],
    listMetaObj: { ...filters, totalCount: 6 },
    last: 2,
  });
  assert.deepEqual(await t.session.detail(1, signal), item);
  assert.deepEqual(await t.session.save(fields, { key: 'create-key' }), item);
  assert.deepEqual(await t.session.save(fields, { dataNo: 1 }), item);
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
    ['GET dashboard/stats', undefined, null, auth],
    ['GET dashboard?page=1&size=5&sort=reg_dt_desc', undefined, null, auth],
    [
      'GET dashboard?page=2&size=5&sort=amt_desc&q=%EC%97%85%EB%AC%B4+%26+%2B&statCd=done',
      undefined,
      null,
      auth,
    ],
    ['GET dashboard/1', undefined, null, auth],
    ['POST dashboard', fields, 'create-key', auth],
    ['POST dashboard/1/update', fields, null, auth],
    ['POST dashboard/1/delete', undefined, null, auth],
    ['POST auth/app/logout', { refreshToken: 'refresh-2' }, null, null],
  ]);
});

test('all six sorts reach the API and match metadata; stale or mixed filters never dispatch', async () => {
  const calls: string[] = [];
  let filters: Filters = defaults;
  const t = setup((path) => {
    if (path === 'auth/app/login') return tokens();
    if (path === 'auth/me') return me();
    calls.push(path);
    return Response.json(list(filters, [item]));
  });
  await t.session.login(input);
  for (const sort of ['data_nm_asc', 'data_nm_desc', 'amt_asc', 'amt_desc', 'reg_dt_asc', 'reg_dt_desc'] as const) {
    filters = { ...defaults, sort, statCd: 'done' };
    const rows = await t.session.list(filters, signal);
    assert.deepEqual(rows.listMetaObj, { ...filters, totalCount: 1 });
    assert.equal(calls.pop(), `dashboard?page=1&size=20&sort=${sort}&statCd=done`);
  }
  for (const stale of [
    { ...defaults, status: 'ready', statCd: undefined },
    { ...defaults, statCd: 'done', status: 'ready' },
    { ...defaults, sort: 'title_asc' },
    { ...defaults, statCd: 'ready', sort: 'title_desc' },
  ])
    await assert.rejects(t.session.list(stale as Filters, signal), /검색 조건/);
  assert.deepEqual(calls, []);
});

test('offline creation reuses the attempt key, and obsolete targets or fields cannot turn into writes', async () => {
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
  const mixedTarget = { dataNo: 1, key: 'retry' };
  await assert.rejects(t.session.save(mixed, target), { message: badResponse });
  await assert.rejects(t.session.save(fields, mixedTarget), { message: badResponse });
  await assert.rejects(t.session.save(fields, JSON.parse('{"id":1}')), { message: badResponse });
  assert.deepEqual(calls, []);
  await assert.rejects(t.session.save(fields, target), /네트워크/);
  assert.deepEqual(await t.session.save(fields, target), item);
  assert.deepEqual(calls, [['dashboard', 'retry', fields], ['dashboard', 'retry', fields]]);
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
  await assert.rejects(signed.session.save(fields, { dataNo: 1 }), invalid);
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
    if (path === 'dashboard?page=1&size=5&sort=reg_dt_desc')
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
    { ...good, count: undefined },
    { ...good, count: '1' },
    { ...good, result: {} },
    list(defaults, Array(21).fill(item)),
    list(defaults, [null]),
    list(defaults, [{ ...item, dataNo: 0 }]),
    list(defaults, [{ ...item, id: 1 }]),
    list(defaults, [item], -1),
    list(defaults, [item], 1.3),
    ...[
      { page: 2 },
      { size: 5 },
      { sort: 'data_nm_asc' },
      { sort: 'data_nm_desc' },
      { sort: 'title_asc' },
      { sort: 'title_desc' },
      { q: '다른 조건' },
      { statCd: 'done' },
      { statCd: undefined },
      { status: 'done' },
    ].map((patch) => ({
      ...good,
      result: { ...good.result, listMetaObj: { ...good.result.listMetaObj, ...patch } },
    })),
  ]) {
    answer = Response.json(data);
    await assert.rejects(t.session.list(defaults, signal), invalid);
  }
  for (const patch of [
    { dataNo: 2 },
    { dataNo: '1' },
    { dataNm: undefined },
    { dataDesc: null },
    { statCd: 'toString' },
    { amt: '1' },
    { tagJson: ['a', 1] },
    { regDt: undefined },
    { title: '구 제목' },
  ]) {
    answer = success({ ...item, ...patch });
    await assert.rejects(t.session.detail(1, signal), invalid);
  }
  const old = { id: 1, title: '업무', description: '', status: 'done', amount: 1, tags: [], createdAt: null };
  answer = success(old);
  await assert.rejects(t.session.detail(1, signal), invalid);
  answer = success(old, 201);
  await assert.rejects(t.session.save(fields, { key: 'key' }), invalid);
  answer = success({ ...item, tagJson: '[]', regDt: '2026-12-16' });
  assert.equal((await t.session.detail(1, signal)).tagJson, '[]');
  answer = success({ ...item, dataNo: 2 });
  await assert.rejects(t.session.save(fields, { dataNo: 1 }), invalid);
  for (const result of [{ dataNo: 2 }, { id: 1 }, { dataNo: 1, id: 1 }, {}]) {
    answer = success(result);
    await assert.rejects(t.session.remove(1), invalid);
  }
  answer = success({ ...item, dataNo: 0 }, 201);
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
    { totalAmount: null },
    { statusSummaryList: [null] },
    { statusSummaryList: [{ statCd: 'unknown', count: 1, amountSum: 1 }] },
    { statusSummaryList: [{ status: 'ready', count: 1, amountSum: 1 }] },
    { statusSummaryList: [{ statCd: 'ready', status: 'ready', count: 1, amountSum: 1 }] },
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
    if (path === 'dashboard/1') {
      started.resolve();
      return pending.promise;
    }
    return Response.json(
      { status: false, code: 'DASH_FAIL', message: '내부 secret sample' },
      { status: code },
    );
  });
  await t.session.login(input);
  for (const dataNo of [0, -1, 1.5, 2 ** 53]) {
    await assert.rejects(t.session.detail(dataNo, signal), { message: badResponse });
    await assert.rejects(t.session.save(fields, { dataNo }), { message: badResponse });
    await assert.rejects(t.session.remove(dataNo), { message: badResponse });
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
  assert.deepEqual(calls, ['dashboard/1', ...Array(4).fill('profile/me/update')]);
});
