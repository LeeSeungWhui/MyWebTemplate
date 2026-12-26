/**
 * 파일명: src/lib/latest.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 마지막 요청만 결과를 반영하게 하는 취소 신호
 */

/** 새 요청을 시작하면 앞선 요청을 취소한다. 늦은 응답은 목록·오류·쪽 보정을 바꾸지 못한다. */
class Latest {
  private controller?: AbortController;
  start() {
    this.controller?.abort();
    this.controller = new AbortController();
    return this.controller.signal;
  }
  cancel() {
    this.controller?.abort();
  }
}

export { Latest };
