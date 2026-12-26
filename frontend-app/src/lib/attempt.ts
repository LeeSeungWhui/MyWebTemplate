/**
 * 파일명: src/lib/attempt.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 같은 내용의 재시도에만 다시 쓰는 멱등 키
 */

/** 내용을 바꾸기 전까지 같은 키를 돌려준다. */
class Attempt {
  private key?: string;
  edit() {
    this.key = undefined;
  }
  id(create: () => string) {
    this.key ??= create();
    return this.key;
  }
}

export { Attempt };
