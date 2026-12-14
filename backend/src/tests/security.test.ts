import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Socket } from 'node:net';
import { createApp } from '../app';

interface MockResponse {
  status: number;
  headers: http.OutgoingHttpHeaders;
  body: unknown;
}

function invokeApp(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  headers: Record<string, string> = {},
  payload?: unknown
): Promise<MockResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = url;
    req.headers = { host: 'localhost', ...headers };

    if (payload !== undefined) {
      const raw = Buffer.from(JSON.stringify(payload), 'utf8');
      req.headers['content-type'] = 'application/json';
      req.headers['content-length'] = String(raw.length);
      req.push(raw);
    }
    req.push(null);

    const res = new http.ServerResponse(req);
    const chunks: Buffer[] = [];

    const origWrite = res.write.bind(res);
    res.write = ((chunk: unknown, encoding?: unknown, cb?: unknown) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      return origWrite(chunk as string, encoding as BufferEncoding, cb as () => void);
    }) as typeof res.write;

    const origEnd = res.end.bind(res);
    res.end = ((chunk?: unknown, encoding?: unknown, cb?: unknown) => {
      if (chunk && typeof chunk !== 'function') {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let parsed: unknown = rawBody;
      try {
        parsed = rawBody ? JSON.parse(rawBody) : null;
      } catch {
        // leave as string
      }
      resolve({
        status: res.statusCode,
        headers: res.getHeaders(),
        body: parsed,
      });
      return origEnd(chunk as string, encoding as BufferEncoding, cb as () => void);
    }) as typeof res.end;

    res.on('error', reject);
    app(req, res);
  });
}

describe('API security and middleware', () => {
  const app = createApp();

  it('serves /api/v1/health with security headers', async () => {
    const res = await invokeApp(app, 'GET', '/api/v1/health');
    assert.equal(res.status, 200);
    assert.equal((res.body as { status: string }).status, 'ok');
    assert.equal(res.headers['x-powered-by'], undefined);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['x-request-id']);
    assert.ok(res.headers['x-ratelimit-limit']);
  });

  it('rejects unauthenticated requests to protected routes with 401 and pre-auth IP rate-limit headers', async () => {
    const res = await invokeApp(app, 'GET', '/api/v1/verses');
    assert.equal(res.status, 401);
    assert.equal((res.body as { error: { code: string } }).error.code, 'UNAUTHORIZED');
    assert.ok(res.headers['x-ratelimit-limit']);
    assert.ok(res.headers['x-ratelimit-remaining']);
  });

  it('rejects malformed Bearer tokens with 401', async () => {
    const res = await invokeApp(app, 'GET', '/api/v1/stats', {
      authorization: 'Bearer ',
    });
    assert.equal(res.status, 401);
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await invokeApp(app, 'GET', '/unknown-route');
    assert.equal(res.status, 404);
    assert.equal((res.body as { error: { code: string } }).error.code, 'NOT_FOUND');
  });
});
