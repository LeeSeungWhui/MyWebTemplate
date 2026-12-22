import { badResponse, Failure, interrupted, isObject, Transport } from './transport.ts';
import { defaults, listPath, statuses, type Filters } from '../model.ts';

export type Credentials = { username: string; password: string; rememberMe?: boolean };

export type Vault = {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
};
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
  return { result: payload.result, count: payload.count };
}

function positiveInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

function knownStatus(statCd: unknown): statCd is keyof typeof statuses {
  return typeof statCd === 'string' && Object.hasOwn(statuses, statCd);
}

function task(value: unknown) {
  if (!isObject(value)) throw new Failure(badResponse);
  const { dataNo, dataNm, dataDesc, statCd, amt, tagJson, regDt } = value;
  if (
    'id' in value ||
    'title' in value ||
    'description' in value ||
    'status' in value ||
    'amount' in value ||
    'tags' in value ||
    'createdAt' in value ||
    !positiveInteger(dataNo) ||
    typeof dataNm !== 'string' ||
    typeof dataDesc !== 'string' ||
    !knownStatus(statCd) ||
    typeof amt !== 'number' ||
    !Number.isFinite(amt) ||
    !(typeof tagJson === 'string' || Array.isArray(tagJson)) ||
    !(regDt === null || typeof regDt === 'string')
  )
    throw new Failure(badResponse);
  const labels =
    typeof tagJson === 'string'
      ? tagJson
      : Array.from(tagJson, (tag: unknown) => {
          if (typeof tag !== 'string') throw new Failure(badResponse);
          return tag;
        });
  return { dataNo, dataNm, dataDesc, statCd, amt, tagJson: labels, regDt };
}

function profile(value: Record<string, unknown>) {
  const { userNo, userId, userNm, userEml, roleCd, notifyEmail, notifySms, notifyPush } = value;
  if (
    typeof userNo !== 'number' ||
    !Number.isSafeInteger(userNo) ||
    typeof userId !== 'string' ||
    !(userNm === null || typeof userNm === 'string') ||
    !(userEml === null || typeof userEml === 'string') ||
    !(roleCd === null || typeof roleCd === 'string') ||
    typeof notifyEmail !== 'boolean' ||
    typeof notifySms !== 'boolean' ||
    typeof notifyPush !== 'boolean'
  )
    throw new Failure(badResponse);
  return { userNo, userId, userNm, userEml, roleCd, notifyEmail, notifySms, notifyPush };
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
    this.refreshing = this.http
      .request('POST', 'auth/app/refresh', 200, {
        body: { refreshToken: this.refresh },
        signal: this.lifetime.signal,
      })
      .then((response) => this.accept(response))
      .catch((error) => {
        this.check();
        if (error instanceof Failure && error.status === 401) this.expire();
        throw error;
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
            throw new Failure(invalidSession, 401);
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
      this.authorized('GET', 'dashboard/stats', 200, { signal }),
      this.list({ ...defaults, size: 5 }, signal),
    ]);
    const { totalCount, totalAmount, statusSummaryList } = result;
    if (
      typeof totalCount !== 'number' ||
      !Number.isSafeInteger(totalCount) ||
      typeof totalAmount !== 'number' ||
      !Number.isFinite(totalAmount) ||
      !Array.isArray(statusSummaryList)
    )
      throw new Failure(badResponse);
    const summary = Array.from(statusSummaryList, (row: unknown) => {
      if (!isObject(row)) throw new Failure(badResponse);
      const { statCd, count, amountSum } = row;
      if (
        'status' in row ||
        !knownStatus(statCd) ||
        typeof count !== 'number' ||
        !Number.isSafeInteger(count) ||
        typeof amountSum !== 'number' ||
        !Number.isFinite(amountSum)
      )
        throw new Failure(badResponse);
      return { statCd, count, amountSum };
    });
    return {
      stats: { totalCount, totalAmount, statusSummaryList: summary },
      recent: recent.dataTemplateList,
    };
  }
  async list(filters: Filters, signal: AbortSignal) {
    const { page, size, sort, q, statCd } = filters;
    const { result, count } = await this.authorized('GET', listPath(filters), 200, { signal });
    const { dataTemplateList, listMetaObj: meta } = result;
    if (
      !Number.isSafeInteger(count) ||
      !Array.isArray(dataTemplateList) ||
      dataTemplateList.length > size ||
      !isObject(meta) ||
      !Number.isSafeInteger(meta.page) ||
      !Number.isSafeInteger(meta.size) ||
      meta.page !== page ||
      meta.size !== size ||
      size <= 0 ||
      meta.sort !== sort ||
      meta.q !== q ||
      'status' in meta ||
      meta.statCd !== statCd ||
      typeof meta.totalCount !== 'number' ||
      !Number.isSafeInteger(meta.totalCount) ||
      meta.totalCount < 0
    )
      throw new Failure(badResponse);
    const { totalCount } = meta;
    return {
      dataTemplateList: Array.from(dataTemplateList, task),
      listMetaObj: { page, size, sort, q, statCd, totalCount },
      last: Math.max(1, Math.ceil(totalCount / size)),
    };
  }
  async detail(dataNo: number, signal: AbortSignal) {
    if (!positiveInteger(dataNo)) throw new Failure(badResponse);
    const { result } = await this.authorized('GET', `dashboard/${dataNo}`, 200, { signal });
    const item = task(result);
    if (item.dataNo !== dataNo) throw new Failure(badResponse);
    return item;
  }
  async save(
    fields: {
      dataNm: string;
      dataDesc?: string | null;
      statCd: string;
      amt?: number | null;
      tagJson?: string | string[] | null;
    },
    target: { dataNo: number } | { key: string },
  ) {
    const { dataNm, dataDesc, statCd, amt, tagJson } = fields;
    const body = { dataNm, dataDesc, statCd, amt, tagJson };
    if (Object.keys(fields).some((key) => !Object.hasOwn(body, key)) || Object.keys(target).length !== 1)
      throw new Failure(badResponse);
    if ('dataNo' in target) {
      const { dataNo } = target;
      if (!positiveInteger(dataNo)) throw new Failure(badResponse);
      const { result } = await this.authorized('POST', `dashboard/${dataNo}/update`, 200, { body });
      const item = task(result);
      if (item.dataNo !== dataNo) throw new Failure(badResponse);
      return item;
    }
    if (typeof target.key !== 'string' || !target.key.trim()) throw new Failure(badResponse);
    const { result } = await this.authorized('POST', 'dashboard', 201, { body, key: target.key });
    return task(result);
  }
  async remove(dataNo: number) {
    if (!positiveInteger(dataNo)) throw new Failure(badResponse);
    const { result } = await this.authorized('POST', `dashboard/${dataNo}/delete`, 200);
    if ('id' in result || result.dataNo !== dataNo) throw new Failure(badResponse);
  }
  async profile(signal: AbortSignal) {
    const { result } = await this.authorized('GET', 'profile/me', 200, { signal });
    return profile(result);
  }
  async update(fields: {
    userNm?: string | null;
    notifyEmail?: boolean | null;
    notifySms?: boolean | null;
    notifyPush?: boolean | null;
  }) {
    const { userNm, notifyEmail, notifySms, notifyPush } = fields;
    const { result } = await this.authorized('POST', 'profile/me/update', 200, {
      body: { userNm, notifyEmail, notifySms, notifyPush },
    });
    return profile(result);
  }
}

export class Registration {
  private readonly http: Transport;
  constructor(http: Transport) {
    this.http = http;
  }
  async signup({ name, email, password }: { name: string; email: string; password: string }, key: string) {
    const response = await this.http.request('POST', 'auth/signup', 201, {
      body: { name, email, password },
      key,
      account: email,
    });
    const { userId, userNm } = success(response).result;
    if (typeof userId !== 'string' || typeof userNm !== 'string') throw new Failure(badResponse);
    return { result: { userId, userNm } };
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
      if (error instanceof Failure && error.status === 400)
        throw new Failure('링크가 만료되었거나 이미 사용되었습니다. 새 링크를 요청해 주세요.');
      throw error;
    }
  }
}
