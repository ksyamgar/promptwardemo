import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { validateExternalHttpsUrl } from './urlValidation';

export const SESSION_COOKIE_NAME = 'darpan_session';
export const SESSION_MAX_AGE_SEC = 24 * 60 * 60; // 24 hours
export const SESSION_MAX_AGE_MS = SESSION_MAX_AGE_SEC * 1000;

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;
const SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1 } as const;

export interface PublicUser {
  id: string;
  email: string;
  name: string;
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
  createdAt: string;
}

export interface SessionPayload {
  sub: string;
  email: string;
  name: string;
  iat: number;
  exp: number;
  jti: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
      sessionJti?: string;
      sessionExpMs?: number;
    }
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
  };
}

/**
 * Hashes a password with scrypt + unique random 16-byte salt.
 * Output format: `scrypt$<saltHex>$<derivedKeyHex>`.
 */
export function hashPassword(password: string): string {
  const salt = randomBytes(SCRYPT_SALT_BYTES);
  const derived = scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/**
 * Constant-time scrypt password verification using crypto.timingSafeEqual.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, saltHex, keyHex] = parts;
  if (!saltHex || !keyHex) return false;

  try {
    const salt = Buffer.from(saltHex, 'hex');
    const expected = Buffer.from(keyHex, 'hex');
    if (salt.length !== SCRYPT_SALT_BYTES || expected.length !== SCRYPT_KEY_LENGTH) {
      return false;
    }
    const actual = scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_OPTIONS);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

// Precomputed dummy hash to equalize timing when login email does not exist
const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(24).toString('hex'));

export function verifyAgainstDummy(password: string): void {
  verifyPassword(password, DUMMY_PASSWORD_HASH);
}

/**
 * Resolves the HMAC session signing secret from env.
 * In production, fails fast unless SESSION_SECRET is >= 32 chars.
 * In non-production dev/test, generates a CSPRNG ephemeral secret (never hardcoded).
 */
export function resolveSessionSecret(
  env: NodeJS.ProcessEnv = process.env,
  explicitSecret?: string
): Buffer {
  const raw = (explicitSecret ?? env.SESSION_SECRET ?? '').trim();
  const isProd = env.NODE_ENV === 'production';

  if (raw.length >= 32) {
    return Buffer.from(raw, 'utf8');
  }

  if (isProd) {
    throw new Error(
      'SESSION_SECRET must be set to at least 32 characters in production.'
    );
  }

  if (raw.length > 0) {
    console.warn(
      '[auth] SESSION_SECRET is shorter than 32 characters; using an ephemeral CSPRNG secret for this non-production process.'
    );
  } else {
    console.warn(
      '[auth] SESSION_SECRET is not set; generated an ephemeral CSPRNG secret for this non-production process.'
    );
  }
  return randomBytes(32);
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64url');
}

function signTokenPayload(encodedPayload: string, secret: Buffer): Buffer {
  return createHmac('sha256', secret).update(encodedPayload).digest();
}

export function createSessionToken(
  user: PublicUser,
  secret: Buffer,
  nowMs = Date.now()
): { token: string; payload: SessionPayload } {
  const iat = Math.floor(nowMs / 1000);
  const exp = iat + SESSION_MAX_AGE_SEC;
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    name: user.name,
    iat,
    exp,
    jti: randomBytes(16).toString('hex'),
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const signature = toBase64Url(signTokenPayload(encodedPayload, secret));
  return { token: `${encodedPayload}.${signature}`, payload };
}

export function verifySessionToken(
  token: string,
  secret: Buffer,
  nowMs = Date.now()
): SessionPayload | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0 || dotIdx === token.length - 1) return null;
  if (token.indexOf('.', dotIdx + 1) !== -1) return null;

  const encodedPayload = token.slice(0, dotIdx);
  const encodedSig = token.slice(dotIdx + 1);

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(encodedSig, 'base64url');
  } catch {
    return null;
  }

  const expectedSig = signTokenPayload(encodedPayload, secret);
  if (providedSig.length !== expectedSig.length) return null;
  if (!timingSafeEqual(providedSig, expectedSig)) return null;

  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (typeof decoded !== 'object' || decoded === null) return null;
  const obj = decoded as Record<string, unknown>;
  if (
    typeof obj.sub !== 'string' ||
    typeof obj.email !== 'string' ||
    typeof obj.name !== 'string' ||
    typeof obj.iat !== 'number' ||
    typeof obj.exp !== 'number' ||
    typeof obj.jti !== 'string'
  ) {
    return null;
  }

  const nowSec = Math.floor(nowMs / 1000);
  if (obj.exp <= nowSec || obj.iat > nowSec + 60) return null;

  return {
    sub: obj.sub,
    email: obj.email,
    name: obj.name,
    iat: obj.iat,
    exp: obj.exp,
    jti: obj.jti,
  };
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const rawVal = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(rawVal);
    } catch {
      out[key] = rawVal;
    }
  }
  return out;
}

export function buildSessionCookieHeader(
  token: string,
  options: { secure: boolean; maxAgeSec?: number }
): string {
  const maxAge = options.maxAgeSec ?? SESSION_MAX_AGE_SEC;
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

export function buildClearSessionCookieHeader(options: { secure: boolean }): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
  ];
  if (options.secure) parts.push('Secure');
  return parts.join('; ');
}

/**
 * Bounded TTL store of revoked session JTIs so logout revokes stateless cookies
 * immediately without unbounded memory growth.
 */
export class BoundedRevocationList {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, number>();

  constructor(maxEntries = 2000) {
    this.maxEntries = Math.max(10, Math.floor(maxEntries));
  }

  get size(): number {
    return this.entries.size;
  }

  revoke(jti: string, expiresAtMs: number, nowMs = Date.now()): void {
    if (!jti || expiresAtMs <= nowMs) return;
    if (this.entries.has(jti)) {
      this.entries.delete(jti);
    } else if (this.entries.size >= this.maxEntries) {
      this.prune(nowMs);
      while (this.entries.size >= this.maxEntries) {
        const oldestKey = this.entries.keys().next().value;
        if (oldestKey === undefined) break;
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(jti, expiresAtMs);
  }

  isRevoked(jti: string, nowMs = Date.now()): boolean {
    const exp = this.entries.get(jti);
    if (exp === undefined) return false;
    if (exp <= nowMs) {
      this.entries.delete(jti);
      return false;
    }
    return true;
  }

  prune(nowMs = Date.now()): number {
    let removed = 0;
    for (const [k, exp] of this.entries) {
      if (exp <= nowMs) {
        this.entries.delete(k);
        removed++;
      }
    }
    return removed;
  }
}

export class UserStoreFullError extends Error {
  constructor() {
    super('User registration capacity reached. Please try again later.');
    this.name = 'UserStoreFullError';
  }
}

export interface UserStore {
  readonly name: string;
  findByEmail(email: string): Promise<StoredUser | null>;
  create(user: { email: string; name: string; passwordHash: string }): Promise<StoredUser | null>;
  isRevoked?(jti: string): Promise<boolean>;
  revokeSession?(jti: string, expiresAtMs: number): Promise<void>;
}

/**
 * Single-instance bounded in-memory user store.
 * Returns null from `create` on duplicate email, and throws `UserStoreFullError`
 * when reaching `maxEntries` (never silently evicts registered accounts).
 */
export class BoundedMemoryUserStore implements UserStore {
  readonly name = 'bounded-memory';
  private readonly maxEntries: number;
  private readonly usersByEmail = new Map<string, StoredUser>();
  private readonly revocations = new BoundedRevocationList(2000);

  constructor(maxEntries = 1000) {
    this.maxEntries = Math.max(1, Math.floor(maxEntries));
  }

  async findByEmail(email: string): Promise<StoredUser | null> {
    return this.usersByEmail.get(normalizeEmail(email)) ?? null;
  }

  async create(input: {
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<StoredUser | null> {
    const email = normalizeEmail(input.email);
    if (this.usersByEmail.has(email)) return null;
    if (this.usersByEmail.size >= this.maxEntries) {
      throw new UserStoreFullError();
    }
    const user: StoredUser = {
      id: `usr_${randomBytes(12).toString('hex')}`,
      email,
      name: input.name.trim() || email.split('@')[0] || 'User',
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString(),
    };
    this.usersByEmail.set(email, user);
    return user;
  }

  async isRevoked(jti: string): Promise<boolean> {
    return this.revocations.isRevoked(jti);
  }

  async revokeSession(jti: string, expiresAtMs: number): Promise<void> {
    this.revocations.revoke(jti, expiresAtMs);
  }
}

interface UpstashResultItem {
  result?: unknown;
  error?: string;
}

export interface UpstashRestUserStoreOptions {
  url: string;
  token: string;
  keyPrefix?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Optional distributed user & revocation store backed by Upstash Redis REST.
 * Strictly validates HTTPS external URLs (blocks SSRF) and bounds outbound latency.
 */
export class UpstashRestUserStore implements UserStore {
  readonly name = 'upstash-rest';
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly keyPrefix: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;

  constructor(options: UpstashRestUserStoreOptions) {
    const validated = validateExternalHttpsUrl(options.url, 'RATE_LIMIT_REDIS_URL');
    const trimmedToken = options.token.trim();
    if (!trimmedToken) {
      throw new Error('RATE_LIMIT_REDIS_TOKEN must be non-empty.');
    }
    this.baseUrl = validated.toString().replace(/\/+$/, '');
    this.token = trimmedToken;
    this.keyPrefix = options.keyPrefix?.trim() || 'darpan:auth';
    this.timeoutMs = Math.max(250, Math.min(2000, Math.floor(options.timeoutMs ?? 2000)));
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
  }

  private async pipeline(commands: string[][]): Promise<UpstashResultItem[]> {
    const response = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(this.timeoutMs),
    });

    if (!response.ok) {
      throw new Error(`Upstash REST returned HTTP ${response.status}`);
    }
    const body = (await response.json()) as unknown;
    if (!Array.isArray(body)) {
      throw new Error('Upstash REST returned invalid payload.');
    }
    return body as UpstashResultItem[];
  }

  private userKey(email: string): string {
    return `${this.keyPrefix}:user:${normalizeEmail(email)}`;
  }

  private revokeKey(jti: string): string {
    return `${this.keyPrefix}:revoked:${jti}`;
  }

  async findByEmail(email: string): Promise<StoredUser | null> {
    const [entry] = await this.pipeline([['GET', this.userKey(email)]]);
    if (entry?.error) throw new Error('User store lookup failed.');
    if (typeof entry?.result !== 'string') return null;
    try {
      const parsed = JSON.parse(entry.result) as StoredUser;
      if (!parsed.id || !parsed.email || !parsed.passwordHash) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  async create(input: {
    email: string;
    name: string;
    passwordHash: string;
  }): Promise<StoredUser | null> {
    const email = normalizeEmail(input.email);
    const user: StoredUser = {
      id: `usr_${randomBytes(12).toString('hex')}`,
      email,
      name: input.name.trim() || email.split('@')[0] || 'User',
      passwordHash: input.passwordHash,
      createdAt: new Date().toISOString(),
    };
    const [entry] = await this.pipeline([
      ['SET', this.userKey(email), JSON.stringify(user), 'NX'],
    ]);
    if (entry?.error) throw new Error('User store write failed.');
    return entry?.result === 'OK' ? user : null;
  }

  async isRevoked(jti: string): Promise<boolean> {
    const [entry] = await this.pipeline([['EXISTS', this.revokeKey(jti)]]);
    if (entry?.error) throw new Error('Session revocation check failed.');
    return Number(entry?.result) === 1;
  }

  async revokeSession(jti: string, expiresAtMs: number): Promise<void> {
    const ttlMs = Math.max(1000, Math.floor(expiresAtMs - Date.now()));
    await this.pipeline([['SET', this.revokeKey(jti), '1', 'PX', String(ttlMs)]]);
  }
}

export function createUserStoreFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  maxEntries = 1000
): UserStore {
  const redisUrl = (env.RATE_LIMIT_REDIS_URL || '').trim();
  const redisToken = (env.RATE_LIMIT_REDIS_TOKEN || '').trim();

  if (redisUrl && redisToken) {
    // Strictly throws on invalid/SSRF URL instead of silently accepting http/loopback
    return new UpstashRestUserStore({
      url: redisUrl,
      token: redisToken,
    });
  }

  return new BoundedMemoryUserStore(maxEntries);
}

/**
 * Seeds an optional evaluator account ONLY when both DEMO_USER_EMAIL and
 * DEMO_USER_PASSWORD are supplied via environment variables (zero hardcoded creds).
 */
export async function seedDemoUserFromEnv(
  store: UserStore,
  env: NodeJS.ProcessEnv = process.env
): Promise<boolean> {
  const email = (env.DEMO_USER_EMAIL || '').trim();
  const password = env.DEMO_USER_PASSWORD || '';
  if (!email || password.length < 8) return false;

  try {
    const existing = await store.findByEmail(email);
    if (existing) return false;
    await store.create({
      email,
      name: (env.DEMO_USER_NAME || 'Evaluator').trim().slice(0, 80) || 'Evaluator',
      passwordHash: hashPassword(password),
    });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown error';
    console.warn(`[auth] Failed to seed optional evaluator account (${msg}).`);
    return false;
  }
}

export function parseAllowedOrigins(raw: string | undefined): Set<string> {
  const set = new Set<string>();
  if (!raw) return set;
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        set.add(parsed.origin);
      }
    } catch {
      // Ignore malformed entries
    }
  }
  return set;
}

function getRequestOrigin(req: Request): string | null {
  const host = req.get('host');
  if (!host) return null;
  const proto = req.protocol === 'https' ? 'https' : 'http';
  return `${proto}://${host}`.toLowerCase();
}

function extractOriginHeader(value: string | undefined): string | null {
  if (!value) return null;
  if (value === 'null') return 'null';
  try {
    return new URL(value).origin.toLowerCase();
  } catch {
    return 'invalid';
  }
}

/**
 * Strict CORS middleware: only reflects explicitly allowlisted origins (never `*` with credentials).
 */
export function createCorsMiddleware(allowedOrigins: Set<string>) {
  const normalized = new Set(Array.from(allowedOrigins, (o) => o.toLowerCase()));
  return (req: Request, res: Response, next: NextFunction): void => {
    const originHeader = req.get('origin');
    if (originHeader) {
      const origin = originHeader.toLowerCase();
      if (normalized.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
        res.setHeader('Vary', 'Origin');
      }
    }

    if (req.method === 'OPTIONS') {
      if (originHeader && normalized.has(originHeader.toLowerCase())) {
        res.status(204).end();
      } else {
        res.status(403).json({ error: 'Origin not allowed.' });
      }
      return;
    }

    next();
  };
}

/**
 * CSRF protection for state-changing routes: verifies `Origin` (or `Referer`)
 * matches same-origin or an explicitly configured origin in `ALLOWED_ORIGINS`.
 */
export function createCsrfMiddleware(allowedOrigins: Set<string>) {
  const normalized = new Set(Array.from(allowedOrigins, (o) => o.toLowerCase()));
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (safeMethods.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const fetchSite = req.get('sec-fetch-site')?.toLowerCase();
    const origin = extractOriginHeader(req.get('origin'));
    const refererOrigin = extractOriginHeader(req.get('referer'));
    const candidate = origin ?? refererOrigin;

    if (!candidate) {
      if (fetchSite === 'cross-site') {
        res.status(403).json({ error: 'Cross-site request blocked.', code: 'CSRF_BLOCKED' });
        return;
      }
      next();
      return;
    }

    const sameOrigin = getRequestOrigin(req);
    if (candidate === sameOrigin || normalized.has(candidate)) {
      next();
      return;
    }

    res.status(403).json({ error: 'Cross-site request blocked.', code: 'CSRF_BLOCKED' });
  };
}

/**
 * Middleware requiring a valid, unexpired, non-revoked signed session cookie.
 */
export function createRequireAuthMiddleware(params: {
  sessionSecret: Buffer;
  userStore: UserStore;
  localRevocations: BoundedRevocationList;
}) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const cookies = parseCookieHeader(req.headers.cookie);
      const rawToken = cookies[SESSION_COOKIE_NAME];
      if (!rawToken) {
        res.status(401).json({ error: 'Authentication required. Please sign in.', code: 'AUTH_REQUIRED' });
        return;
      }

      const payload = verifySessionToken(rawToken, params.sessionSecret);
      if (!payload) {
        res.status(401).json({ error: 'Session expired or invalid. Please sign in again.', code: 'SESSION_INVALID' });
        return;
      }

      if (params.localRevocations.isRevoked(payload.jti)) {
        res.status(401).json({ error: 'Session has been signed out.', code: 'SESSION_REVOKED' });
        return;
      }

      if (params.userStore.isRevoked) {
        let storeRevoked = false;
        try {
          storeRevoked = await params.userStore.isRevoked(payload.jti);
        } catch {
          console.warn('[auth] Distributed revocation check failed; relying on local revocation state.');
        }
        if (storeRevoked) {
          res.status(401).json({ error: 'Session has been signed out.', code: 'SESSION_REVOKED' });
          return;
        }
      }

      req.user = {
        id: payload.sub,
        email: payload.email,
        name: payload.name,
      };
      req.sessionJti = payload.jti;
      req.sessionExpMs = payload.exp * 1000;
      next();
    } catch (err) {
      next(err);
    }
  };
}
