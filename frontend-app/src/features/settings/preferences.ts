/**
 * 파일명: src/features/settings/preferences.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 알림 수신 설정
 */

/** 알림 수신 여부 */
interface Preferences {
  /** 이메일 수신 */
  emailNotifyYn: boolean;
  /** 문자 수신 */
  smsNotifyYn: boolean;
  /** 푸시 수신 */
  pushNotifyYn: boolean;
}

/**
 * @description 프로필에서 알림 설정만 추출
 * @param source - 알림 설정을 포함한 값
 * @returns 저장 요청에 보낼 알림 설정
 * @throws 없음
 */
const preferences = ({ emailNotifyYn, smsNotifyYn, pushNotifyYn }: Preferences): Preferences => ({
  emailNotifyYn,
  smsNotifyYn,
  pushNotifyYn,
});

export type { Preferences };
export { preferences };
