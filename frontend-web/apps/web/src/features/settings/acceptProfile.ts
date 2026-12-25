/**
 * 파일명: src/features/settings/acceptProfile.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: 설정 화면과 SSR에 전달할 프로필 속성 판정
 */

import type { HttpReply } from '../../lib/api/client.ts';
import { readSuccess, type Success } from '../../lib/api/readSuccess.ts';

/** 설정 화면의 프로필과 알림 선택 */
interface Profile
  extends Success<{
    userId: string;
    userNm: string;
    emailTxt: string;
    roleCd: string;
    emailNotifyYn: boolean;
    smsNotifyYn: boolean;
    pushNotifyYn: boolean;
  }> {}

/**
 * @description 필수 프로필 값과 알림 선택 판정
 * @param reply - 조회 또는 저장 응답
 * @returns 승인한 프로필 값
 * @throws 잘못된 프로필 거절
 */
const acceptProfile = (reply: HttpReply): Profile => {
  const envelope = readSuccess(reply);
  const { userId, userNm, emailTxt, roleCd, emailNotifyYn, smsNotifyYn, pushNotifyYn } = envelope.result;
  if (
    typeof userId !== 'string' ||
    typeof userNm !== 'string' ||
    typeof emailTxt !== 'string' ||
    typeof roleCd !== 'string'
  )
    throw new Error('Invalid profile');
  if (typeof emailNotifyYn !== 'boolean' || typeof smsNotifyYn !== 'boolean' || typeof pushNotifyYn !== 'boolean')
    throw new Error('Invalid notification preferences');
  return { ...envelope, result: { userId, userNm, emailTxt, roleCd, emailNotifyYn, smsNotifyYn, pushNotifyYn } };
};

export type { Profile };
export { acceptProfile };
