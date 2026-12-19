import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BoundedMemoryRateLimitStore,
  UpstashRestRateLimitStore,
  createRateLimitStoreFromEnv,
} from '../server/rateLimiter';

describe('rateLimiter', () => {
  const storesToDispose: Array<{ dispose?: () => void }> = [];

  afterEach(() => {
    for (const s of storesToDispose) s.dispose?.();
    storesToDispose.length = 0;
  });

  it('enforces per-key limits and resets cleanly after TTL window elapses', async () => {
    const store = new BoundedMemoryRateLimitStore({ maxEntries: 10, cleanupIntervalMs: 0 });
    storesToDispose.push(store);

    const t0 = 1_700_000_000_000;
    const windowMs = 60_000;

    const r1 = await store.check('ip-a', 2, windowMs, t0);
    const r2 = await store.check('ip-a', 2, windowMs, t0 + 100);
    const r3 = await store.check('ip-a', 2, windowMs, t0 + 200);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.remaining).toBe(0);
    expect(r3.retryAfterSec).toBeGreaterThanOrEqual(1);

    // Independent key is unaffected
    const other = await store.check('ip-b', 2, windowMs, t0 + 200);
    expect(other.allowed).toBe(true);

    // After r1 expires (t0 + windowMs + 1), r2 (at t0 + 100) is still active -> 1 slot left (remaining becomes 0)
    const partialSlide = await store.check('ip-a', 2, windowMs, t0 + windowMs + 1);
    expect(partialSlide.allowed).toBe(true);
    expect(partialSlide.remaining).toBe(0);

    // After the full sliding window expires for all prior hits, ip-a resets completely
    const fullReset = await store.check('ip-a', 2, windowMs, t0 + 2 * windowMs + 10);
    expect(fullReset.allowed).toBe(true);
    expect(fullReset.remaining).toBe(1);
  });

  it('caps memory with LRU eviction when exceeding maxEntries', async () => {
    const store = new BoundedMemoryRateLimitStore({ maxEntries: 3, cleanupIntervalMs: 0 });
    storesToDispose.push(store);

    const t0 = 1_700_000_000_000;
    const windowMs = 60_000;

    await store.check('k1', 1, windowMs, t0);
    await store.check('k2', 1, windowMs, t0 + 1);
    await store.check('k3', 1, windowMs, t0 + 2);
    expect(store.size).toBe(3);

    // Touch k1 so k2 becomes least-recently-used (k1 is rejected but refreshed to MRU)
    const k1Blocked = await store.check('k1', 1, windowMs, t0 + 3);
    expect(k1Blocked.allowed).toBe(false);

    // Inserting k4 must evict k2 (LRU), keeping size strictly capped at 3
    await store.check('k4', 1, windowMs, t0 + 4);
    expect(store.size).toBe(3);

    // k1 must still be tracked and blocked (not evicted)
    expect((await store.check('k1', 1, windowMs, t0 + 5)).allowed).toBe(false);

    // k2 was evicted, so a new request starts fresh
    expect((await store.check('k2', 1, windowMs, t0 + 6)).allowed).toBe(true);
    expect(store.size).toBe(3);
  });

  it('prunes expired buckets automatically on cleanup', async () => {
    const store = new BoundedMemoryRateLimitStore({ maxEntries: 10, cleanupIntervalMs: 0 });
    storesToDispose.push(store);

    const t0 = 1_700_000_000_000;
    await store.check('old', 2, 10_000, t0);
    await store.check('fresh', 2, 60_000, t0 + 5_000);
    expect(store.size).toBe(2);

    const removed = store.prune(t0 + 15_000);
    expect(removed).toBe(1);
    expect(store.size).toBe(1);
  });

  it('activates UpstashRestRateLimitStore only when both Redis env vars are set', () => {
    const memOnly = createRateLimitStoreFromEnv({}, { cleanupIntervalMs: 0 });
    storesToDispose.push(memOnly);
    expect(memOnly.name).toBe('bounded-memory');

    const partial = createRateLimitStoreFromEnv(
      { RATE_LIMIT_REDIS_URL: 'https://example.upstash.io' },
      { cleanupIntervalMs: 0 }
    );
    storesToDispose.push(partial);
    expect(partial.name).toBe('bounded-memory');

    const distributed = createRateLimitStoreFromEnv(
      {
        RATE_LIMIT_REDIS_URL: 'https://example.upstash.io',
        RATE_LIMIT_REDIS_TOKEN: 'secret-token',
      },
      { cleanupIntervalMs: 0 }
    );
    storesToDispose.push(distributed);
    expect(distributed.name).toBe('upstash-rest');

    // Rejects insecure http:// and loopback/IP-literal URLs (SSRF mitigation)
    expect(() =>
      createRateLimitStoreFromEnv(
        {
          RATE_LIMIT_REDIS_URL: 'http://example.upstash.io',
          RATE_LIMIT_REDIS_TOKEN: 'secret-token',
        },
        { cleanupIntervalMs: 0 }
      )
    ).toThrow(/https/);

    expect(() =>
      createRateLimitStoreFromEnv(
        {
          RATE_LIMIT_REDIS_URL: 'https://127.0.0.1:6379',
          RATE_LIMIT_REDIS_TOKEN: 'secret-token',
        },
        { cleanupIntervalMs: 0 }
      )
    ).toThrow(/IP literals/);
  });

  it('executes Upstash REST pipeline via native fetch and falls back cleanly on error', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ result: 3 }, { result: 1 }]), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockRejectedValueOnce(new Error('network down'));

    const fallback = new BoundedMemoryRateLimitStore({ maxEntries: 5, cleanupIntervalMs: 0 });
    const store = new UpstashRestRateLimitStore({
      url: 'https://example.upstash.io/',
      token: 'tok-123',
      fetchImpl: fetchMock,
      fallbackStore: fallback,
    });
    storesToDispose.push(store);

    const denied = await store.check('client-1', 2, 60_000, 1_700_000_000_000);
    expect(denied.allowed).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe('https://example.upstash.io/pipeline');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer tok-123');

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const recovered = await store.check('client-1', 2, 60_000, 1_700_000_001_000);
    warnSpy.mockRestore();
    expect(recovered.allowed).toBe(true);
    expect(recovered.remaining).toBe(1);
  });
});
