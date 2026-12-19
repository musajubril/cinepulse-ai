import { CacheService } from './cache.service';

describe('CacheService', () => {
  let cache: CacheService;

  beforeEach(() => {
    cache = new CacheService();
  });

  afterEach(async () => {
    await cache.onModuleDestroy();
  });

  it('caches fresh responses and serves HIT on subsequent calls', async () => {
    let fetchCount = 0;
    const fetcher = async () => {
      fetchCount += 1;
      return { title: 'Dune: Part Two' };
    };

    const first = await cache.getOrFetch('tmdb:movie:693134', fetcher, { ttlSeconds: 60 });
    const second = await cache.getOrFetch('tmdb:movie:693134', fetcher, { ttlSeconds: 60 });

    expect(first.cacheStatus).toBe('MISS');
    expect(second.cacheStatus).toBe('HIT');
    expect(second.data.title).toBe('Dune: Part Two');
    expect(fetchCount).toBe(1);
    expect(cache.getTelemetry().hits).toBe(1);
  });

  it('coalesces concurrent in-flight misses (single-flight stampede protection)', async () => {
    let fetchCount = 0;
    const slowFetcher = async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 40));
      return { ok: true };
    };

    const [a, b, c] = await Promise.all([
      cache.getOrFetch('tmdb:trending', slowFetcher, { ttlSeconds: 60 }),
      cache.getOrFetch('tmdb:trending', slowFetcher, { ttlSeconds: 60 }),
      cache.getOrFetch('tmdb:trending', slowFetcher, { ttlSeconds: 60 }),
    ]);

    expect(fetchCount).toBe(1);
    expect(a.data.ok).toBe(true);
    expect(b.data.ok).toBe(true);
    expect(c.data.ok).toBe(true);
    expect(cache.getTelemetry().coalescedRequests).toBe(2);
  });

  it('falls back to STALE cached value when upstream fails after fresh TTL expires', async () => {
    const first = await cache.getOrFetch('tmdb:stale-test', async () => ({ items: ['Arrival'] }), {
      ttlSeconds: 0.02,
      staleTtlSeconds: 60,
    });
    expect(first.cacheStatus).toBe('MISS');

    await new Promise((r) => setTimeout(r, 40));

    const degraded = await cache.getOrFetch<{ items: string[] }>(
      'tmdb:stale-test',
      async () => {
        throw new Error('TMDB 503 Service Unavailable');
      },
      { ttlSeconds: 60, staleTtlSeconds: 60 },
    );

    expect(degraded.cacheStatus).toBe('STALE');
    expect(degraded.degraded).toBe(true);
    expect(degraded.data.items).toEqual(['Arrival']);
    expect(cache.getTelemetry().staleHits).toBe(1);
  });
});
