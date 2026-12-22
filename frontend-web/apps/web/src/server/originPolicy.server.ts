/**
 * 파일명: src/server/originPolicy.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: BFF 공개 Origin·업스트림·세션 동작 허용 정책
 */

import '@tanstack/react-start/server-only';

import { readRawTarget } from '../lib/api/requestTarget.ts';
import { resolvePublicOrigin } from '../lib/api/resolvePublicOrigin.ts';

const isProduction = process.env.APP_ENV === 'prod';
const PUBLIC_ORIGIN = resolvePublicOrigin(process.env.PUBLIC_ORIGIN, isProduction);
const BFF_PREFIX = '/api/bff';
const TASKS_PATH = '/api/v1/dashboard';
const PROFILE_PATH = '/api/v1/profile/me';
const PASSWORD_CHANGE_PATH = '/api/v1/auth/password-change';

/** 대시보드 목록 허용 쿼리 키 */
interface DashboardQueryKeyMap {
  /** 허용 쿼리 키 */
  [dashboardQueryKey: string]: true | undefined;
}

/** 공개 경로 표시 */
interface PublicPathMap {
  /** 공개 API 경로 */
  [publicPath: string]: true | undefined;
}

/** 세션 동작 표시 */
interface SessionActionMap {
  /** BFF 세션 경로의 동작 */
  [sessionPath: string]: SessionActionValue['action'] | undefined;
}

/** 보호 경로 허용 메서드 표시 */
interface ProtectedMethodMap {
  /** 보호 API 경로의 허용 메서드 문자열 */
  [protectedPath: string]: string | undefined;
}

const DASHBOARD_QUERY_KEY_MAP: DashboardQueryKeyMap = {
  page: true,
  size: true,
  q: true,
  statCd: true,
  sort: true,
};
const PUBLIC_PATH_MAP: PublicPathMap = {
  '/api/v1/auth/signup': true,
  '/api/v1/auth/password-reset/request': true,
  '/api/v1/auth/password-reset/complete': true,
};

/** 세션 동작 값 */
interface SessionActionValue {
  /** 승인된 세션 동작 */
  action: 'login' | 'session' | 'logout' | 'revoke-all';
}

const SESSION_ACTION_MAP: SessionActionMap = {
  '/auth/login': 'login',
  '/auth/session': 'session',
  '/auth/logout': 'logout',
  '/auth/revoke-all': 'revoke-all',
};
const PROTECTED_METHOD_MAP: ProtectedMethodMap = {
  [PASSWORD_CHANGE_PATH]: 'POST',
  [PROFILE_PATH]: 'GET',
  [`${PROFILE_PATH}/update`]: 'POST',
  [`${TASKS_PATH}/stats`]: 'GET',
};

/** Hop 서명 키 */
interface HopKey {
  /** 활성 키 식별자 */
  kid: string;
  /** 검증된 원시 키 바이트 */
  bytes: Buffer;
}

/** BFF 업스트림 판정 */
interface BffTarget {
  /** 판정 HTTP 상태 */
  status: 200 | 400 | 404 | 405;
  /** 405 허용 메서드 */
  allow?: string;
  /** 승인된 세션 동작 */
  action?: SessionActionValue['action'];
  /** 고정 업스트림 URL */
  backendUrl?: URL;
  /** 원본 업스트림 경로와 쿼리 */
  pathWithQuery?: string;
  /** 보호 API 여부 */
  isProtected?: boolean;
  /** 본문 없는 요청 여부 */
  bodyless?: boolean;
}

/**
 * @description 비공개 업스트림의 정확한 loopback HTTP Origin 검사
 * @param origin - 설정된 업스트림 Origin
 * @param setting - 오류 메시지용 설정 이름
 * @returns 검증된 loopback Origin
 * @throws loopback HTTP Origin이 아니거나 정규형이 아닐 때 오류
 */
const resolveLoopbackOrigin = (origin: string, setting: string): string => {
  if (!/^http:\/\/(?:127\.0\.0\.1|\[::1\]):[1-9]\d{0,4}$/.test(origin)) {
    throw new Error(`${setting} requires an explicit loopback HTTP origin`);
  }
  if (new URL(origin).origin !== origin) throw new Error(`${setting} is not canonical`);
  return origin;
};

const BACKEND_ORIGIN = resolveLoopbackOrigin(
  process.env.BACKEND_ORIGIN ?? `http://127.0.0.1:${isProduction ? 4001 : 4101}`,
  'BACKEND_ORIGIN',
);
const BFF_SESSION_STORE_ORIGIN = resolveLoopbackOrigin(
  process.env.BFF_SESSION_STORE_ORIGIN ?? (isProduction ? '' : 'http://127.0.0.1:4102'),
  'BFF_SESSION_STORE_ORIGIN',
);

/**
 * @description BFF의 활성 서명 키 환경 설정과 키셋 우선 검증
 * @param env - 프로세스 환경
 * @returns 검증된 활성 서명 키
 * @throws 키 식별자나 비밀 키가 유효하지 않을 때 오류
 */
const readHopKey = (env: NodeJS.ProcessEnv): HopKey => {
  const kid = env.MYWEB_INTERNAL_HOP_KID;
  if (!kid || !/^[\w.-]{1,64}$/.test(kid)) throw new Error('Invalid Hop signing key ID');

  let encodedKey: unknown = env.MYWEB_INTERNAL_HOP_SECRET;
  if (env.MYWEB_INTERNAL_HOP_KEYS_JSON !== undefined) {
    let keyMapObj: unknown;
    try {
      keyMapObj = JSON.parse(env.MYWEB_INTERNAL_HOP_KEYS_JSON);
    } catch {
      throw new Error('Invalid Hop signing key set');
    }
    if (!keyMapObj || typeof keyMapObj !== 'object' || !Object.hasOwn(keyMapObj, kid)) {
      throw new Error('Missing active Hop signing key');
    }
    encodedKey = Object.getOwnPropertyDescriptor(keyMapObj, kid)?.value;
  }

  if (typeof encodedKey !== 'string' || !/^[\w-]+$/.test(encodedKey)) {
    throw new Error('Invalid Hop signing key');
  }
  const bytes = Buffer.from(encodedKey, 'base64url');
  if (bytes.length < 32 || bytes.toString('base64url') !== encodedKey) {
    throw new Error('Invalid Hop signing key');
  }
  return { kid, bytes };
};

/**
 * @description 운영 리스너 등록 전 서명 설정 필수 검증
 * @returns 없음
 * @throws 운영 환경의 서명 설정이 유효하지 않을 때 오류
 */
const assertProductionConfiguration = (): void => {
  if (isProduction) readHopKey(process.env);
};

const objectPattern = /^(\/api\/v1\/[a-z]+)\/([1-9]\d*)(?:\/(update|delete))?$/;

/**
 * @description 변경 요청의 정확한 Origin 필수 및 외부 Origin 조회 거부
 * @param request - 수신 요청
 * @returns Origin 허용 여부
 * @throws 없음
 */
const isBffOriginAllowed = (request: Request): boolean => {
  const origin = request.headers.get('origin');
  return origin === PUBLIC_ORIGIN || (request.method === 'GET' && origin === null);
};

/**
 * @description 수신 URL의 원본 경로·쿼리와 일치하는 고정 업스트림 허용 판정
 * @param url - 수신 요청 절대 URL
 * @param method - 수신 HTTP 메서드
 * @returns 업스트림·세션 동작·거절 판정
 * @throws 없음
 */
const resolveBffTarget = (url: string, method: string): BffTarget => {
  const rawTarget = readRawTarget(url);
  if (!rawTarget?.startsWith(`${BFF_PREFIX}/`)) return { status: 400 };

  const pathWithQuery = rawTarget.slice(BFF_PREFIX.length);
  const queryOffset = pathWithQuery.indexOf('?');
  const path = queryOffset < 0 ? pathWithQuery : pathWithQuery.slice(0, queryOffset);
  if (/@|%40/i.test(path)) return { status: 400 };
  const sessionAction = SESSION_ACTION_MAP[path];
  const isPublic = PUBLIC_PATH_MAP[path] === true;
  const isCollection = path === TASKS_PATH;
  const protectedMethod = isCollection ? 'GET, POST' : PROTECTED_METHOD_MAP[path];
  const objectMatchList = objectPattern.exec(path);
  let objectMethod: string | undefined;
  if (objectMatchList && objectMatchList[1] === TASKS_PATH && Number.isSafeInteger(Number(objectMatchList[2]))) {
    objectMethod = objectMatchList[3] ? 'POST' : 'GET';
  }
  let allowedMethodText: string | undefined;
  if (sessionAction) allowedMethodText = sessionAction === 'session' ? 'GET' : 'POST';
  else if (isPublic) allowedMethodText = 'POST';
  else allowedMethodText = protectedMethod ?? objectMethod;
  if (!allowedMethodText) return { status: 404 };
  if (!allowedMethodText.split(', ').includes(method)) return { status: 405, allow: allowedMethodText };
  if (queryOffset >= 0) {
    if (method !== 'GET' || !isCollection) return { status: 400 };
    const visitedQueryKeyList: string[] = [];
    for (const pair of pathWithQuery.slice(queryOffset + 1).split('&')) {
      const delimiter = pair.indexOf('=');
      const queryKeyName = pair.slice(0, delimiter);
      if (
        delimiter < 0 ||
        DASHBOARD_QUERY_KEY_MAP[queryKeyName] !== true ||
        visitedQueryKeyList.includes(queryKeyName) ||
        /[?\\]|%(?![\da-f]{2})/i.test(pair.slice(delimiter + 1))
      ) {
        return { status: 400 };
      }
      visitedQueryKeyList.push(queryKeyName);
    }
  }
  if (sessionAction) return { status: 200, action: sessionAction };

  const backendUrl = new URL(pathWithQuery, BACKEND_ORIGIN);
  if (backendUrl.origin === BACKEND_ORIGIN && backendUrl.href === BACKEND_ORIGIN + pathWithQuery) {
    return {
      status: 200,
      backendUrl,
      pathWithQuery,
      isProtected: !isPublic,
      bodyless: objectMatchList?.[3] === 'delete',
    };
  }
  return { status: 400 };
};

export type { BffTarget, HopKey, SessionActionValue };
export {
  assertProductionConfiguration,
  BFF_SESSION_STORE_ORIGIN,
  isBffOriginAllowed,
  PASSWORD_CHANGE_PATH,
  PUBLIC_ORIGIN,
  readHopKey,
  resolveBffTarget,
};
