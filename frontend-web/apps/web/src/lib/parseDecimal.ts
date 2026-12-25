/**
 * 파일명: src/lib/parseDecimal.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 사용자가 입력한 10진수 검사와 정리
 */

const DECIMAL_INPUT_PATTERN = /^-?\d{1,30}(?:\.\d{1,20})?$/;

/**
 * @description 앞뒤 공백을 빼고 정수부 30자리·소수부 20자리까지만 받아 불필요한 0과 -0을 정리
 * @param value - 입력 원문
 * @returns 서버와 같은 형식의 10진수 문자열. 숫자로 읽을 수 없으면 undefined
 * @throws 없음
 */
const parseDecimal = (value: string): string | undefined => {
  const trimmed = value.trim();
  if (!DECIMAL_INPUT_PATTERN.test(trimmed)) return undefined;
  const integral = trimmed.replace(/^(-?)0+(?=\d)/, '$1');
  const decimal = integral.includes('.') ? integral.replace(/\.?0+$/, '') : integral;
  return decimal === '-0' ? '0' : decimal;
};

export { parseDecimal };
