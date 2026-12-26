/**
 * 파일명: src/api/session.ts
 * 작성자: LSH
 * 갱신일: 2026-12-26
 * 설명: 로그인 하나의 토큰 수명과 회원 작업 4–15
 */

import { isAmount } from '../features/tasks/taskAmount.ts';
import { defaults, type Filters, listPath } from '../features/tasks/taskFilters.ts';
import { statuses, type TaskStatus } from '../features/tasks/taskStatus.ts';
import { badResponse, Failure, interrupted, LostResponse } from '../lib/failure.ts';
import { isObject, success } from './response.ts';
import type { Transport } from './transport.ts';

/** 로그인 입력 */
interface Credentials {
  /** 이메일 */
  username: string;
  /** 비밀번호 */
  password: string;
  /** 로그인 유지 선택. 저장소가 없는 웹에서는 무시한다. */
  rememberMe?: boolean;
}

/** 기기의 refresh token 저장소 */
interface Vault {
  /** 저장한 토큰. 없으면 null */
  read: () => Promise<string | null>;
  /** 토큰 저장 */
  write: (token: string) => Promise<void>;
  /** 토큰 삭제 */
  clear: () => Promise<void>;
}

/** 회원 요청의 선택 값 */
interface AuthorizedOptions {
  /** 화면의 취소 신호 */
  signal?: AbortSignal;
  /** JSON 본문 */
  body?: object;
  /** 멱등 키 */
  key?: string;
}

/** 업무 등록·수정 본문. 수정은 바뀐 항목만 넣는다. */
interface TaskFields {
  /** 제목 */
  taskNm?: string;
  /** 설명 */
  taskDesc?: string;
  /** 상태 */
  taskSt?: string;
  /** 10진수 문자열 금액 */
  taskAmt?: string;
  /** 태그. 등록에만 넣는다. */
  tagJson?: string[];
}

/** 수정할 업무 */
interface UpdateTarget {
  /** 업무 번호 */
  taskId: number;
}

/** 새 업무 등록 */
interface CreateTarget {
  /** 같은 내용의 재시도에 다시 쓰는 멱등 키 */
  key: string;
}

/** 프로필 수정 본문. 바꾸는 항목만 넣는다. */
interface ProfileFields {
  /** 이름 */
  userNm?: string;
  /** 이메일 수신 */
  emailNotifyYn?: boolean;
  /** 문자 수신 */
  smsNotifyYn?: boolean;
  /** 푸시 수신 */
  pushNotifyYn?: boolean;
}

/** 기기에 남은 로그인 정보를 지우지 못한 오류. 지울 때까지 로그인 화면을 열지 않는다. */
class ClearFailure extends Failure {
  constructor() {
    super('기기 로그인 정보를 지우지 못했습니다. 잠금을 확인한 뒤 다시 시도하세요.');
  }
}
const invalidSession = '로그인이 만료되었습니다. 다시 로그인해 주세요.';

/**
 * @description 양의 정수 판정
 * @param value - 확인할 값
 * @returns 업무 번호나 수명으로 쓸 수 있는지 여부
 * @throws 없음
 */
const positiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

/**
 * @description 화면 이름이 있는 업무 상태 판정
 * @param taskSt - 확인할 값
 * @returns 아는 상태인지 여부
 * @throws 없음
 */
const knownStatus = (taskSt: unknown): taskSt is TaskStatus =>
  typeof taskSt === 'string' && Object.hasOwn(statuses, taskSt);

/**
 * @description 업무 응답 확인
 * @param value - 응답의 업무 하나
 * @returns 화면이 쓰는 항목만 담은 업무
 * @throws 형식이 다르면 Failure
 */
const task = (value: unknown) => {
  if (!isObject(value)) throw new Failure(badResponse);
  const { taskId, taskNm, taskDesc, taskSt, taskAmt, tagJson, insertDt, updateDt } = value;
  if (
    !positiveInteger(taskId) ||
    typeof taskNm !== 'string' ||
    typeof taskDesc !== 'string' ||
    !knownStatus(taskSt) ||
    !isAmount(taskAmt) ||
    !Array.isArray(tagJson) ||
    typeof insertDt !== 'string' ||
    typeof updateDt !== 'string'
  )
    throw new Failure(badResponse);
  const labels = Array.from(tagJson, (tag: unknown) => {
    if (typeof tag !== 'string') throw new Failure(badResponse);
    return tag;
  });
  return { taskId, taskNm, taskDesc, taskSt, taskAmt, tagJson: labels, insertDt, updateDt };
};

/**
 * @description 프로필 응답 확인
 * @param value - 응답의 프로필
 * @returns 화면이 쓰는 항목만 담은 프로필
 * @throws 형식이 다르면 Failure
 */
const profile = (value: Record<string, unknown>) => {
  const { userId, userNm, emailTxt, roleCd, emailNotifyYn, smsNotifyYn, pushNotifyYn } = value;
  if (
    typeof userId !== 'string' ||
    typeof userNm !== 'string' ||
    typeof emailTxt !== 'string' ||
    typeof roleCd !== 'string' ||
    typeof emailNotifyYn !== 'boolean' ||
    typeof smsNotifyYn !== 'boolean' ||
    typeof pushNotifyYn !== 'boolean'
  )
    throw new Failure(badResponse);
  return { userId, userNm, emailTxt, roleCd, emailNotifyYn, smsNotifyYn, pushNotifyYn };
};

/** 로그인 하나에만 쓰는 회원 작업. 다른 계정이나 다음 로그인에 다시 쓰지 않는다. */
class Session {
  private readonly http: Transport;
  private readonly vault?: Vault;
  private readonly expire: () => void;
  private readonly lifetime = new AbortController();
  private access = '';
  private refresh = '';
  private refreshing?: Promise<void>;
  private validating?: Promise<string>;
  private saving?: Promise<void>;
  private username?: string;
  private persistent = false;
  warning = '';
  constructor(http: Transport, expire: () => void, vault?: Vault) {
    this.http = http;
    this.expire = expire;
    this.vault = vault;
  }
  private check(signal?: AbortSignal) {
    if (this.lifetime.signal.aborted || signal?.aborted) throw new Failure(interrupted);
  }
  private async accept(payload: unknown) {
    this.check();
    const { accessToken, refreshToken, tokenType, expiresIn, refreshExpiresIn } = success(payload).result;
    if (
      typeof accessToken !== 'string' ||
      !accessToken.trim() ||
      typeof refreshToken !== 'string' ||
      !refreshToken.trim() ||
      tokenType !== 'bearer' ||
      !positiveInteger(expiresIn) ||
      !positiveInteger(refreshExpiresIn)
    )
      throw new Failure(badResponse);
    this.access = accessToken;
    this.refresh = refreshToken;
    if (this.persistent && this.vault) {
      this.saving = this.vault.write(this.refresh);
      try {
        await this.saving;
      } catch {
        this.persistent = false;
        this.warning = '기기에 저장하지 못했습니다. 이번 실행 중에만 로그인합니다.';
        try {
          await this.vault.clear();
        } catch {
          this.expire();
          throw new Failure('기기 로그인 정보를 삭제하지 못했습니다.');
        }
      }
      this.check();
    }
  }
  /** 4. 로그인하고 신원을 확인한 사용자 이름. 로그인 유지를 골랐을 때만 토큰을 저장한다. */
  async login({ username, password, rememberMe }: Credentials) {
    this.persistent = !!this.vault && !!rememberMe;
    const response = await this.http.request('POST', 'auth/app/login', 200, {
      body: { username, password, rememberMe: this.persistent },
      account: username,
      signal: this.lifetime.signal,
    });
    await this.accept(response);
    this.http.resetWaits();
    return this.validate();
  }
  /** 저장한 토큰으로 이어서 로그인한 사용자 이름. 저장한 토큰이 없으면 null */
  async restore() {
    if (!this.refresh) {
      const stored = await this.vault?.read();
      this.check();
      if (!stored) return null;
      this.refresh = stored;
      this.persistent = true;
    }
    if (!this.access) await this.rotate();
    return this.validate();
  }
  /** 5. 동시에 여러 번 불러도 갱신은 하나다. 응답을 잃었을 때만 같은 토큰으로 한 번 다시 보낸다. */
  private rotate(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.check();
    const body = { refreshToken: this.refresh };
    // 두 번의 요청이 20초 안에 끝나 서버의 재생 유예 30초를 넘지 않는다.
    const send = () =>
      this.http.request('POST', 'auth/app/refresh', 200, {
        body,
        signal: this.lifetime.signal,
        timeout: 10000,
      });
    this.refreshing = send()
      .catch((error) => {
        // 서버가 이미 회전했을 수 있다. 같은 토큰은 유예 안에서 같은 새 토큰 쌍을 돌려받는다.
        if (error instanceof LostResponse) return send();
        throw error;
      })
      .then((response) => this.accept(response))
      .catch((error) => {
        this.check();
        if (!(error instanceof Failure) || error.status !== 401) throw error;
        this.expire();
        throw new Failure(invalidSession, { status: 401 });
      })
      .finally(() => {
        this.refreshing = undefined;
      });
    return this.refreshing;
  }
  /** 401이면 갱신한 뒤 한 번만 다시 보내는 회원 요청. 그 밖의 자동 재시도는 없다. */
  private async authorized(
    method: 'GET' | 'POST',
    path: string,
    expectedStatus: 200 | 201,
    options: AuthorizedOptions = {},
  ) {
    const { signal } = options;
    this.check(signal);
    if (!this.access) throw new Failure(invalidSession);
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    this.lifetime.signal.addEventListener('abort', abort);
    try {
      if (this.refreshing) await this.refreshing;
      for (let attempt = 0; ; attempt++) {
        this.check(signal);
        const token = this.access;
        try {
          const response = await this.http.request(method, path, expectedStatus, {
            ...options,
            token,
            signal: controller.signal,
          });
          this.check(signal);
          return success(response);
        } catch (error) {
          this.check(signal);
          if (!(error instanceof Failure) || error.status !== 401) throw error;
          if (attempt !== 0) {
            if (token === this.access) this.expire();
            throw new Failure(invalidSession, { status: 401 });
          }
          // 이전 토큰의 늦은 401은 새 토큰을 회전시키지 않는다.
          if (token === this.access) await this.rotate();
        }
      }
    } finally {
      this.lifetime.signal.removeEventListener('abort', abort);
      signal?.removeEventListener('abort', abort);
    }
  }
  /** 6. 현재 신원 확인. 처음 확인한 사용자와 다르면 세션을 만료한다. */
  validate(): Promise<string> {
    if (this.validating) return this.validating;
    this.validating = this.authorized('GET', 'auth/me', 200)
      .then(({ result: { username } }) => {
        this.check();
        if (typeof username !== 'string' || !username.trim()) throw new Failure(badResponse);
        if (this.username && username !== this.username) {
          this.expire();
          throw new Failure(invalidSession);
        }
        this.username = username;
        return username;
      })
      .finally(() => {
        this.validating = undefined;
      });
    return this.validating;
  }
  /** 7. 진행 중인 요청을 끊고 기기와 서버에서 로그아웃. 서버 종료를 확인하지 못하면 false */
  async close() {
    const refreshToken = this.refresh;
    this.lifetime.abort();
    if (refreshToken) this.http.resetWaits();
    this.access = this.refresh = '';
    this.username = undefined;
    const revoke = refreshToken
      ? this.http.request('POST', 'auth/app/logout', 204, { body: { refreshToken }, account: null }).then(
          () => true,
          () => false,
        )
      : true;
    await this.saving?.catch(() => undefined);
    await this.vault?.clear();
    return await revoke;
  }
  /** 8. 통계와 최근 업무 다섯 건 */
  async overview(signal: AbortSignal) {
    const [{ result }, recent] = await Promise.all([
      this.authorized('GET', 'task/stats', 200, { signal }),
      this.list({ ...defaults, size: 5 }, signal),
    ]);
    const { totalCount, totalTaskAmt, taskStSummaryList } = result;
    if (
      typeof totalCount !== 'number' ||
      !Number.isSafeInteger(totalCount) ||
      !isAmount(totalTaskAmt) ||
      !Array.isArray(taskStSummaryList)
    )
      throw new Failure(badResponse);
    const summary = Array.from(taskStSummaryList, (row: unknown) => {
      if (!isObject(row)) throw new Failure(badResponse);
      const { taskSt, taskCnt, taskAmtSum } = row;
      if (
        !knownStatus(taskSt) ||
        typeof taskCnt !== 'number' ||
        !Number.isSafeInteger(taskCnt) ||
        !isAmount(taskAmtSum)
      )
        throw new Failure(badResponse);
      return { taskSt, taskCnt, taskAmtSum };
    });
    return {
      stats: { totalCount, totalTaskAmt, taskStSummaryList: summary },
      recent: recent.taskList,
    };
  }
  /** 9. 요청한 조건과 같은 조건으로 응답한 목록과 마지막 쪽 */
  async list(filters: Filters, signal: AbortSignal) {
    const { page, size, sort, q, taskSt } = filters;
    const { result } = await this.authorized('GET', listPath(filters), 200, { signal });
    const { taskList, listMetaObj: meta } = result;
    if (
      !Array.isArray(taskList) ||
      taskList.length > size ||
      !isObject(meta) ||
      !Number.isSafeInteger(meta.page) ||
      !Number.isSafeInteger(meta.size) ||
      meta.page !== page ||
      meta.size !== size ||
      size <= 0 ||
      meta.sort !== sort ||
      meta.q !== q ||
      meta.taskSt !== taskSt ||
      typeof meta.totalCount !== 'number' ||
      !Number.isSafeInteger(meta.totalCount) ||
      meta.totalCount < 0
    )
      throw new Failure(badResponse);
    const { totalCount } = meta;
    return {
      taskList: Array.from(taskList, task),
      listMetaObj: { page, size, sort, q, taskSt, totalCount },
      last: Math.max(1, Math.ceil(totalCount / size)),
    };
  }
  /** 10. 업무 하나 */
  async detail(taskId: number, signal: AbortSignal) {
    if (!positiveInteger(taskId)) throw new Failure(badResponse);
    const { result } = await this.authorized('GET', `task/${taskId}`, 200, { signal });
    const item = task(result);
    if (item.taskId !== taskId) throw new Failure(badResponse);
    return item;
  }
  /** 11·12. 멱등 키가 있으면 등록, 업무 번호가 있으면 수정 */
  async save(fields: TaskFields, target: UpdateTarget | CreateTarget) {
    const { taskNm, taskDesc, taskSt, taskAmt, tagJson } = fields;
    const body = { taskNm, taskDesc, taskSt, taskAmt, tagJson };
    if (Object.keys(fields).some((key) => !Object.hasOwn(body, key)) || Object.keys(target).length !== 1)
      throw new Failure(badResponse);
    if ('taskId' in target) {
      const { taskId } = target;
      if (!positiveInteger(taskId)) throw new Failure(badResponse);
      const { result } = await this.authorized('POST', `task/${taskId}/update`, 200, { body });
      const item = task(result);
      if (item.taskId !== taskId) throw new Failure(badResponse);
      return item;
    }
    if (typeof target.key !== 'string' || !target.key.trim()) throw new Failure(badResponse);
    const { result } = await this.authorized('POST', 'task', 201, { body, key: target.key });
    return task(result);
  }
  /** 13. 업무 삭제 */
  async remove(taskId: number) {
    if (!positiveInteger(taskId)) throw new Failure(badResponse);
    const { result } = await this.authorized('POST', `task/${taskId}/delete`, 200);
    if (result.taskId !== taskId) throw new Failure(badResponse);
  }
  /** 14. 내 프로필 */
  async profile(signal: AbortSignal) {
    const { result } = await this.authorized('GET', 'profile/me', 200, { signal });
    return profile(result);
  }
  /** 15. 이름 또는 알림 설정 저장 */
  async update(fields: ProfileFields) {
    const { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } = fields;
    const { result } = await this.authorized('POST', 'profile/me/update', 200, {
      body: { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn },
    });
    return profile(result);
  }
}

export type { Credentials, Vault };
export { ClearFailure, Session };
