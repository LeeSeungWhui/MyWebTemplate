import { badResponse, Failure, interrupted, isObject, LostResponse, Transport } from './transport.ts';
import { defaults, isAmount, listPath, statuses, type Filters } from '../model.ts';

export type Credentials = { username: string; password: string; rememberMe?: boolean };

export type Vault = {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
};
// Sign-in stays closed until what the device stored is gone.
export class ClearFailure extends Failure {
  constructor() {
    super('기기 로그인 정보를 지우지 못했습니다. 잠금을 확인한 뒤 다시 시도하세요.');
  }
}
const invalidSession = '로그인이 만료되었습니다. 다시 로그인해 주세요.';

function success(payload: unknown) {
  if (
    !isObject(payload) ||
    payload.status !== true ||
    typeof payload.message !== 'string' ||
    (payload.requestId != null && typeof payload.requestId !== 'string') ||
    !isObject(payload.result)
  )
    throw new Failure(badResponse);
  return { result: payload.result };
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function knownStatus(taskSt: unknown): taskSt is keyof typeof statuses {
  return typeof taskSt === 'string' && Object.hasOwn(statuses, taskSt);
}

function task(value: unknown) {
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
}

function profile(value: Record<string, unknown>) {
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
}

// A session belongs to one sign-in only. Never reuse a capability across accounts.
export class Session {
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
  private rotate(): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.check();
    const body = { refreshToken: this.refresh };
    // Two attempts end within 20 seconds, inside the API's 30-second replay window.
    const send = () =>
      this.http.request('POST', 'auth/app/refresh', 200, {
        body,
        signal: this.lifetime.signal,
        timeout: 10000,
      });
    this.refreshing = send()
      .catch((error) => {
        // The API may have rotated the token already: the same token returns the same new pair.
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
  private async authorized(
    method: 'GET' | 'POST',
    path: string,
    expectedStatus: 200 | 201,
    options: { signal?: AbortSignal; body?: object; key?: string } = {},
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
          // A delayed 401 from the old token must not rotate the replacement.
          if (token === this.access) await this.rotate();
        }
      }
    } finally {
      this.lifetime.signal.removeEventListener('abort', abort);
      signal?.removeEventListener('abort', abort);
    }
  }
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
  async detail(taskId: number, signal: AbortSignal) {
    if (!positiveInteger(taskId)) throw new Failure(badResponse);
    const { result } = await this.authorized('GET', `task/${taskId}`, 200, { signal });
    const item = task(result);
    if (item.taskId !== taskId) throw new Failure(badResponse);
    return item;
  }
  async save(
    fields: {
      taskNm?: string;
      taskDesc?: string;
      taskSt?: string;
      taskAmt?: string;
      tagJson?: string[];
    },
    target: { taskId: number } | { key: string },
  ) {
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
  async remove(taskId: number) {
    if (!positiveInteger(taskId)) throw new Failure(badResponse);
    const { result } = await this.authorized('POST', `task/${taskId}/delete`, 200);
    if (result.taskId !== taskId) throw new Failure(badResponse);
  }
  async profile(signal: AbortSignal) {
    const { result } = await this.authorized('GET', 'profile/me', 200, { signal });
    return profile(result);
  }
  async update(fields: {
    userNm?: string;
    emailNotifyYn?: boolean;
    smsNotifyYn?: boolean;
    pushNotifyYn?: boolean;
  }) {
    const { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn } = fields;
    const { result } = await this.authorized('POST', 'profile/me/update', 200, {
      body: { userNm, emailNotifyYn, smsNotifyYn, pushNotifyYn },
    });
    return profile(result);
  }
}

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
