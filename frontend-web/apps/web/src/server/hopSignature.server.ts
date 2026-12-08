/**
 * 파일명: src/server/hopSignature.server.ts
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 서비스 간 Hop Signature v1 생성과 정규 IP 정책
 */

import '@tanstack/react-start/server-only';

import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { isIP } from 'node:net';
import { type HopKey, readHopKey } from './originPolicy.server.ts';

type HopAudience = 'public-api' | 'bff-session';

type HopClaims = {
  aud: HopAudience;
  method: string;
  pathWithQuery: string;
  clientIp: string;
  requestId: string;
  tsUnixSec: number;
  nonceHex: string;
};

/** @description RFC 5952 IPv6 압축 및 IPv4-mapped 주소의 IPv4 환원 */
function canonicalClientIp(address: string): string | undefined {
  if (isIP(address) === 4) return address;
  if (address.includes('%') || isIP(address) !== 6) return undefined;

  const canonical = new URL(`http://[${address}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(canonical);
  if (!mapped) return canonical;

  const high = Number.parseInt(mapped[1], 16);
  const low = Number.parseInt(mapped[2], 16);
  return `${high >> 8}.${high & 255}.${low >> 8}.${low & 255}`;
}

/** @description 명시적으로 신뢰한 loopback 프록시만 전달 IP 사용 */
function resolveClientIp(
  peer: string | undefined,
  headers: Headers,
  trustsLoopbackProxy: boolean,
): string | undefined {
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
}

/** @description Hop v1 줄 순서 및 원본 인코딩된 request-target 보존 */
function canonicalHop(claims: HopClaims): string {
  const clientIp = canonicalClientIp(claims.clientIp);
  if (!clientIp) throw new Error('Invalid Hop client address');
  return [
    'v1',
    claims.aud,
    claims.method.toUpperCase(),
    claims.pathWithQuery,
    clientIp,
    claims.requestId,
    claims.tsUnixSec,
    claims.nonceHex,
  ].join('\n');
}

/** @description 패딩 없는 HMAC-SHA256 Hop v1 헤더 세트 */
function signHop(claims: HopClaims, key: HopKey): Headers {
  const canonical = canonicalHop(claims);
  return new Headers({
    'X-Request-Id': claims.requestId,
    'X-MyWeb-Client-Ip': canonical.split('\n', 5)[4],
    'X-MyWeb-Hop-Kid': key.kid,
    'X-MyWeb-Hop-Ts': String(claims.tsUnixSec),
    'X-MyWeb-Hop-Nonce': claims.nonceHex,
    'X-MyWeb-Hop-Sig': createHmac('sha256', key.bytes)
      .update(canonical, 'utf8')
      .digest('base64url'),
  });
}

let activeKey: HopKey | undefined;

/** @description 업스트림 호출별 UUIDv4, UTC 초 및 16바이트 난수를 포함한 서명 */
function createHopHeaders(
  aud: HopAudience,
  method: string,
  pathWithQuery: string,
  clientIp: string,
): Headers {
  activeKey ??= readHopKey(process.env);
  return signHop(
    {
      aud,
      method,
      pathWithQuery,
      clientIp,
      requestId: randomUUID(),
      tsUnixSec: Math.floor(Date.now() / 1000),
      nonceHex: randomBytes(16).toString('hex'),
    },
    activeKey,
  );
}

export { canonicalClientIp, canonicalHop, createHopHeaders, resolveClientIp, signHop };
