import { afterEach, describe, expect, it } from 'vitest';
import { BoundedTtlMap } from '../server/boundedStore';

describe('BoundedTtlMap', () => {
  const maps: Array<BoundedTtlMap<string, number>> = [];

  afterEach(() => {
    for (const m of maps) m.dispose();
    maps.length = 0;
  });

  it('evicts the least-recently-used key when reaching maxEntries', () => {
    const map = new BoundedTtlMap<string, number>({ maxEntries: 3, cleanupIntervalMs: 0 });
    maps.push(map);
    const t0 = 1_700_000_000_000;

    map.set('a', 1, 60_000, t0);
    map.set('b', 2, 60_000, t0 + 1);
    map.set('c', 3, 60_000, t0 + 2);
    expect(map.size).toBe(3);

    // Promote 'a' to MRU so 'b' becomes LRU
    expect(map.get('a', t0 + 3)).toBe(1);

    map.set('d', 4, 60_000, t0 + 4);
    expect(map.size).toBe(3);
    expect(map.get('b', t0 + 5)).toBeUndefined();
    expect(map.get('a', t0 + 5)).toBe(1);
    expect(map.get('c', t0 + 5)).toBe(3);
    expect(map.get('d', t0 + 5)).toBe(4);
  });

  it('expires entries lazily on get/has and prunes expired keys cleanly', () => {
    const map = new BoundedTtlMap<string, number>({ maxEntries: 5, cleanupIntervalMs: 0 });
    maps.push(map);
    const t0 = 1_700_000_000_000;

    map.set('short', 10, 5_000, t0);
    map.set('long', 20, 60_000, t0);

    expect(map.get('short', t0 + 4_999)).toBe(10);
    expect(map.has('short', t0 + 5_000)).toBe(false);
    expect(map.size).toBe(1);

    map.set('short2', 30, 1_000, t0 + 5_000);
    expect(map.prune(t0 + 6_000)).toBe(1);
    expect(map.size).toBe(1);
    expect(map.get('long', t0 + 6_000)).toBe(20);
  });
});
