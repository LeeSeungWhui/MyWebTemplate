/**
 * 파일명: src/server/originPolicy.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: Core의 고정 업스트림 설정 및 BFF 허용 정책
 */

import '@tanstack/react-start/server-only';

import { readRawTarget, resolvePublicOrigin } from '../lib/api/requestTarget.ts';

const isProduction = process.env.APP_ENV === 'prod';
const PUBLIC_ORIGIN = resolvePublicOrigin(process.env.PUBLIC_ORIGIN, isProduction);
const BACKEND_ORIGIN = resolveLoopbackOrigin(
  process.env.BACKEND_ORIGIN ?? `http://127.0.0.1:${isProduction ? 4001 : 4101}`,
  'BACKEND_ORIGIN',
);
const BFF_SESSION_STORE_ORIGIN = resolveLoopbackOrigin(
  process.env.BFF_SESSION_STORE_ORIGIN ?? (isProduction ? '' : 'http://127.0.0.1:4102'),
  'BFF_SESSION_STORE_ORIGIN',
);

const BFF_PREFIX = '/api/bff';
const TASKS_PATH = '/api/v1/dashboard';
const PASSWORD_CHANGE_PATH = '/api/v1/auth/password-change';
const dashboardQueryKeys = {
  page: true,
  size: true,
  q: true,
  status: true,
  sort: true,
};
const publicPaths: { [path: string]: true | undefined } = {
  '/api/v1/auth/signup': true,
  '/api/v1/auth/password-reset/request': true,
  '/api/v1/auth/password-reset/complete': true,
};
type SessionAction = 'login' | 'session' | 'logout' | 'revoke-all';
const sessionActions: { [path: string]: SessionAction | undefined } = {
  '/auth/login': 'login',
  '/auth/session': 'session',
  '/auth/logout': 'logout',
  '/auth/revoke-all': 'revoke-all',
};
const protectedMethods: { [path: string]: string | undefined } = {
  [PASSWORD_CHANGE_PATH]: 'POST',
  '/api/v1/profile/me': 'GET, PUT',
  '/api/v1/dashboard': 'GET, POST',
  '/api/v1/dashboard/stats': 'GET',
};

type HopKey = { kid: string; bytes: Buffer };
type BffTarget =
  | { status: 400 | 404 }
  | { status: 405; allow: string }
  | { status: 200; action: SessionAction }
  | { status: 200; backendUrl: URL; pathWithQuery: string; isProtected: boolean };

/** @description 비공개 업스트림의 정확한 loopback HTTP Origin 검사 */
function resolveLoopbackOrigin(origin: string, setting: string): string {
  if (!/^http:\/\/(?:127\.0\.0\.1|\[::1\]):[1-9]\d{0,4}$/.test(origin)) {
    throw new Error(`${setting} requires an explicit loopback HTTP origin`);
  }
  if (new URL(origin).origin !== origin) throw new Error(`${setting} is not canonical`);
  return origin;
}

/** @description BFF의 활성 서명 키 환경 설정과 키셋 우선 검증 */
function readHopKey(env: NodeJS.ProcessEnv): HopKey {
  const kid = env.MYWEB_INTERNAL_HOP_KID;
  if (!kid || !/^[\w.-]{1,64}$/.test(kid)) throw new Error('Invalid Hop signing key ID');

  let encoded: unknown = env.MYWEB_INTERNAL_HOP_SECRET;
  if (env.MYWEB_INTERNAL_HOP_KEYS_JSON !== undefined) {
    let keys: unknown;
    try {
      keys = JSON.parse(env.MYWEB_INTERNAL_HOP_KEYS_JSON);
    } catch {
      throw new Error('Invalid Hop signing key set');
    }
    if (!keys || typeof keys !== 'object' || !Object.hasOwn(keys, kid)) {
      throw new Error('Missing active Hop signing key');
    }
    encoded = Object.getOwnPropertyDescriptor(keys, kid)?.value;
  }

  if (typeof encoded !== 'string' || !/^[\w-]+$/.test(encoded)) {
    throw new Error('Invalid Hop signing key');
  }
  const bytes = Buffer.from(encoded, 'base64url');
  if (bytes.length < 32 || bytes.toString('base64url') !== encoded) {
    throw new Error('Invalid Hop signing key');
  }
  return { kid, bytes };
}

/** @description 운영 리스너 등록 전 서명 설정 필수 검증 */
function assertProductionConfiguration(): void {
  if (isProduction) readHopKey(process.env);
}

const objectMethods = [[/^\/api\/v1\/dashboard\/[1-9]\d*$/, 'GET, PUT, DELETE']] as const;

/** @description 변경 요청의 정확한 Origin 필수 및 외부 Origin 조회 거부 */
function isBffOriginAllowed(request: Request): boolean {
  const origin = request.headers.get('origin');
  return origin === PUBLIC_ORIGIN || (request.method === 'GET' && origin === null);
}

/** @description 수신 URL의 원본 경로·쿼리와 일치하는 고정 업스트림 허용 판정 */
function resolveBffTarget(url: string, method: string): BffTarget {
  const target = readRawTarget(url);
  if (!target?.startsWith(`${BFF_PREFIX}/`)) return { status: 400 } as const;

  const pathWithQuery = target.slice(BFF_PREFIX.length);
  const queryOffset = pathWithQuery.indexOf('?');
  const path = queryOffset < 0 ? pathWithQuery : pathWithQuery.slice(0, queryOffset);
  if (/@|%40/i.test(path)) return { status: 400 };
  const action = sessionActions[path];
  const isPublic = publicPaths[path] === true;
  let allow = protectedMethods[path] ?? objectMethods.find(([pattern]) => pattern.test(path))?.[1];
  if (action || isPublic) allow = action === 'session' ? 'GET' : 'POST';
  if (!allow) return { status: 404 } as const;
  if (!allow.split(', ').includes(method)) return { status: 405, allow } as const;
  if (queryOffset >= 0) {
    if (method !== 'GET' || path !== TASKS_PATH) return { status: 400 };
    const keys = new Set<string>();
    for (const pair of pathWithQuery.slice(queryOffset + 1).split('&')) {
      const delimiter = pair.indexOf('=');
      const key = pair.slice(0, delimiter);
      if (
        delimiter < 0 ||
        !Object.hasOwn(dashboardQueryKeys, key) ||
        keys.has(key) ||
        /[?\\]|%(?![\da-f]{2})/i.test(pair.slice(delimiter + 1))
      ) {
        return { status: 400 };
      }
      keys.add(key);
    }
  }
  if (action) return { status: 200, action } as const;

  const backendUrl = new URL(pathWithQuery, BACKEND_ORIGIN);
  if (backendUrl.origin === BACKEND_ORIGIN && backendUrl.href === BACKEND_ORIGIN + pathWithQuery) {
    return { status: 200, backendUrl, pathWithQuery, isProtected: !isPublic } as const;
  }
  return { status: 400 } as const;
}

export type { HopKey, SessionAction };
export {
  assertProductionConfiguration,
  BFF_SESSION_STORE_ORIGIN,
  isBffOriginAllowed,
  PASSWORD_CHANGE_PATH,
  PUBLIC_ORIGIN,
  readHopKey,
  resolveBffTarget,
};
