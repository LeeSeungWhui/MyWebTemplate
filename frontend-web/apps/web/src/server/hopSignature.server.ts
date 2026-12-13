/**
 * 파일명: src/server/hopSignature.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-12
 * 설명: 서비스 간 Hop Signature v1 생성과 정규 IP 정책
 */

import '@tanstack/react-start/server-only';

import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { type HopKey, readHopKey } from './originPolicy.server.ts';

/** Hop 대상 값 */
interface HopAudienceValue {
  /** 서명 대상 서비스 */
  audience: 'public-api' | 'bff-session';
}

/** Hop 서명 청구 값 */
interface HopClaims {
  /** 서명 대상 서비스 */
  aud: HopAudienceValue['audience'];
  /** 대문자 HTTP 메서드 */
  method: string;
  /** 원본 인코딩 경로와 쿼리 */
  pathWithQuery: string;
  /** 정규화된 클라이언트 IP */
  clientIp: string;
  /** 소문자 UUIDv4 요청 식별자 */
  requestId: string;
  /** UTC 초 단위 시각 */
  tsUnixSec: number;
  /** 16바이트 난수 hex */
  nonceHex: string;
}

/**
 * @description RFC 5952 IPv6 압축 및 IPv4-mapped 주소의 IPv4 환원
 * @param address - 정규화할 IP 문자열
 * @returns 정규화된 IP 또는 거부 표시
 * @throws 없음
 */
const canonicalClientIp = (address: string): string | undefined => {
  if (isIP(address) === 4) return address;
  if (address.includes('%') || isIP(address) !== 6) return undefined;

  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(canonical);
  if (!mapped) return canonical;

  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
};

/**
 * @description 명시적으로 신뢰한 loopback 프록시만 전달 IP 사용
 * @param peer - 직접 연결된 피어 IP
 * @param headers - 수신 요청 헤더
 * @param trustsLoopbackProxy - loopback 프록시 신뢰 여부
 * @returns 정규화된 클라이언트 IP 또는 부재 표시
 * @throws 없음
 */
const resolveClientIp = (
  peer: string | undefined,
  headers: Headers,
  trustsLoopbackProxy: boolean,
): string | undefined => {
  const clientIp = peer && canonicalClientIp(peer);
  if (!clientIp || !trustsLoopbackProxy || !['127.0.0.1', '::1'].includes(clientIp)) {
    return clientIp || undefined;
  }

  const forwardedFor = headers.get('x-forwarded-for');
  const rightmostIp = forwardedFor?.slice(forwardedFor.lastIndexOf(',') + 1).trim();
  for (const forwardedIp of [headers.get('x-real-ip'), rightmostIp]) {
    if (!forwardedIp) continue;
    const canonical = canonicalClientIp(forwardedIp.trim());
    if (canonical) return canonical;
  }
  return clientIp;
};

/**
 * @description Hop v1 줄 순서 및 원본 인코딩된 request-target 보존
 * @param hopClaims - 서명 청구 값
 * @returns 정규화된 서명 문자열
 * @throws 클라이언트 IP가 유효하지 않을 때 오류
 */
const canonicalHop = (hopClaims: HopClaims): string => {
  const clientIp = canonicalClientIp(hopClaims.clientIp);
  if (!clientIp) throw new Error('Invalid Hop client address');
  return [
    'v1',
    hopClaims.aud,
    hopClaims.method.toUpperCase(),
    hopClaims.pathWithQuery,
    clientIp,
    hopClaims.requestId,
    hopClaims.tsUnixSec,
    hopClaims.nonceHex,
  ].join('\n');
};

/**
 * @description 패딩 없는 HMAC-SHA256 Hop v1 헤더 세트 생성
 * @param hopClaims - 서명 청구 값
 * @param hopKey - 활성 서명 키
 * @returns 서명 헤더 세트
 * @throws 없음
 */
const signHop = (hopClaims: HopClaims, hopKey: HopKey): Headers => {
  const canonical = canonicalHop(hopClaims);
  return new Headers({
    'X-Request-Id': hopClaims.requestId,
    'X-MyWeb-Client-Ip': canonical.split('\n', 5)[4],
    'X-MyWeb-Hop-Kid': hopKey.kid,
    'X-MyWeb-Hop-Ts': String(hopClaims.tsUnixSec),
    'X-MyWeb-Hop-Nonce': hopClaims.nonceHex,
    'X-MyWeb-Hop-Sig': createHmac('sha256', hopKey.bytes).update(canonical, 'utf8').digest('base64url'),
  });
};

/**
 * @description 업스트림 호출별 UUIDv4, UTC 초 및 16바이트 난수를 포함한 서명
 * @param aud - 서명 대상 서비스
 * @param method - HTTP 메서드
 * @param pathWithQuery - 원본 인코딩 경로와 쿼리
 * @param clientIp - 정규화된 클라이언트 IP
 * @returns 서명 헤더 세트
 * @throws 활성 서명 키 설정이 유효하지 않을 때 오류
 */
const createHopHeaders = (
  aud: HopAudienceValue['audience'],
  method: string,
  pathWithQuery: string,
  clientIp: string,
): Headers =>
  signHop(
    {
      aud,
      method,
      pathWithQuery,
      clientIp,
      requestId: randomUUID(),
      tsUnixSec: Math.floor(Date.now() / 1000),
      nonceHex: randomBytes(16).toString('hex'),
    },
    readHopKey(process.env),
  );

export type { HopAudienceValue, HopClaims };
export { canonicalClientIp, canonicalHop, createHopHeaders, resolveClientIp, signHop };
