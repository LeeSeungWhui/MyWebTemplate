/**
 * 파일명: tests/artifact/csp.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 문서 이동 후에도 유지되는 Go 브라우저 CSP 이벤트 원장
 */

const journals = new WeakMap();

/** @description 실제 문서 수명과 무관하게 Node 측으로 즉시 이벤트 전송 */
async function installJournal(context) {
  const entries = [];
  await context.exposeBinding('recordGoCsp', (_source, origin, pathname, directive) => {
    entries.push({ origin, pathname, directive });
  });
  await context.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      void window.recordGoCsp(location.origin, location.pathname, event.effectiveDirective);
    });
    void window.recordGoCsp(location.origin, location.pathname, null);
  });
  return entries;
}

/** @description 중첩된 Core·Showcase가 같은 브라우저 문맥의 관측기 공유 */
function observeCsp(context) {
  let journal = journals.get(context);
  if (!journal) {
    journal = installJournal(context);
    journals.set(context, journal);
  }
  return journal;
}

/** @description 원문 URL·샘플 본문 없이 트래킹한 문서와 실제 위반을 Origin별 집계 */
function cspStats(entries, origin) {
  const paths = new Set();
  const diagnostics = [];
  let documents = 0;
  for (const entry of entries) {
    if (entry.origin !== origin) continue;
    if (entry.directive) diagnostics.push({ path: entry.pathname, directive: entry.directive });
    else {
      documents += 1;
      paths.add(entry.pathname);
    }
  }
  return { documents, paths: [...paths].sort(), violations: diagnostics.length, diagnostics };
}

/** @description 기존 스모크가 여는 모든 테스트 문맥에 탐색 전 수집기 설치 */
function observeBrowserCsp(browser) {
  const observed = [];
  return {
    async newContext(options) {
      const context = await browser.newContext(options);
      observed.push(await observeCsp(context));
      return context;
    },
    summary: (origin) => cspStats(observed.flat(), origin),
  };
}

export { cspStats, observeBrowserCsp, observeCsp };
