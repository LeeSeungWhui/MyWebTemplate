/**
 * 파일명: tests/artifact/hopSignature.test.ts
 * 작성자: LSH
 * 갱신일: 2026-12-13
 * 설명: DB 및 리스너 없이 공유 Hop Signature v1 공개 벡터 대조
 */

import { expect, test } from 'vitest';
import { vectors } from '../../../../../docs/contracts/hop-signature-v1-vectors.json';
import { canonicalHop, signHop } from '../../src/server/hopSignature.server.ts';
import { readHopKey } from '../../src/server/originPolicy.server.ts';

const keySet = JSON.stringify(Object.fromEntries(vectors.map(({ kid, secretBase64url }) => [kid, secretBase64url])));

test.each(vectors)('matches the shared canonical input and signature: $name', (vector) => {
  const { aud } = vector.input;
  if (aud !== 'public-api' && aud !== 'bff-session') throw new Error('Unexpected Hop audience');
  const claims = { ...vector.input, aud } as const;
  expect(claims.requestId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(canonicalHop(claims) === vector.canonicalUtf8).toBe(true);

  for (const keyConfig of [
    { MYWEB_INTERNAL_HOP_KEYS_JSON: keySet },
    { MYWEB_INTERNAL_HOP_SECRET: vector.secretBase64url },
  ]) {
    const headers = signHop(claims, readHopKey({ ...keyConfig, MYWEB_INTERNAL_HOP_KID: vector.kid }));
    expect(headers.get('x-myweb-hop-sig') === vector.signature).toBe(true);
    expect(headers.get('x-myweb-client-ip')).toBe(vector.canonicalClientIp);
    expect(headers.get('x-request-id')).toBe(claims.requestId);
    expect(headers.get('x-myweb-hop-kid')).toBe(vector.kid);
    expect(headers.get('x-myweb-hop-ts')).toBe(String(claims.tsUnixSec));
    expect(headers.get('x-myweb-hop-nonce') === claims.nonceHex).toBe(true);
  }
});
