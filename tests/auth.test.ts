import { randomBytes } from 'node:crypto';
import { IncomingMessage, ServerResponse } from 'node:http';
import { Duplex } from 'node:stream';
import { gunzipSync } from 'node:zlib';
import express, { type Express } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/app';
import { gzipCompression } from '../server/compression';
import {
  BoundedMemoryUserStore,
  SESSION_COOKIE_NAME,
  UpstashRestUserStore,
  createSessionToken,
  hashPassword,
  resolveSessionSecret,
  seedDemoUserFromEnv,
  verifyPassword,
  verifySessionToken,
} from '../server/auth';
import { BoundedMemoryRateLimitStore } from '../server/rateLimiter';
import { validateExternalHttpsUrl } from '../server/urlValidation';
import { getWorkspaceKey } from '../src/lib/storage';

// Synthetic ephemeral values generated at test runtime (zero hardcoded secrets)
const TEST_SECRET = randomBytes(32).toString('hex');
const TEST_PASSWORD = `Tmp_${randomBytes(10).toString('hex')}!`;
const OTHER_PASSWORD = `Alt_${randomBytes(10).toString('hex')}!`;

class InMemorySocket extends Duplex {
  remoteAddress: string;
  encrypted = false;

  constructor(remoteAddress = '127.0.0.1') {
    super();
    this.remoteAddress = remoteAddress;
  }

  _read(): void {}

  _write(_chunk: Buffer | string, _encoding: BufferEncoding, callback: (error?: Error | null) => void): void {
    callback();
  }
}

interface DispatchedResponse {
  status: number;
  headers: Record<string, string | string[] | number | undefined>;
  raw: Buffer;
  text: string;
  json<T = Record<string, unknown>>(): T;
}

function toBuffer(chunk: unknown, encoding?: BufferEncoding): Buffer {
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk);
  return Buffer.from(String(chunk), encoding ?? 'utf8');
}

async function dispatch(
  app: Express,
  method: string,
  url: string,
  options: {
    body?: unknown;
    headers?: Record<string, string>;
    remoteAddress?: string;
  } = {}
): Promise<DispatchedResponse> {
  const socket = new InMemorySocket(options.remoteAddress ?? '127.0.0.1');
  const req = new IncomingMessage(socket as unknown as import('node:net').Socket);
  req.method = method;
  req.url = url;
  req.headers = {
    host: 'localhost:8080',
    ...options.headers,
  };

  let payloadBuffer: Buffer | null = null;
  if (options.body !== undefined) {
    payloadBuffer = Buffer.from(JSON.stringify(options.body), 'utf8');
    if (!req.headers['content-type']) req.headers['content-type'] = 'application/json';
    req.headers['content-length'] = String(payloadBuffer.byteLength);
  }

  const res = new ServerResponse(req);
  const bodyChunks: Buffer[] = [];

  const done = new Promise<DispatchedResponse>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      const raw = Buffer.concat(bodyChunks);
      const headers = res.getHeaders();
      const decoded =
        headers['content-encoding'] === 'gzip' ? gunzipSync(raw) : raw;
      const text = decoded.toString('utf8');
      resolve({
        status: res.statusCode,
        headers,
        raw,
        text,
        json<T = Record<string, unknown>>() {
          return JSON.parse(text) as T;
        },
      });
    };

    res.write = ((
      chunk: unknown,
      encodingOrCb?: BufferEncoding | ((error: Error | null | undefined) => void),
      cb?: (error: Error | null | undefined) => void
    ) => {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      if (chunk !== undefined && chunk !== null && typeof chunk !== 'function') {
        bodyChunks.push(toBuffer(chunk, encoding));
      }
      const callback = typeof encodingOrCb === 'function' ? encodingOrCb : cb;
      if (callback) callback(null);
      return true;
    }) as typeof res.write;

    res.end = ((
      chunkOrCb?: unknown,
      encodingOrCb?: BufferEncoding | (() => void),
      cb?: () => void
    ) => {
      const encoding = typeof encodingOrCb === 'string' ? encodingOrCb : undefined;
      if (chunkOrCb !== undefined && chunkOrCb !== null && typeof chunkOrCb !== 'function') {
        bodyChunks.push(toBuffer(chunkOrCb, encoding));
      }
      const callback =
        typeof chunkOrCb === 'function'
          ? (chunkOrCb as () => void)
          : typeof encodingOrCb === 'function'
            ? encodingOrCb
            : cb;
      finish();
      callback?.();
      return res;
    }) as typeof res.end;
  });

  app(req, res);
  if (payloadBuffer) req.push(payloadBuffer);
  req.push(null);

  return done;
}

function extractCookiePair(res: DispatchedResponse): string {
  const header = res.headers['set-cookie'];
  const first = Array.isArray(header) ? header[0] : String(header ?? '');
  return first.split(';')[0] ?? '';
}

function makeTestApp(overrides: Parameters<typeof createApp>[0] = {}) {
  return createApp({
    rateLimitStore: new BoundedMemoryRateLimitStore({ maxEntries: 50, cleanupIntervalMs: 0 }),
    userStore: new BoundedMemoryUserStore(50),
    sessionSecret: TEST_SECRET,
    isProduction: false,
    ...overrides,
  });
}

describe('auth & security hardening', () => {
  it('hashes passwords asynchronously with unique random scrypt salts and verifies with timingSafeEqual', async () => {
    const h1 = await hashPassword(TEST_PASSWORD);
    const h2 = await hashPassword(TEST_PASSWORD);

    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt$')).toBe(true);
    expect(await verifyPassword(TEST_PASSWORD, h1)).toBe(true);
    expect(await verifyPassword(TEST_PASSWORD, h2)).toBe(true);
    expect(await verifyPassword(OTHER_PASSWORD, h1)).toBe(false);
    expect(await verifyPassword(TEST_PASSWORD, 'invalid-hash')).toBe(false);
  });

  it('requires strong SESSION_SECRET in production and uses CSPRNG ephemeral secret in dev/test', () => {
    expect(() => resolveSessionSecret({ NODE_ENV: 'production' })).toThrow(/32 characters/);
    expect(() =>
      resolveSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: 'too-short' })
    ).toThrow(/32 characters/);

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const ephemeral = resolveSessionSecret({ NODE_ENV: 'test' });
    warnSpy.mockRestore();
    expect(ephemeral.byteLength).toBe(32);

    const strong = resolveSessionSecret({ NODE_ENV: 'production', SESSION_SECRET: TEST_SECRET });
    expect(strong.toString('utf8')).toBe(TEST_SECRET);
  });

  it('signs and verifies stateless HMAC-SHA256 session tokens and rejects tampering/expiry', () => {
    const secret = Buffer.from(TEST_SECRET, 'utf8');
    const now = 1_700_000_000_000;
    const { token } = createSessionToken(
      { id: 'usr_1', email: 'alice@example.test', name: 'Alice' },
      secret,
      now
    );

    const verified = verifySessionToken(token, secret, now + 1000);
    expect(verified?.sub).toBe('usr_1');
    expect(verified?.email).toBe('alice@example.test');

    // Tampered signature rejected
    expect(verifySessionToken(`${token}x`, secret, now + 1000)).toBeNull();
    // Different secret rejected
    expect(verifySessionToken(token, randomBytes(32), now + 1000)).toBeNull();
    // Expired token rejected
    expect(verifySessionToken(token, secret, now + 25 * 60 * 60 * 1000)).toBeNull();
  });

  it('rejects non-HTTPS, loopback, private IP literal, and internal SSRF Redis URLs', () => {
    expect(validateExternalHttpsUrl('https://my-cache.upstash.io').hostname).toBe(
      'my-cache.upstash.io'
    );
    expect(() => validateExternalHttpsUrl('http://my-cache.upstash.io')).toThrow(/https/);
    expect(() => validateExternalHttpsUrl('https://127.0.0.1')).toThrow(/IP literals/);
    expect(() => validateExternalHttpsUrl('https://[::1]')).toThrow(/IP literals/);
    expect(() => validateExternalHttpsUrl('https://169.254.169.254')).toThrow(/IP literals/);
    expect(() => validateExternalHttpsUrl('https://10.0.0.5')).toThrow(/IP literals/);
    expect(() => validateExternalHttpsUrl('https://localhost')).toThrow(/loopback/);
    expect(() => validateExternalHttpsUrl('https://redis.internal')).toThrow(/internal/);
    expect(() => validateExternalHttpsUrl('https://user:pass@my-cache.upstash.io')).toThrow(
      /credentials/
    );
    expect(
      () => new UpstashRestUserStore({ url: 'http://127.0.0.1:8080', token: 'tok' })
    ).toThrow();
  });

  it('seeds optional evaluator account ONLY when DEMO_USER_EMAIL and DEMO_USER_PASSWORD are set', async () => {
    const emptyStore = new BoundedMemoryUserStore(10);
    expect(await seedDemoUserFromEnv(emptyStore, {})).toBe(false);

    const seededStore = new BoundedMemoryUserStore(10);
    const didSeed = await seedDemoUserFromEnv(seededStore, {
      DEMO_USER_EMAIL: 'eval@example.test',
      DEMO_USER_PASSWORD: TEST_PASSWORD,
      DEMO_USER_NAME: 'Evaluator',
    });
    expect(didSeed).toBe(true);
    const user = await seededStore.findByEmail('eval@example.test');
    expect(user?.name).toBe('Evaluator');
    expect(user?.passwordHash.startsWith('scrypt$')).toBe(true);
    expect(user?.passwordHash).not.toContain(TEST_PASSWORD);
  });

  it('handles register, duplicate 409, login 401 generic errors, HttpOnly cookies, me, and logout jti revocation', async () => {
    const app = makeTestApp({ isProduction: true });

    const reg = await dispatch(app, 'POST', '/api/auth/register', {
      body: { email: 'alice@example.test', password: TEST_PASSWORD, name: 'Alice' },
    });
    expect(reg.status).toBe(201);
    const setCookie = String(reg.headers['set-cookie']);
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
    expect(setCookie).toContain('Secure');
    expect(reg.headers['strict-transport-security']).toContain('max-age=');
    expect(reg.headers['content-security-policy']).toContain("default-src 'self'");

    const cookie = extractCookiePair(reg);

    // Duplicate registration -> 409
    const dup = await dispatch(app, 'POST', '/api/auth/register', {
      body: { email: 'ALICE@example.test', password: TEST_PASSWORD },
    });
    expect(dup.status).toBe(409);

    // Wrong password & unknown email return identical generic 401 message
    const badPw = await dispatch(app, 'POST', '/api/auth/login', {
      body: { email: 'alice@example.test', password: OTHER_PASSWORD },
    });
    const unknownEmail = await dispatch(app, 'POST', '/api/auth/login', {
      body: { email: 'nobody@example.test', password: OTHER_PASSWORD },
    });
    expect(badPw.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(badPw.json<{ error: string }>().error).toBe(
      unknownEmail.json<{ error: string }>().error
    );

    // Non-throwing /api/auth/session returns 200 authenticated:false unauthenticated, true authenticated
    const anonSession = await dispatch(app, 'GET', '/api/auth/session');
    expect(anonSession.status).toBe(200);
    expect(anonSession.json<{ authenticated: boolean; user: unknown }>().authenticated).toBe(false);

    // Authenticated /api/auth/me and /api/auth/session work
    const me = await dispatch(app, 'GET', '/api/auth/me', { headers: { cookie } });
    expect(me.status).toBe(200);
    expect(me.json<{ user: { email: string } }>().user.email).toBe('alice@example.test');

    const authSession = await dispatch(app, 'GET', '/api/auth/session', { headers: { cookie } });
    expect(authSession.status).toBe(200);
    expect(authSession.json<{ authenticated: boolean }>().authenticated).toBe(true);

    // Logout revokes jti immediately so old cookie is rejected
    const out = await dispatch(app, 'POST', '/api/auth/logout', { headers: { cookie } });
    expect(out.status).toBe(200);
    expect(String(out.headers['set-cookie'])).toContain('Max-Age=0');

    const afterLogout = await dispatch(app, 'GET', '/api/auth/me', { headers: { cookie } });
    expect(afterLogout.status).toBe(401);
  });

  it('blocks unauthenticated access to all AI endpoints with 401', async () => {
    const app = makeTestApp();
    for (const route of ['/api/analyze', '/api/ask', '/api/challenge', '/api/plan']) {
      const res = await dispatch(app, 'POST', route, { body: {} });
      expect(res.status).toBe(401);
    }
  });

  it('enforces CSRF Origin/Referer checks and strict allowlisted CORS', async () => {
    const app = makeTestApp({ allowedOrigins: ['https://trusted.example.com'] });

    const crossOrigin = await dispatch(app, 'POST', '/api/auth/login', {
      headers: { origin: 'https://evil.example.net' },
      body: { email: 'a@example.test', password: TEST_PASSWORD },
    });
    expect(crossOrigin.status).toBe(403);
    expect(crossOrigin.headers['access-control-allow-origin']).toBeUndefined();

    const crossSiteFetch = await dispatch(app, 'POST', '/api/auth/logout', {
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(crossSiteFetch.status).toBe(403);

    const allowedOrigin = await dispatch(app, 'POST', '/api/auth/logout', {
      headers: { origin: 'https://trusted.example.com' },
    });
    expect(allowedOrigin.status).toBe(200);
    expect(allowedOrigin.headers['access-control-allow-origin']).toBe(
      'https://trusted.example.com'
    );
    expect(allowedOrigin.headers['access-control-allow-credentials']).toBe('true');

    const sameOrigin = await dispatch(app, 'POST', '/api/auth/logout', {
      headers: { origin: 'http://localhost:8080' },
    });
    expect(sameOrigin.status).toBe(200);
  });

  it('rate-limits brute-force login attempts with 429 and Retry-After', async () => {
    const app = makeTestApp({ authRateLimitMaxRequests: 2, authRateLimitWindowMs: 60_000 });

    const r1 = await dispatch(app, 'POST', '/api/auth/login', {
      body: { email: 'target@example.test', password: OTHER_PASSWORD },
    });
    const r2 = await dispatch(app, 'POST', '/api/auth/login', {
      body: { email: 'target@example.test', password: OTHER_PASSWORD },
    });
    const r3 = await dispatch(app, 'POST', '/api/auth/login', {
      body: { email: 'target@example.test', password: OTHER_PASSWORD },
    });

    expect(r1.status).toBe(401);
    expect(r2.status).toBe(401);
    expect(r3.status).toBe(429);
    expect(Number(r3.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });

  it('isolates IndexedDB workspace keys strictly per authenticated user ID', () => {
    const k1 = getWorkspaceKey('usr_alpha123');
    const k2 = getWorkspaceKey('usr_beta456');
    expect(k1).not.toBe(k2);
    expect(k1).toBe('workspace:usr_alpha123');
    expect(() => getWorkspaceKey('   ')).toThrow();
    expect(() => getWorkspaceKey('///')).toThrow();
  });

  it('compresses JSON responses >= 1 KB with gzip when Accept-Encoding allows it', async () => {
    const gzApp = express();
    gzApp.use(gzipCompression());
    gzApp.get('/large', (_req, res) => {
      res.json({ data: 'x'.repeat(2048) });
    });
    const res = await dispatch(gzApp, 'GET', '/large', {
      headers: { 'accept-encoding': 'gzip' },
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-encoding']).toBe('gzip');
    expect(res.raw.byteLength).toBeLessThan(200);
    expect(res.json<{ data: string }>().data.length).toBe(2048);
  });
});
