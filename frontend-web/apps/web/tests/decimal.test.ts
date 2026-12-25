/**
 * 파일명: tests/decimal.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 10진수 문자열의 판정·입력 정리·표시가 서버 계약과 같은지 검증
 */

import { expect, test } from 'vitest';
import { formatDecimal } from '../src/lib/formatDecimal.ts';
import { isDecimal } from '../src/lib/isDecimal.ts';
import { parseDecimal } from '../src/lib/parseDecimal.ts';

test('accepts canonical decimals of any length and rejects numbers and other spellings', () => {
  for (const value of ['0', '-1', '100', '0.5', '-0.05', '1'.repeat(200), `0.${'0'.repeat(40)}1`])
    expect(isDecimal(value), value).toBe(true);
  for (const value of [0, 1.5, null, undefined, '', '-0', '00', '01', '1.', '.5', '1.50', '0.0', '+1', '1e3', '1,000'])
    expect(isDecimal(value), String(value)).toBe(false);
  for (const value of [' 1', '1\n', '１', 'NaN', 'Infinity', '-']) expect(isDecimal(value), value).toBe(false);
});

test('trims and normalizes an input, or reports it as unreadable', () => {
  for (const [input, expected] of [
    ['0', '0'],
    [' 05000 ', '5000'],
    ['1.50', '1.5'],
    ['1.00', '1'],
    ['100', '100'],
    ['0.0', '0'],
    ['-0', '0'],
    ['-0.00', '0'],
    ['-007.250', '-7.25'],
    [`${'9'.repeat(30)}.${'1'.repeat(20)}`, `${'9'.repeat(30)}.${'1'.repeat(20)}`],
  ]) {
    expect(parseDecimal(input), input).toBe(expected);
    expect(isDecimal(parseDecimal(input)), input).toBe(true);
  }
  for (const input of ['', ' ', '5000-', '1e', '1-2', '.', '.5', '5.', '+1', '1 000', '1,000', '1_000', '１２', 'NaN'])
    expect(parseDecimal(input), input).toBeUndefined();
  for (const input of ['1'.repeat(31), '1'.repeat(50), `0.${'1'.repeat(21)}`])
    expect(parseDecimal(input), input).toBeUndefined();
});

test('groups only integer digits and never rounds', () => {
  for (const [value, expected] of [
    ['0', '0'],
    ['999', '999'],
    ['-999', '-999'],
    ['1000', '1,000'],
    ['-123456', '-123,456'],
    ['1234567.8901', '1,234,567.8901'],
    ['-0.12345', '-0.12345'],
    ['9007199254740993', '9,007,199,254,740,993'],
  ])
    expect(formatDecimal(value), value).toBe(expected);
});
