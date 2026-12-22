/** Local HTTPS entrypoint; forward raw paths, never accept an arbitrary upstream. */
import { readFileSync } from 'node:fs';
import { request } from 'node:http';
import { createServer } from 'node:https';

const origin = new URL(process.env.PUBLIC_ORIGIN);
const server = createServer(
  { key: readFileSync('tls.key'), cert: readFileSync('tls.crt') },
  (incoming, outgoing) => {
    if (incoming.headers.host !== origin.host || !incoming.url.startsWith('/')) {
      outgoing.writeHead(400).end();
      return;
    }
    const upstream = request({
      host: '127.0.0.1', port: 4100, path: incoming.url, method: incoming.method,
      headers: { ...incoming.headers, host: origin.host, 'x-forwarded-proto': 'https' },
    }, (response) => {
      outgoing.writeHead(response.statusCode, response.headers);
      response.pipe(outgoing);
    });
    upstream.on('error', () => {
      if (!outgoing.headersSent) outgoing.writeHead(502);
      outgoing.end();
    });
    outgoing.on('close', () => upstream.destroy());
    incoming.pipe(upstream);
  },
);
server.listen(4443, '127.0.0.1');
