import { badResponse, Failure } from '../lib/failure.ts';
import { success } from './response.ts';
import type { Transport } from './transport.ts';

export class Registration {
  private readonly http: Transport;
  constructor(http: Transport) {
    this.http = http;
  }
  async signup(
    { userNm, emailTxt, password }: { userNm: string; emailTxt: string; password: string },
    key: string,
  ) {
    const response = await this.http.request('POST', 'auth/signup', 201, {
      body: { userNm, emailTxt, password },
      key,
      account: emailTxt,
    });
    const { result } = success(response);
    if (typeof result.userId !== 'string' || typeof result.userNm !== 'string')
      throw new Failure(badResponse);
    return { result: { userId: result.userId, userNm: result.userNm } };
  }
  async request(email: string) {
    const response = await this.http.request('POST', 'auth/password-reset/request', 200, {
      body: { email },
      account: email,
    });
    const { accepted } = success(response).result;
    if (accepted !== true) throw new Failure(badResponse);
    return { result: { accepted } };
  }
  async reset({ token, newPassword }: { token: string; newPassword: string }) {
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
