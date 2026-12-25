/**
 * 파일명: src/lib/isDecimal.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 서버가 보낸 10진수 문자열의 형식 판정
 */

const DECIMAL_PATTERN = /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/;

/**
 * @description 지수·쉼표·끝자리 0·-0이 없는 10진수 문자열인지 확인. 자릿수는 제한하지 않고 JSON 숫자는 거절
 * @param value - 검증 전 값
 * @returns 정리된 10진수 문자열이면 참
 * @throws 없음
 */
const isDecimal = (value: unknown): value is string => typeof value === 'string' && DECIMAL_PATTERN.test(value);

export { isDecimal };
