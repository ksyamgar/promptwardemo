import { createHash } from 'node:crypto';

interface CacheEntry<T> {
  value: T;
  expiresAtMs: number;
}

export interface BoundedTtlCacheOptions {
  maxEntries?: number;
  ttlMs?: number;
}

/**
 * Memory-bounded TTL cache with LRU eviction (using Map insertion order).
 * Used to deduplicate identical sanitized `/api/analyze` payloads.
 */
export class BoundedTtlCache<T> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(options: BoundedTtlCacheOptions = {}) {
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 64));
    this.ttlMs = Math.max(1000, Math.floor(options.ttlMs ?? 10 * 60_000));
  }

  get size(): number {
    return this.store.size;
  }

  get(key: string, nowMs = Date.now()): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAtMs <= nowMs) {
      this.store.delete(key);
      return undefined;
    }
    // Promote to MRU position
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, nowMs = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      this.prune(nowMs);
      while (this.store.size >= this.maxEntries) {
        const lruKey = this.store.keys().next().value;
        if (lruKey === undefined) break;
        this.store.delete(lruKey);
      }
    }
    this.store.set(key, {
      value,
      expiresAtMs: nowMs + this.ttlMs,
    });
  }

  prune(nowMs = Date.now()): number {
    let removed = 0;
    for (const [k, entry] of this.store) {
      if (entry.expiresAtMs <= nowMs) {
        this.store.delete(k);
        removed++;
      }
    }
    return removed;
  }

  clear(): void {
    this.store.clear();
  }
}

export function sha256PayloadKey(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
