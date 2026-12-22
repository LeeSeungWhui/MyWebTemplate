/**
 * 파일명: src/features/settings/acceptProfile.ts
 * 작성자: LSH
 * 갱신일: 2026-12-16
 * 설명: 설정 화면과 SSR에 전달할 프로필 속성 판정
 */

import type { HttpReply } from '../../lib/api/client';
import { readSuccess, type Success } from '../../lib/api/readSuccess';

/** 설정 화면의 프로필과 알림 선택 */
interface Profile
  extends Success<{
    userNo: number;
    userId: string;
    userNm: string | null;
    userEml: string | null;
    roleCd: string | null;
    notifyEmail: boolean;
    notifySms: boolean;
    notifyPush: boolean;
  }> {}

/**
 * @description 필수 프로필 값과 알림 선택 판정
 * @param reply - 조회 또는 저장 응답
 * @returns 승인한 프로필 값
 * @throws 잘못된 프로필 거절
 */
const acceptProfile = (reply: HttpReply): Profile => {
  const envelope = readSuccess(reply);
  const { userNo, userId, userNm, userEml, roleCd, notifyEmail, notifySms, notifyPush } = envelope.result;
  if (typeof userNo !== 'number' || !Number.isSafeInteger(userNo) || userNo <= 0 || typeof userId !== 'string')
    throw new Error('Invalid profile');
  if (
    (userNm !== null && typeof userNm !== 'string') ||
    (userEml !== null && typeof userEml !== 'string') ||
    (roleCd !== null && typeof roleCd !== 'string')
  )
    throw new Error('Invalid profile details');
  if (typeof notifyEmail !== 'boolean' || typeof notifySms !== 'boolean' || typeof notifyPush !== 'boolean')
    throw new Error('Invalid notification preferences');
  return { ...envelope, result: { userNo, userId, userNm, userEml, roleCd, notifyEmail, notifySms, notifyPush } };
};

export type { Profile };
export { acceptProfile };
