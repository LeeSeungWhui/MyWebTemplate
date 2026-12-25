/**
 * 파일명: src/server/originPolicy.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-25
 * 설명: BFF 공개 Origin·업스트림과 원본 요청 대상 판정
 */

import '@tanstack/react-start/server-only';

import type { ApiOperation } from '../lib/api/client.ts';
import { readRawTarget } from '../lib/api/requestTarget.ts';
import { resolvePublicOrigin } from '../lib/api/resolvePublicOrigin.ts';
import { findOperations, type SessionActionValue, sessionActionMap } from './bffRoutes.server.ts';

const isProduction = process.env.APP_ENV === 'prod';
const PUBLIC_ORIGIN = resolvePublicOrigin(process.env.PUBLIC_ORIGIN, isProduction);
const BFF_PREFIX = '/api/bff';
/** Allow 헤더에 적는 순서. 허용 여부는 작업 상수가 정함 */
const HTTP_METHOD_LIST = ['GET', 'POST'];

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
  /** 업스트림으로 전달할 작업 */
  operation?: ApiOperation;
  /** 고정 업스트림 URL */
  backendUrl?: URL;
  /** 원본 업스트림 경로와 쿼리 */
  pathWithQuery?: string;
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
  const operationList = findOperations(path);
  if (operationList.length === 0) return { status: 404 };
  const operation = operationList.find((allowedOperation) => allowedOperation.method === method);
  if (!operation) {
    const allowedMethodList = HTTP_METHOD_LIST.filter((httpMethod) =>
      operationList.some((allowedOperation) => allowedOperation.method === httpMethod),
    );
    return { status: 405, allow: allowedMethodList.join(', ') };
  }
  if (queryOffset >= 0) {
    if (!operation.query) return { status: 400 };
    const visitedQueryKeyList: string[] = [];
    for (const pair of pathWithQuery.slice(queryOffset + 1).split('&')) {
      const delimiter = pair.indexOf('=');
      const queryKeyName = pair.slice(0, delimiter);
      if (
        delimiter < 0 ||
        !operation.query.includes(queryKeyName) ||
        visitedQueryKeyList.includes(queryKeyName) ||
        /[?\\]|%(?![\da-f]{2})/i.test(pair.slice(delimiter + 1))
      ) {
        return { status: 400 };
      }
      visitedQueryKeyList.push(queryKeyName);
    }
  }
  if (operation.access === 'session') return { status: 200, action: sessionActionMap.get(operation) };

  const backendUrl = new URL(pathWithQuery, BACKEND_ORIGIN);
  if (backendUrl.origin === BACKEND_ORIGIN && backendUrl.href === BACKEND_ORIGIN + pathWithQuery) {
    return { status: 200, operation, backendUrl, pathWithQuery };
  }
  return { status: 400 };
};

export type { BffTarget, HopKey };
export {
  assertProductionConfiguration,
  BFF_SESSION_STORE_ORIGIN,
  isBffOriginAllowed,
  PUBLIC_ORIGIN,
  readHopKey,
  resolveBffTarget,
};
