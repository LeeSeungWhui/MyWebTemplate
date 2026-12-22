/**
 * 파일명: tests/artifact/tls.mjs
 * 작성자: LSH
 * 갱신일: 2026-12-08
 * 설명: 로컬 전용 TLS 가교와 인증서가 제한된 HTTP 스모크 클라이언트
 */

import { execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { request as plainRequest } from 'node:http';
import { createServer, request } from 'node:https';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import project from '../../../../project.json' with { type: 'json' };

const webOrigin = project.local.core;
const webUrl = new URL(webOrigin);
const webListener = 'http://127.0.0.1:4100';

/** @description 루프백 TLS 및 원본 path를 보존하는 도구 전용 HTTP 가교 */
async function startTls(directory) {
  const keyFile = join(directory, 'tls.key');
  const certFile = join(directory, 'tls.crt');
  execFileSync(
    'openssl',
    [
      'req',
      '-x509',
      '-newkey',
      'rsa:2048',
      '-nodes',
      '-days',
      '1',
      '-subj',
      `/CN=${webUrl.hostname}`,
      '-addext',
      `subjectAltName=DNS:${webUrl.hostname}`,
      '-keyout',
      keyFile,
      '-out',
      certFile,
    ],
    { stdio: 'ignore' },
  );
  const [key, cert] = await Promise.all([readFile(keyFile), readFile(certFile)]);
  const server = createServer({ key, cert }, (incoming, outgoing) => {
    const upstream = plainRequest(
      webListener,
      { path: incoming.url, method: incoming.method, headers: incoming.headers },
      (response) => {
        outgoing.writeHead(response.statusCode, response.headers);
        response.pipe(outgoing);
      },
    );
    upstream.on('error', () => {
      if (!outgoing.headersSent) outgoing.writeHead(502);
      outgoing.end();
    });
    outgoing.on('close', () => upstream.destroy());
    incoming.pipe(upstream);
  });
  server.listen(4443, '127.0.0.1');
  await once(server, 'listening');
  return {
    /** @description 시스템 신뢰나 외부 DNS 변경 없이 이 실행의 인증서만 신뢰 */
    fetch(path, { method = 'GET', headers = {}, body } = {}) {
      return new Promise((resolve, reject) => {
        const probe = request(
          {
            hostname: '127.0.0.1',
            port: 4443,
            servername: webUrl.hostname,
            path,
            method,
            headers: { host: webUrl.host, ...headers },
            ca: cert,
            signal: AbortSignal.timeout(10_000),
          },
          (response) => {
            const outgoing = new Headers();
            for (let index = 0; index < response.rawHeaders.length; index += 2)
              outgoing.append(response.rawHeaders[index], response.rawHeaders[index + 1]);
            const hasBody = ![204, 205, 304].includes(response.statusCode) && method !== 'HEAD';
            resolve(
              new Response(hasBody ? Readable.toWeb(response) : null, {
                status: response.statusCode,
                headers: outgoing,
              }),
            );
            if (!hasBody) response.resume();
          },
        );
        probe.on('error', reject);
        probe.end(body);
      });
    },
    /** @description QA TLS가 연 테스트 소켓만 정리 */
    async close() {
      const closed = once(server, 'close');
      server.close();
      server.closeAllConnections();
      await closed;
    },
  };
}

export { startTls, webListener, webOrigin };
