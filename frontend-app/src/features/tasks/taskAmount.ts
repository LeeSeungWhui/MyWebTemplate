/**
 * 파일명: src/features/tasks/taskAmount.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 10진수 문자열 금액의 확인과 표시
 */

/**
 * @description 서버가 저장하는 형식의 금액 판정. 저장된 금액은 입력 한도보다 길 수 있다.
 * @param value - 확인할 값
 * @returns 정규화된 10진수 문자열인지 여부
 * @throws 없음
 */
const isAmount = (value: unknown): value is string =>
  typeof value === 'string' && /^(?!-0$)-?(?:0|[1-9]\d*)(?:\.\d*[1-9])?$/.test(value);

/**
 * @description 자릿수를 잃지 않고 정수부에 쉼표를 넣은 금액
 * @param amount - 정규화된 10진수 문자열
 * @returns 세 자리마다 쉼표를 넣은 문자열
 * @throws 없음
 */
const formatAmount = (amount: string) => {
  const [integral = ''] = amount.split('.');
  const sign = amount.startsWith('-') ? 1 : 0;
  const head = sign + ((integral.length - sign) % 3 || 3);
  return integral.slice(0, head) + integral.slice(head).replace(/\d{3}/g, ',$&') + amount.slice(integral.length);
};

export { formatAmount, isAmount };
