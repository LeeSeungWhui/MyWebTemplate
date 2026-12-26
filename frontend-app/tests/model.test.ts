/** @jest-environment node */
import assert from 'node:assert/strict';
import { checkEmail, checkName, checkPassword } from '../src/features/auth/accountInput.ts';
import { checkResetLink } from '../src/features/auth/resetLink.ts';
import { preferences } from '../src/features/settings/preferences.ts';
import { securityPage } from '../src/features/settings/securityPage.ts';
import { taskChanges, taskDraft } from '../src/features/tasks/drafts.ts';
import { formatAmount, isAmount } from '../src/features/tasks/taskAmount.ts';
import { taskDate } from '../src/features/tasks/taskDate.ts';
import { checkFilters, defaults, listPath, sorts } from '../src/features/tasks/taskFilters.ts';
import { checkAmount, checkTitle } from '../src/features/tasks/taskInput.ts';
import { statuses } from '../src/features/tasks/taskStatus.ts';
import { afterLogin } from '../src/features/workspace/destination.ts';
import { Attempt } from '../src/lib/attempt.ts';
import { Latest } from '../src/lib/latest.ts';
import { themeMode } from '../src/lib/themeMode.ts';

const core = 'https://web.localhost:4443';
test('only fragment tokens of the paired reset link, no credential in browser handoff', () => {
  const path = `${core}/reset-password`;
  assert.equal(checkResetLink(`  ${path}?token=old#token=next  `, core).data, 'next');
  for (const bad of [
    'not-url',
    path,
    `${core}.invalid/reset-password#token=x`,
    `${path}?token=old`,
    `${path}?token=old#token=`,
    `${path}#token=a%20b`,
    `${path}#token=one&token=two`,
    `${core}/dashboard#token=no`,
    'https://x@web.localhost:4443/reset-password#token=x',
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
  // Passwords count characters, so an emoji is one of 8 to 256 although it is two UTF-16 units.
  for (const password of [' abcdef ', '😀'.repeat(8), 'a'.repeat(256), '😀'.repeat(256)])
    assert.equal(checkPassword(password).data, password);
  for (const password of ['', '1234567', '😀'.repeat(7), 'a'.repeat(257), '😀'.repeat(257)])
    assert.equal(checkPassword(password).success, false);
  const profile = {
    userNm: '사람',
    roleCd: 'USER',
    emailNotifyYn: false,
    smsNotifyYn: true,
    pushNotifyYn: false,
  };
  assert.deepEqual(preferences(profile), { emailNotifyYn: false, smsNotifyYn: true, pushNotifyYn: false });
});
test('normalized search counts UTF-16 units; a trimmed title counts characters like the API', () => {
  const symbol = '\u{1D11E}';
  const query = symbol.repeat(50);
  assert.equal(checkFilters({ ...defaults, q: `\u001c ${query} \u0085` }).data?.q, query);
  assert.equal(checkFilters({ ...defaults, q: symbol.repeat(51) }).success, false);
  for (const title of [symbol.repeat(101), '😀'.repeat(150), '😀'.repeat(200)])
    assert.equal(checkTitle(` ${title} `).data, title);
  assert.equal(checkTitle('😀'.repeat(201)).success, false);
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
      taskAmt: '1234.56',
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
  const attempt = new Attempt();
  let n = 0;
  const create = () => String(++n);
  assert.equal(attempt.id(create), attempt.id(create));
  attempt.edit();
  assert.equal(attempt.id(create), '2');
});
// The former numeric API could store int(1e40); it has 41 digits, 11 more than an input may have.
const longAmount = '10000000000000000303786028427003666890752';
test('amounts are canonical decimal strings; inputs are normalized or rejected and never become zero', () => {
  for (const amount of ['0', '-1', '1234.56', '0.05', longAmount]) assert.equal(isAmount(amount), true);
  for (const amount of [0, 1.5, null, '', '-0', '01', '1.50', '1.', '.5', '+1', '1e3', '1,000', '1\n'])
    assert.equal(isAmount(amount), false);
  for (const [input, amount] of [
    [' 0 ', '0'],
    ['05000', '5000'],
    ['1.50', '1.5'],
    ['1.00', '1'],
    ['-0.0', '0'],
    ['-007.250', '-7.25'],
    [`${'9'.repeat(30)}.${'1'.repeat(20)}`, `${'9'.repeat(30)}.${'1'.repeat(20)}`],
  ] as const)
    assert.equal(checkAmount(input).data, amount);
  for (const input of ['', '  ', '5000-', '1e', '1-2', '.', '.5', '5.', '+1', '1e500', '1,000', '１２', 'Infinity'])
    assert.equal(checkAmount(input).success, false);
  for (const input of ['1'.repeat(31), '1'.repeat(50), `0.${'1'.repeat(21)}`, longAmount])
    assert.equal(checkAmount(input).success, false);
  for (const [amount, text] of [
    ['0', '0'],
    ['999', '999'],
    ['-1000', '-1,000'],
    ['-123456.789', '-123,456.789'],
    [longAmount, '10,000,000,000,000,000,303,786,028,427,003,666,890,752'],
  ] as const)
    assert.equal(formatAmount(amount), text);
});
test('an update carries only changed fields, never tags', () => {
  const saved = { taskNm: '제목', taskDesc: '설명', taskSt: 'ready', taskAmt: longAmount, tagJson: ['가'] } as const;
  const item = { ...saved, tagJson: [...saved.tagJson] };
  assert.deepEqual(taskChanges(item, item), {});
  assert.deepEqual(taskChanges(item, { ...item, taskDesc: ' 설명 ', tagJson: [] }), {});
  assert.deepEqual(taskChanges(item, { ...item, taskNm: '새 제목' }), { taskNm: '새 제목' });
  assert.deepEqual(taskChanges(item, { ...item, taskDesc: '' }), { taskDesc: '' });
  assert.deepEqual(taskChanges(item, { ...item, taskSt: 'done', taskAmt: '0' }), { taskSt: 'done', taskAmt: '0' });
  assert.deepEqual(taskChanges(item, item, { taskAmt: '0' }), { taskAmt: longAmount });
});
