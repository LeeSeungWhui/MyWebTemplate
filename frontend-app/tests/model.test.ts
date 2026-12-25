/** @jest-environment node */
import assert from 'node:assert/strict';
import {
  afterLogin,
  amountFormat,
  Attempt,
  checkAmount,
  checkEmail,
  checkFilters,
  checkLoginPassword,
  checkName,
  checkPassword,
  checkResetLink,
  checkTitle,
  defaults,
  Latest,
  listPath,
  preferences,
  securityPage,
  sorts,
  statuses,
  taskDate,
  taskDraft,
  themeMode,
} from '../src/model.ts';

const core = 'https://web.localhost:4443';
test('only paired reset links, fragment first, no credential in browser handoff', () => {
  const path = `${core}/reset-password`;
  assert.equal(checkResetLink(`  ${path}?token=old#token=next  `, core).data, 'next');
  assert.equal(checkResetLink(`${path}?token=old`, core).data, 'old');
  for (const bad of [
    'not-url',
    `${core}.invalid/reset-password?token=x`,
    `${path}?token=one&token=two`,
    `${path}?token=old#token=`,
    `${path}#token=a%20b`,
    `${path}#token=one&token=two`,
    `${core}/dashboard#token=no`,
    'https://x@web.localhost:4443/reset-password?token=x',
  ])
    assert.equal(checkResetLink(bad, core).success, false);
  assert.equal(securityPage(core), `${core}/dashboard/settings?tab=security`);
  assert.equal(afterLogin('https://elsewhere.invalid'), 'dashboard');
  assert.equal(afterLogin('tasks'), 'tasks');
  assert.equal(themeMode('unknown'), 'auto');
  assert.equal(themeMode('dark'), 'dark');
});
test('trimmed profile and signup boundaries; preferences never include identity or drop false', () => {
  for (const invalid of [' ', ' 글 ', '가'.repeat(81)]) assert.equal(checkName(invalid).success, false);
  for (const n of [2, 80]) assert.equal(checkName(' ' + '가'.repeat(n) + ' ').data?.length, n);
  assert.equal(checkEmail('abc@').success, false);
  assert.equal(checkEmail(' \tname@example.invalid ').data, 'name@example.invalid');
  for (const check of [checkPassword, checkLoginPassword]) {
    assert.equal(check('1234567').success, false);
    assert.equal(check(' abcdef ').data, ' abcdef ');
  }
  assert.equal(checkPassword('a'.repeat(256)).success, true);
  assert.equal(checkPassword('a'.repeat(257)).success, false);
  assert.equal(checkLoginPassword('a'.repeat(4096)).success, true);
  assert.equal(checkLoginPassword('a'.repeat(4097)).success, false);
  const profile = {
    userNm: '사람',
    roleCd: 'USER',
    emailNotifyYn: false,
    smsNotifyYn: true,
    pushNotifyYn: false,
  };
  assert.deepEqual(preferences(profile), { emailNotifyYn: false, smsNotifyYn: true, pushNotifyYn: false });
});
test('login, normalized search and trimmed titles count UTF-16 code units, not code points', () => {
  const symbol = '\u{1D11E}';
  const query = symbol.repeat(50);
  assert.equal(checkFilters({ ...defaults, q: `\u001c ${query} \u0085` }).data?.q, query);
  assert.equal(checkFilters({ ...defaults, q: symbol.repeat(51) }).success, false);
  const title = symbol.repeat(100);
  assert.equal(checkTitle(` ${title} `).data, title);
  assert.equal(checkTitle(symbol.repeat(101)).success, false);
  assert.equal(checkLoginPassword(symbol.repeat(3)).success, false);
  assert.equal(checkLoginPassword(symbol.repeat(4)).data, symbol.repeat(4));
  assert.equal(checkLoginPassword(symbol.repeat(2048)).data, symbol.repeat(2048));
  assert.equal(checkLoginPassword(symbol.repeat(2049)).success, false);
});
test('filter application, encoded Korean, API whitespace and reset', () => {
  const draft = { ...defaults, q: '\u001c 업무 & 오늘 \u0085', size: 5, page: 2, taskSt: 'ready' as const };
  const applied = checkFilters(draft).data;
  assert.ok(applied);
  assert.equal(draft.page, 2);
  assert.equal(applied.page, 1);
  const query = new URLSearchParams(listPath(applied).split('?')[1]);
  assert.equal(query.get('q'), '업무 & 오늘');
  assert.equal(query.get('taskSt'), 'ready');
  assert.equal(checkFilters({ ...defaults, q: '한'.repeat(101) }).success, false);
  assert.equal(checkFilters({ ...defaults, q: '한'.repeat(100), size: 80 }).data?.size, 50);
  assert.equal(checkFilters({ ...defaults, size: 1.5 }).data?.size, 20);
  assert.equal(checkFilters({ ...defaults, size: 0 }).data?.size, 1);
  assert.equal(checkFilters({ ...defaults, taskSt: 'other' }).success, false);
  assert.equal(checkFilters({ ...draft, status: 'done' }).success, false);
  assert.equal(sorts.task_nm_asc, '제목 오름차순');
  assert.equal(sorts.task_nm_desc, '제목 내림차순');
  assert.equal(checkFilters({ ...defaults, sort: 'other' }).success, false);
  assert.match(listPath({ ...defaults, page: -1 }), /page=1&size=20/);
  for (const sort of Object.keys(sorts) as (keyof typeof sorts)[])
    assert.match(listPath({ ...defaults, sort }), new RegExp(`sort=${sort}$`));
  const requests = new Latest();
  const first = requests.start();
  const second = requests.start();
  assert.ok(first.aborted);
  assert.equal(second.aborted, false);
  requests.cancel();
  assert.ok(second.aborted);
});
test('a task date is the local day of its UTC time', () => {
  assert.equal(taskDate('2026-12-24T15:30:00.123+00:00'), '2026-12-25');
  assert.equal(taskDate('2026-12-24T14:59:59.999+00:00'), '2026-12-24');
  assert.equal(taskDate('2027-01-01T00:00:00.000+00:00'), '2027-01-01');
});
test('all statuses preserve tags and decimal amount; invalid inputs never become zero or null', () => {
  for (const taskSt of Object.keys(statuses) as (keyof typeof statuses)[]) {
    const item = {
      taskId: 42,
      taskNm: ' 새 업무 ',
      taskSt,
      taskDesc: '설명',
      tagJson: ['a', 'b'],
      taskAmt: 1234.56,
      insertDt: '2026-12-24T15:30:00.123+00:00',
      updateDt: '2026-12-24T15:30:00.123+00:00',
    };
    const draft = taskDraft(item);
    assert.deepEqual(draft, {
      taskNm: item.taskNm,
      taskDesc: '설명',
      tagJson: item.tagJson,
      taskSt,
      taskAmt: '1234.56',
    });
    assert.equal(checkTitle(draft.taskNm).data, '새 업무');
    assert.equal(checkAmount(draft.taskAmt).data, item.taskAmt);
  }
  assert.equal(checkTitle('한'.repeat(200)).data?.length, 200);
  for (const title of ['   ', '한'.repeat(201)]) assert.equal(checkTitle(title).success, false);
  for (const amount of ['', '  ', 'not a number', 'Infinity', '1e500'])
    assert.equal(checkAmount(amount).success, false);
  assert.equal(checkAmount(' 0 ').data, 0);
  assert.equal(amountFormat.format(1234.56), '1,234.56');
  const attempt = new Attempt();
  let n = 0;
  const create = () => String(++n);
  assert.equal(attempt.id(create), attempt.id(create));
  attempt.edit();
  assert.equal(attempt.id(create), '2');
});
