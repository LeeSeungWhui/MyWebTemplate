/**
 * 파일명: tests/artifact/a11y.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 실제 Core·Showcase 문서와 열린 대화상자의 WCAG 2.2 A·AA 자동 검사
 */

import { readFile } from 'node:fs/promises';
import project from '../../../../project.json' with { type: 'json' };
import { browserContext } from './dashboard.mjs';
import { ArtifactFailure, check, loginRequest, tasksPath, webOrigin } from './fixtures.mjs';
import { showcaseRoutes, withShowcase } from './showcase.mjs';

const axeSource = await readFile(new URL(import.meta.resolve('axe-core/axe.min.js')), 'utf8');
const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const variants = ['light', 'dark'].flatMap((scheme) => [320, 1280].map((width) => ({ scheme, width })));

/** @description 선택한 문서 상태에 axe를 주입하고 규칙·요소만 남김. 화면 내용은 기록하지 않음 */
async function audit(page, label, report) {
  await page.evaluate(() => document.fonts.ready);
  if (!(await page.evaluate(() => 'axe' in globalThis))) await page.evaluate(axeSource);
  const { violations, passes } = await page.evaluate(
    (values) => globalThis.axe.run(document, { runOnly: { type: 'tag', values }, resultTypes: ['violations'] }),
    wcagTags,
  );
  check(passes.length > 0, `axe evaluated no rule: ${label}`);
  report.lastState = label;
  report.states += 1;
  for (const { id, impact, nodes } of violations)
    report.violations.push({ state: label, rule: id, impact, targets: nodes.map((node) => node.target.join(' ')) });
}

/** @description 애니메이션 없이 색 구성과 폭을 고정한 새 문맥에서 화면 묶음 실행 */
async function withVariant(browser, cookie, { scheme, width }, visit) {
  const context = await browserContext(browser, cookie, {
    colorScheme: scheme,
    reducedMotion: 'reduce',
    viewport: { width, height: 900 },
  });
  try {
    await visit(await context.newPage(), `${scheme} ${width}px`);
  } finally {
    await context.close();
  }
}

/** @description 새 문서가 정상 응답이고 기대한 화면인지 확인. 오류 화면을 검사하고 통과하는 일을 막음 */
async function open(page, url, heading) {
  const response = await page.goto(url);
  check(response?.status() === 200, `accessibility page response: ${new URL(url).pathname}`);
  await page.getByRole('heading', { name: heading, level: 1, exact: true }).waitFor();
}

/** @description 로그인하지 않은 다섯 화면과 재설정 폼·검증 안내 */
async function auditGuest(page, variant, report) {
  // Open the form first: a hash-only change on the same path would not load a new document.
  await open(page, `${webOrigin}/reset-password#token=${'a'.repeat(43)}`, '비밀번호 재설정');
  await page.getByLabel('새 비밀번호').waitFor();
  await audit(page, `${variant} /reset-password form`, report);
  for (const [path, heading] of [
    ['/', project.name],
    ['/signup', '회원가입'],
    ['/forgot-password', '비밀번호를 잊으셨나요?'],
    ['/reset-password', '비밀번호 재설정'],
    ['/login', '로그인'],
  ]) {
    await open(page, webOrigin + path, heading);
    if (path === '/reset-password') await page.getByText('유효한 재설정 링크가 필요합니다.', { exact: true }).waitFor();
    await audit(page, `${variant} ${path}`, report);
  }
  await page.getByRole('button', { name: '로그인', exact: true }).click();
  await page.getByRole('alertdialog').waitFor();
  await audit(page, `${variant} /login validation dialog`, report);
}

/** @description 버튼으로 연 대화상자를 검사하고 Escape로 닫음 */
async function auditOverlay(page, variant, [opener, dialog, role], report) {
  await page.getByRole('button', { name: opener, exact: true }).click();
  const overlay = page.getByRole(role, { name: dialog, exact: true });
  await overlay.waitFor();
  await overlay.getByRole('button').first().waitFor();
  await audit(page, `${variant} ${dialog} dialog`, report);
  await page.keyboard.press('Escape');
  await overlay.waitFor({ state: 'detached' });
}

/** @description 보호 화면과 펼친 상세·편집창·확인창 두 가지·좁은 화면의 이동 메뉴 */
async function auditMember(page, variant, isNarrow, account, report) {
  for (const [path, heading] of [
    ['/dashboard', '대시보드'],
    [tasksPath, '업무 목록'],
    ['/dashboard/settings', '설정'],
    ['/dashboard/settings?tab=notifications', '설정'],
    ['/dashboard/settings?tab=security', '설정'],
  ]) {
    await open(page, webOrigin + path, heading);
    await audit(page, `${variant} ${path}`, report);
  }
  // The security tab is still open.
  await auditOverlay(page, variant, ['모든 기기 로그아웃', '모든 기기 로그아웃', 'alertdialog'], report);
  const title = `한글 검증 ${account.marker}`;
  await open(page, webOrigin + tasksPath, '업무 목록');
  await page.getByRole('button', { name: title, exact: true }).click();
  await page.getByText('등록된 설명이 없습니다.', { exact: true }).waitFor();
  await audit(page, `${variant} task detail`, report);
  for (const overlay of [
    ['업무 추가', '업무 추가', 'dialog'],
    [`${title} 수정`, '업무 수정', 'dialog'],
    [`${title} 삭제`, '업무 삭제', 'alertdialog'],
  ])
    await auditOverlay(page, variant, overlay, report);
  if (isNarrow) {
    await page.getByRole('button', { name: '메뉴', exact: true }).click();
    await page.getByRole('dialog', { name: '작업 공간' }).waitFor();
    await audit(page, `${variant} navigation drawer`, report);
  }
}

/** @description Core 8개·Showcase 9개 화면의 라이트·다크와 좁은·넓은 폭 검사. 위반이 있으면 모두 모아 실패 */
async function verifyAccessibility(tls, browser, account) {
  const report = { states: 0, violations: [] };
  const cookie = await loginRequest(tls, account);
  try {
    for (const variant of variants) {
      await withVariant(browser, undefined, variant, (page, label) => auditGuest(page, label, report));
      await withVariant(browser, cookie, variant, (page, label) =>
        auditMember(page, label, variant.width === 320, account, report),
      );
    }
    await withShowcase('prod', async () => {
      for (const variant of variants)
        await withVariant(browser, undefined, variant, async (page, label) => {
          for (const [path, title] of showcaseRoutes) {
            await open(page, project.local.showcase + path, title);
            await audit(page, `${label} showcase ${path}`, report);
          }
        });
    });
  } catch (error) {
    if (error instanceof ArtifactFailure) throw error;
    check(false, `accessibility run stopped after "${report.lastState}" (${error.name})`);
  }
  const { lastState, ...result } = report;
  return { status: result.violations.length === 0 ? 'PASS' : 'FAIL', tags: wcagTags, lastState, ...result };
}

export { verifyAccessibility };
