import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

export type CacheStatus = 'HIT' | 'MISS' | 'STALE';

export interface CacheFetchResult<T> {
  data: T;
  cacheStatus: CacheStatus;
  degraded: boolean;
  latencyMs: number;
  cachedAt: string;
}

interface StoredEnvelope<T> {
  value: T;
  expiresAt: number;
  staleUntil: number;
  cachedAt: string;
}

export interface CacheTelemetry {
  backend: 'redis' | 'memory';
  redisConnected: boolean;
  hits: number;
  misses: number;
  staleHits: number;
  coalescedRequests: number;
  hitRatioPercent: number;
  memoryEntries: number;
}

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private readonly maxMemoryEntries = 500;
  private readonly memoryStore = new Map<string, StoredEnvelope<unknown>>();
  private readonly inflight = new Map<string, Promise<unknown>>();
  private redis: Redis | null = null;
  private redisReady = false;

  private stats = {
    hits: 0,
    misses: 0,
    staleHits: 0,
    coalescedRequests: 0,
  };

  constructor(private readonly config?: ConfigService) {
    const redisUrl = this.config?.get<string>('REDIS_URL');
    if (redisUrl) {
      this.initRedis(redisUrl);
    } else {
      this.logger.log('REDIS_URL not configured — using bounded LRU in-memory TTL cache');
    }
  }

  private initRedis(redisUrl: string): void {
    try {
      this.redis = new Redis(redisUrl, {
        maxRetriesPerRequest: 1,
        connectTimeout: 2500,
        enableOfflineQueue: false,
        lazyConnect: true,
      });

      this.redis.on('ready', () => {
        this.redisReady = true;
        this.logger.log('Connected to Redis tiered cache');
      });

      this.redis.on('error', (err) => {
        if (this.redisReady) {
          this.logger.warn(`Redis connection degraded (${err.message}); falling back to LRU memory cache`);
        }
        this.redisReady = false;
      });

      this.redis.connect().catch((err) => {
        this.logger.warn(`Redis unavailable at startup (${err.message}); using LRU memory cache fallback`);
        this.redisReady = false;
      });
    } catch (err) {
      this.logger.warn(`Failed to initialize Redis client: ${(err as Error).message}`);
      this.redis = null;
      this.redisReady = false;
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) {
      await this.redis.quit().catch(() => undefined);
    }
  }

  private async readEnvelope<T>(key: string): Promise<StoredEnvelope<T> | null> {
    if (this.redis && this.redisReady) {
      try {
        const raw = await this.redis.get(key);
        if (raw) {
          return JSON.parse(raw) as StoredEnvelope<T>;
        }
      } catch {
        // Fall through to memory store
      }
    }

    const mem = this.memoryStore.get(key);
    if (!mem) return null;
    // Touch LRU order
    this.memoryStore.delete(key);
    this.memoryStore.set(key, mem);
    return mem as StoredEnvelope<T>;
  }

  private async writeEnvelope<T>(key: string, envelope: StoredEnvelope<T>, totalTtlSec: number): Promise<void> {
    // Always maintain local bounded LRU shadow copy for microsecond hits and failover
    if (this.memoryStore.size >= this.maxMemoryEntries) {
      const oldestKey = this.memoryStore.keys().next().value;
      if (oldestKey) this.memoryStore.delete(oldestKey);
    }
    this.memoryStore.set(key, envelope);

    if (this.redis && this.redisReady) {
      try {
        await this.redis.set(key, JSON.stringify(envelope), 'EX', Math.max(1, Math.ceil(totalTtlSec)));
      } catch {
        // Non-fatal: memory cache already updated
      }
    }
  }

  /**
   * Tiered TTL cache with:
   * 1. Fresh cache hits (HIT)
   * 2. Single-flight request coalescing (prevents thundering herd / cache stampede)
   * 3. Stale-while-error fallback (serves STALE data if upstream fails or circuit is open)
   */
  async getOrFetch<T>(
    key: string,
    fetcher: () => Promise<T>,
    options: { ttlSeconds: number; staleTtlSeconds?: number },
  ): Promise<CacheFetchResult<T>> {
    const start = Date.now();
    const now = Date.now();
    const staleTtlSeconds = options.staleTtlSeconds ?? Math.max(options.ttlSeconds * 4, 3600);

    const existing = await this.readEnvelope<T>(key);
    if (existing && existing.expiresAt > now) {
      this.stats.hits += 1;
      return {
        data: existing.value,
        cacheStatus: 'HIT',
        degraded: false,
        latencyMs: Date.now() - start,
        cachedAt: existing.cachedAt,
      };
    }

    // Single-flight deduplication for concurrent misses
    const pending = this.inflight.get(key) as Promise<T> | undefined;
    if (pending) {
      this.stats.coalescedRequests += 1;
      try {
        const value = await pending;
        return {
          data: value,
          cacheStatus: 'HIT',
          degraded: false,
          latencyMs: Date.now() - start,
          cachedAt: new Date().toISOString(),
        };
      } catch (err) {
        if (existing && existing.staleUntil > Date.now()) {
          this.stats.staleHits += 1;
          return {
            data: existing.value,
            cacheStatus: 'STALE',
            degraded: true,
            latencyMs: Date.now() - start,
            cachedAt: existing.cachedAt,
          };
        }
        throw err;
      }
    }

    this.stats.misses += 1;
    const fetchPromise = fetcher();
    this.inflight.set(key, fetchPromise);

    try {
      const value = await fetchPromise;
      const cachedAt = new Date().toISOString();
      const envelope: StoredEnvelope<T> = {
        value,
        expiresAt: Date.now() + options.ttlSeconds * 1000,
        staleUntil: Date.now() + staleTtlSeconds * 1000,
        cachedAt,
      };
      await this.writeEnvelope(key, envelope, staleTtlSeconds);
      return {
        data: value,
        cacheStatus: 'MISS',
        degraded: false,
        latencyMs: Date.now() - start,
        cachedAt,
      };
    } catch (err) {
      if (existing && existing.staleUntil > Date.now()) {
        this.stats.staleHits += 1;
        this.logger.warn(`Serving STALE cache for "${key}" after upstream failure: ${(err as Error).message}`);
        return {
          data: existing.value,
          cacheStatus: 'STALE',
          degraded: true,
          latencyMs: Date.now() - start,
          cachedAt: existing.cachedAt,
        };
      }
      throw err;
    } finally {
      this.inflight.delete(key);
    }
  }

  async delete(key: string): Promise<void> {
    this.memoryStore.delete(key);
    if (this.redis && this.redisReady) {
      await this.redis.del(key).catch(() => undefined);
    }
  }

  getTelemetry(): CacheTelemetry {
    const total = this.stats.hits + this.stats.misses + this.stats.staleHits;
    const hitRatioPercent =
      total === 0 ? 100 : Math.round(((this.stats.hits + this.stats.staleHits) / total) * 1000) / 10;

    return {
      backend: this.redisReady ? 'redis' : 'memory',
      redisConnected: this.redisReady,
      hits: this.stats.hits,
      misses: this.stats.misses,
      staleHits: this.stats.staleHits,
      coalescedRequests: this.stats.coalescedRequests,
      hitRatioPercent,
      memoryEntries: this.memoryStore.size,
    };
  }
}
