/**
 * 파일명: src/lib/formatDecimal.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 10진수 문자열의 화면 표시
 */

/**
 * @description 숫자로 바꾸지 않고 정수부만 세 자리마다 쉼표로 구분
 * @param value - 정리된 10진수 문자열
 * @returns 모든 자릿수를 유지한 표시 문자열
 * @throws 없음
 */
const formatDecimal = (value: string): string => {
  const [integral] = value.split('.');
  const signLength = value.startsWith('-') ? 1 : 0;
  const headLength = signLength + ((integral.length - signLength) % 3 || 3);
  const grouped = integral.slice(headLength).replace(/\d{3}/g, ',$&');
  return `${integral.slice(0, headLength)}${grouped}${value.slice(integral.length)}`;
};

export { formatDecimal };
