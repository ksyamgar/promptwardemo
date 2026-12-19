import type { NextFunction, Request, Response } from 'express';
import { validateExternalHttpsUrl } from './urlValidation';

export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAtMs: number;
  retryAfterSec: number;
}

/**
 * Storage contract for sliding- or fixed-window API rate limiters.
 * Implementations must return a decision without throwing for normal limit hits.
 */
export interface RateLimitStore {
  readonly name: string;
  check(key: string, limit: number, windowMs: number, nowMs?: number): Promise<RateLimitDecision>;
  dispose?(): void;
}

interface MemoryBucket {
  timestamps: number[];
  expiresAtMs: number;
}

export interface BoundedMemoryRateLimitStoreOptions {
  maxEntries?: number;
  cleanupIntervalMs?: number;
}

/**
 * Default single-instance rate limit store with:
 *  - strict `maxEntries` cap using LRU eviction (via JS Map insertion order)
 *  - automatic TTL pruning (both periodic unref'd sweep and lazy eviction on cap)
 */
export class BoundedMemoryRateLimitStore implements RateLimitStore {
  readonly name = 'bounded-memory';
  private readonly maxEntries: number;
  private readonly cleanupIntervalMs: number;
  private readonly buckets = new Map<string, MemoryBucket>();
  private lastCleanupMs = Date.now();
  private timer: NodeJS.Timeout | null = null;

  constructor(options: BoundedMemoryRateLimitStoreOptions = {}) {
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 1000));
    this.cleanupIntervalMs = Math.max(0, Math.floor(options.cleanupIntervalMs ?? 60_000));

    if (this.cleanupIntervalMs > 0) {
      this.timer = setInterval(() => {
        this.prune(Date.now());
      }, this.cleanupIntervalMs);
      // Do not prevent clean Node process shutdown or test exit
      this.timer.unref?.();
    }
  }

  get size(): number {
    return this.buckets.size;
  }

  clear(): void {
    this.buckets.clear();
  }

  /**
   * Removes buckets whose TTL has expired. Returns the number of evicted keys.
   */
  prune(nowMs = Date.now()): number {
    let removed = 0;
    for (const [key, entry] of this.buckets) {
      if (entry.expiresAtMs <= nowMs) {
        this.buckets.delete(key);
        removed++;
      }
    }
    this.lastCleanupMs = nowMs;
    return removed;
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async check(
    rawKey: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now()
  ): Promise<RateLimitDecision> {
    const key = rawKey.trim().slice(0, 128) || 'unknown';
    const safeLimit = Math.max(1, Math.floor(limit));
    const safeWindowMs = Math.max(1, Math.floor(windowMs));

    if (this.cleanupIntervalMs > 0 && nowMs - this.lastCleanupMs >= this.cleanupIntervalMs) {
      this.prune(nowMs);
    }

    const existing = this.buckets.get(key);
    const cutoff = nowMs - safeWindowMs;
    const recent = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (recent.length >= safeLimit) {
      const oldest = recent[0];
      const resetAtMs = oldest + safeWindowMs;
      const retryAfterSec = Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));
      // Refresh MRU position so active throttled clients aren't evicted to bypass limits
      this.buckets.delete(key);
      this.buckets.set(key, {
        timestamps: recent,
        expiresAtMs: recent[recent.length - 1] + safeWindowMs,
      });
      return {
        allowed: false,
        remaining: 0,
        limit: safeLimit,
        resetAtMs,
        retryAfterSec,
      };
    }

    recent.push(nowMs);

    if (this.buckets.has(key)) {
      this.buckets.delete(key);
    } else if (this.buckets.size >= this.maxEntries) {
      this.prune(nowMs);
      while (this.buckets.size >= this.maxEntries) {
        const lruKey = this.buckets.keys().next().value;
        if (lruKey === undefined) break;
        this.buckets.delete(lruKey);
      }
    }

    this.buckets.set(key, {
      timestamps: recent,
      expiresAtMs: nowMs + safeWindowMs,
    });

    return {
      allowed: true,
      remaining: Math.max(0, safeLimit - recent.length),
      limit: safeLimit,
      resetAtMs: recent[0] + safeWindowMs,
      retryAfterSec: 0,
    };
  }
}

export interface UpstashRestRateLimitStoreOptions {
  url: string;
  token: string;
  keyPrefix?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  fallbackStore?: RateLimitStore;
}

interface UpstashPipelineEntry {
  result?: unknown;
  error?: string;
}

/**
 * Optional distributed rate limit store backed by Upstash Redis REST API.
 * Strictly validates HTTPS external URLs (blocks SSRF), uses native `fetch`
 * (zero extra npm dependencies) with atomic fixed-window INCR + PEXPIRE
 * pipelines, AbortSignal.timeout(2000), and a bounded local fallback.
 */
export class UpstashRestRateLimitStore implements RateLimitStore {
  readonly name = 'upstash-rest';
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly keyPrefix: string;
  private readonly timeoutMs: number;
  private readonly fetchImpl: typeof fetch;
  private readonly fallbackStore: RateLimitStore;
  private warnedFallback = false;

  constructor(options: UpstashRestRateLimitStoreOptions) {
    const validated = validateExternalHttpsUrl(options.url, 'RATE_LIMIT_REDIS_URL');
    const trimmedToken = options.token.trim();
    if (!trimmedToken) {
      throw new Error('RATE_LIMIT_REDIS_TOKEN must be non-empty.');
    }
    this.baseUrl = validated.toString().replace(/\/+$/, '');
    this.token = trimmedToken;
    this.keyPrefix = options.keyPrefix?.trim() || 'darpan:rl';
    this.timeoutMs = Math.max(250, Math.min(2000, Math.floor(options.timeoutMs ?? 2000)));
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.fallbackStore =
      options.fallbackStore ?? new BoundedMemoryRateLimitStore({ maxEntries: 500 });
  }

  dispose(): void {
    this.fallbackStore.dispose?.();
  }

  async check(
    rawKey: string,
    limit: number,
    windowMs: number,
    nowMs = Date.now()
  ): Promise<RateLimitDecision> {
    const key = rawKey.trim().slice(0, 128) || 'unknown';
    const safeLimit = Math.max(1, Math.floor(limit));
    const safeWindowMs = Math.max(1, Math.floor(windowMs));
    const windowBucket = Math.floor(nowMs / safeWindowMs);
    const redisKey = `${this.keyPrefix}:${key}:${windowBucket}`;
    const resetAtMs = (windowBucket + 1) * safeWindowMs;

    try {
      const response = await this.fetchImpl(`${this.baseUrl}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PEXPIRE', redisKey, String(safeWindowMs)],
        ]),
        signal: AbortSignal.timeout(this.timeoutMs),
      });

      if (!response.ok) {
        throw new Error(`Upstash REST returned HTTP ${response.status}`);
      }

      const body = (await response.json()) as unknown;
      if (!Array.isArray(body) || body.length < 1) {
        throw new Error('Upstash REST returned unexpected pipeline payload');
      }
      const incrEntry = body[0] as UpstashPipelineEntry;
      if (incrEntry.error) {
        throw new Error(`Upstash INCR error: ${incrEntry.error}`);
      }
      const count = Number(incrEntry.result);
      if (!Number.isFinite(count) || count < 0) {
        throw new Error('Upstash INCR returned non-numeric count');
      }

      this.warnedFallback = false;
      const allowed = count <= safeLimit;
      const retryAfterSec = allowed ? 0 : Math.max(1, Math.ceil((resetAtMs - nowMs) / 1000));

      return {
        allowed,
        remaining: Math.max(0, safeLimit - count),
        limit: safeLimit,
        resetAtMs,
        retryAfterSec,
      };
    } catch (err) {
      if (!this.warnedFallback) {
        this.warnedFallback = true;
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`[rateLimiter] Upstash REST unavailable (${msg}); falling back to bounded memory store.`);
      }
      return this.fallbackStore.check(key, safeLimit, safeWindowMs, nowMs);
    }
  }
}

export function createRateLimitStoreFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  memoryOptions: BoundedMemoryRateLimitStoreOptions = {}
): RateLimitStore {
  const redisUrl = (env.RATE_LIMIT_REDIS_URL || '').trim();
  const redisToken = (env.RATE_LIMIT_REDIS_TOKEN || '').trim();

  if (redisUrl && redisToken) {
    // Strictly validates HTTPS & blocks SSRF hosts; throws on unsafe configuration
    return new UpstashRestRateLimitStore({
      url: redisUrl,
      token: redisToken,
      fallbackStore: new BoundedMemoryRateLimitStore(memoryOptions),
    });
  }

  return new BoundedMemoryRateLimitStore(memoryOptions);
}

export interface RateLimitMiddlewareOptions {
  store: RateLimitStore;
  limit: number;
  windowMs: number;
  keyGenerator?: (req: Request) => string;
  errorMessage?: string;
}

export function createRateLimitMiddleware(options: RateLimitMiddlewareOptions) {
  // Strictly use Express req.ip (with trust proxy = 1), never manually parse X-Forwarded-For
  const getKey = options.keyGenerator ?? ((req: Request) => req.ip || 'unknown');

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const decision = await options.store.check(
        getKey(req),
        options.limit,
        options.windowMs
      );
      res.setHeader('X-RateLimit-Limit', String(decision.limit));
      res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
      res.setHeader('X-RateLimit-Reset', String(Math.ceil(decision.resetAtMs / 1000)));

      if (!decision.allowed) {
        res.setHeader('Retry-After', String(decision.retryAfterSec));
        res.status(429).json({
          error:
            options.errorMessage ??
            'Too many requests in one minute. Please pause briefly and try again.',
          code: 'LOCAL_RATE_LIMIT',
          retryAfterSec: decision.retryAfterSec,
        });
        return;
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
