/**
 * 파일명: src/api/registration.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 로그인 전 공개 작업 1–3: 가입, 재설정 요청, 재설정 완료
 */

import { badResponse, Failure } from '../lib/failure.ts';
import { success } from './response.ts';
import type { Transport } from './transport.ts';

/** 가입 입력 */
interface SignupFields {
  /** 이름 */
  userNm: string;
  /** 이메일 */
  emailTxt: string;
  /** 비밀번호 */
  password: string;
}

/** 재설정 완료 입력 */
interface ResetFields {
  /** 메일 링크의 일회용 토큰. 저장하거나 기록하지 않는다. */
  token: string;
  /** 새 비밀번호 */
  newPassword: string;
}

/** 회원 세션 없이 부르는 계정 작업. 토큰을 만들거나 저장하지 않는다. */
class Registration {
  private readonly http: Transport;
  constructor(http: Transport) {
    this.http = http;
  }
  /** 1. 회원가입. 같은 내용의 재시도는 같은 멱등 키를 받는다. */
  async signup({ userNm, emailTxt, password }: SignupFields, key: string) {
    const response = await this.http.request('POST', 'auth/signup', 201, {
      body: { userNm, emailTxt, password },
      key,
      account: emailTxt,
    });
    const { result } = success(response);
    if (typeof result.userId !== 'string' || typeof result.userNm !== 'string') throw new Failure(badResponse);
    return { result: { userId: result.userId, userNm: result.userNm } };
  }
  /** 2. 재설정 메일 요청. 가입 여부와 관계없이 같은 응답을 받는다. */
  async request(email: string) {
    const response = await this.http.request('POST', 'auth/password-reset/request', 200, {
      body: { email },
      account: email,
    });
    const { accepted } = success(response).result;
    if (accepted !== true) throw new Failure(badResponse);
    return { result: { accepted } };
  }
  /** 3. 재설정 완료 */
  async reset({ token, newPassword }: ResetFields) {
    try {
      const response = await this.http.request('POST', 'auth/password-reset/complete', 200, {
        body: { token, newPassword },
        account: null,
      });
      if (success(response).result.completed !== true) throw new Failure(badResponse);
    } catch (error) {
      if (error instanceof Failure && error.status === 400 && !error.code)
        throw new Failure('링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.', {
          status: 400,
        });
      throw error;
    }
  }
}

export { Registration };
