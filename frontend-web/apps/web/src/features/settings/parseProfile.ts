/**
 * 파일명: src/features/settings/parseProfile.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 바뀐 프로필과 알림 항목만 선택
 */

import type { RequestParts } from '../../lib/api/client.ts';

/** 값이 바뀐 프로필·알림 항목만 저장 */
interface ProfileEdit {
  /** 사용자 표시 이름 */
  userNm?: string | null;
  /** 메일 알림 */
  emailNotifyYn?: boolean | null;
  /** 문자 알림 */
  smsNotifyYn?: boolean | null;
  /** 푸시 알림 */
  pushNotifyYn?: boolean | null;
}

/**
 * @description 프로필과 알림 선택의 부분 저장
 * @param request - 변경한 값
 * @returns 프로필 저장 본문
 * @throws 없음
 */
const parseProfile = (request: { body: ProfileEdit }): RequestParts => {
  const { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } = request.body;
  return { body: { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } };
};

export type { ProfileEdit };
export { parseProfile };
