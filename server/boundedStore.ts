interface BoundedEntry<V> {
  value: V;
  expiresAtMs: number;
}

export interface BoundedTtlMapOptions {
  maxEntries?: number;
  cleanupIntervalMs?: number;
}

/**
 * Reusable memory-bounded Map with:
 *  - strict `maxEntries` cap using LRU eviction (via JS Map insertion order)
 *  - per-entry TTL (`expiresAtMs`) with lazy expiry on `get`/`set`
 *  - optional `.unref()` periodic sweep timer (never blocks Node process exit)
 */
export class BoundedTtlMap<K, V> {
  private readonly maxEntries: number;
  private readonly cleanupIntervalMs: number;
  private readonly store = new Map<K, BoundedEntry<V>>();
  private lastCleanupMs = Date.now();
  private timer: NodeJS.Timeout | null = null;

  constructor(options: BoundedTtlMapOptions = {}) {
    this.maxEntries = Math.max(1, Math.floor(options.maxEntries ?? 1000));
    this.cleanupIntervalMs = Math.max(0, Math.floor(options.cleanupIntervalMs ?? 60_000));

    if (this.cleanupIntervalMs > 0) {
      this.timer = setInterval(() => {
        this.prune(Date.now());
      }, this.cleanupIntervalMs);
      this.timer.unref?.();
    }
  }

  get size(): number {
    return this.store.size;
  }

  get(key: K, nowMs = Date.now()): V | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAtMs <= nowMs) {
      this.store.delete(key);
      return undefined;
    }
    // Promote to MRU tail
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: K, value: V, ttlMs: number, nowMs = Date.now()): void {
    const safeTtl = Math.max(1, Math.floor(ttlMs));
    if (this.cleanupIntervalMs > 0 && nowMs - this.lastCleanupMs >= this.cleanupIntervalMs) {
      this.prune(nowMs);
    }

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
      expiresAtMs: nowMs + safeTtl,
    });
  }

  has(key: K, nowMs = Date.now()): boolean {
    return this.get(key, nowMs) !== undefined;
  }

  delete(key: K): boolean {
    return this.store.delete(key);
  }

  prune(nowMs = Date.now()): number {
    let removed = 0;
    for (const [k, entry] of this.store) {
      if (entry.expiresAtMs <= nowMs) {
        this.store.delete(k);
        removed += 1;
      }
    }
    this.lastCleanupMs = nowMs;
    return removed;
  }

  clear(): void {
    this.store.clear();
  }

  dispose(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}
