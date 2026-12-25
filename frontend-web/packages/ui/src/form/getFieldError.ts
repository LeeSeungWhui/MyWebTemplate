/**
 * 파일명: src/form/getFieldError.ts
 * 작성자: LSH
 * 갱신일: 2026-12-22
 * 설명: 이번 제출에서 한 필드가 받은 첫 오류 문구 조회
 */

import { firstFieldError } from './firstFieldError.ts';

/** 필드 이름을 폼 값의 키로 제한한 검증 메타 조회 */
interface FieldMetaReader<TField extends string> {
  /** 한 필드의 현재 검증 메타 */
  getFieldMeta: (fieldName: TField) => { errors: readonly unknown[] } | undefined;
}

/**
 * @description 검증을 다시 실행하지 않고 지정한 한 필드의 현재 오류 문구만 조회
 * @param formApi - 제출 실패 처리에 전달된 폼
 * @param fieldName - 화면이 확인할 필드 이름
 * @returns 첫 오류 문구, 문구 없는 오류는 빈 문자열, 오류가 없으면 미지정
 * @throws 없음
 */
const getFieldError = <TField extends string>(
  formApi: FieldMetaReader<TField>,
  fieldName: TField,
): string | undefined => {
  const errorList = formApi.getFieldMeta(fieldName)?.errors ?? [];
  if (errorList.length === 0) return undefined;
  return firstFieldError(errorList) ?? '';
};

export { getFieldError };
