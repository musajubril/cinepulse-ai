import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CacheService, CacheStatus } from '../common/cache/cache.service';
import { ResilientHttpService } from '../common/http/resilient-http.service';
import { FALLBACK_CATALOG, toDetailItem, toListItem } from './tmdb.fallback';
import {
  NormalizedMediaDetail,
  NormalizedMediaItem,
  TMDB_GENRE_MAP,
  TmdbDetailSchema,
  TmdbPagedResponseSchema,
  toTmdbImageUrl,
} from './tmdb.schemas';

export interface MediaResponseMeta {
  cacheStatus: CacheStatus;
  latencyMs: number;
  dataSource: 'tmdb-live' | 'tmdb-sandbox' | 'tmdb-fallback';
  degraded: boolean;
  cachedAt: string;
}

@Injectable()
export class TmdbService {
  private readonly logger = new Logger(TmdbService.name);
  private readonly apiKey?: string;
  private readonly baseUrl = 'https://api.themoviedb.org/3';

  constructor(
    private readonly config: ConfigService,
    private readonly cache: CacheService,
    private readonly http: ResilientHttpService,
  ) {
    this.apiKey = this.config.get<string>('TMDB_API_KEY');
    if (this.apiKey) {
      this.logger.log('TMDB live API proxy enabled');
    } else {
      this.logger.log('TMDB_API_KEY not set — serving curated TMDB-compatible sandbox catalog through TTL cache');
    }
  }

  private normalizePaged(
    raw: ReturnType<typeof TmdbPagedResponseSchema.parse>,
    forcedType?: 'movie' | 'tv',
  ): NormalizedMediaItem[] {
    return raw.results
      .filter((item) => item.media_type !== 'person')
      .map((item) => {
        const mediaType: 'movie' | 'tv' =
          forcedType ?? (item.media_type === 'tv' || (!item.title && Boolean(item.name)) ? 'tv' : 'movie');
        const dateStr = item.release_date || item.first_air_date || '';
        return {
          id: item.id,
          mediaType,
          title: item.title || item.name || 'Untitled',
          overview: item.overview || 'No synopsis available.',
          posterPath: item.poster_path ?? null,
          posterUrl: toTmdbImageUrl(item.poster_path, 'w500'),
          backdropUrl: toTmdbImageUrl(item.backdrop_path, 'w780'),
          releaseYear: dateStr ? dateStr.slice(0, 4) : 'TBA',
          voteAverage: Math.round(item.vote_average * 10) / 10,
          voteCount: item.vote_count,
          genres: item.genre_ids.map((gid) => TMDB_GENRE_MAP[gid]).filter(Boolean),
          originalLanguage: item.original_language,
        };
      });
  }

  async getTrending(mediaType: 'all' | 'movie' | 'tv' = 'all'): Promise<{
    items: NormalizedMediaItem[];
    meta: MediaResponseMeta;
  }> {
    const cacheKey = `tmdb:trending:${mediaType}`;

    if (!this.apiKey) {
      const result = await this.cache.getOrFetch(
        cacheKey,
        async () =>
          FALLBACK_CATALOG.filter((c) => mediaType === 'all' || c.mediaType === mediaType).map(toListItem),
        { ttlSeconds: 300, staleTtlSeconds: 3600 },
      );
      return {
        items: result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-sandbox',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    }

    try {
      const result = await this.cache.getOrFetch(
        cacheKey,
        async () => {
          const url = `${this.baseUrl}/trending/${mediaType}/week?api_key=${encodeURIComponent(this.apiKey!)}&language=en-US`;
          const { data } = await this.http.fetchJson(url, TmdbPagedResponseSchema, {
            provider: 'tmdb',
            maxRequestsPerMinute: 120,
            timeoutMs: 6000,
          });
          return this.normalizePaged(data, mediaType === 'all' ? undefined : mediaType);
        },
        { ttlSeconds: 900, staleTtlSeconds: 86_400 },
      );

      return {
        items: result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-live',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    } catch (err) {
      this.logger.warn(`TMDB trending failed (${(err as Error).message}); falling back to curated catalog`);
      return {
        items: FALLBACK_CATALOG.filter((c) => mediaType === 'all' || c.mediaType === mediaType).map(toListItem),
        meta: {
          cacheStatus: 'STALE',
          latencyMs: 0,
          dataSource: 'tmdb-fallback',
          degraded: true,
          cachedAt: new Date().toISOString(),
        },
      };
    }
  }

  async searchMedia(
    query: string,
    mediaType: 'all' | 'movie' | 'tv' = 'all',
    genreFilter?: string,
  ): Promise<{
    items: NormalizedMediaItem[];
    totalResults: number;
    meta: MediaResponseMeta;
  }> {
    const cleanQ = query.trim();
    const cacheKey = `tmdb:search:${mediaType}:${cleanQ.toLowerCase()}:${(genreFilter ?? '').toLowerCase()}`;

    const filterFallback = () => {
      const q = cleanQ.toLowerCase();
      const g = (genreFilter ?? '').trim().toLowerCase();
      const matched = FALLBACK_CATALOG.filter((item) => {
        if (mediaType !== 'all' && item.mediaType !== mediaType) return false;
        if (g && !item.genres.some((genre) => genre.toLowerCase().includes(g))) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.overview.toLowerCase().includes(q) ||
          item.directorOrCreator.toLowerCase().includes(q) ||
          item.genres.some((genre) => genre.toLowerCase().includes(q)) ||
          item.moodKeywords.some((kw) => kw.toLowerCase().includes(q))
        );
      }).map(toListItem);
      return { items: matched, totalResults: matched.length };
    };

    if (!this.apiKey) {
      const result = await this.cache.getOrFetch(cacheKey, async () => filterFallback(), {
        ttlSeconds: 300,
        staleTtlSeconds: 3600,
      });
      return {
        ...result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-sandbox',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    }

    try {
      const result = await this.cache.getOrFetch(
        cacheKey,
        async () => {
          const endpoint =
            cleanQ.length > 0
              ? `${this.baseUrl}/search/${mediaType === 'all' ? 'multi' : mediaType}?api_key=${encodeURIComponent(this.apiKey!)}&query=${encodeURIComponent(cleanQ)}&include_adult=false&language=en-US`
              : `${this.baseUrl}/discover/${mediaType === 'tv' ? 'tv' : 'movie'}?api_key=${encodeURIComponent(this.apiKey!)}&sort_by=popularity.desc&language=en-US`;
          const { data } = await this.http.fetchJson(endpoint, TmdbPagedResponseSchema, {
            provider: 'tmdb',
            maxRequestsPerMinute: 120,
            timeoutMs: 6000,
          });
          let items = this.normalizePaged(data, mediaType === 'all' ? undefined : mediaType);
          if (genreFilter) {
            const g = genreFilter.toLowerCase();
            items = items.filter((item) => item.genres.some((gr) => gr.toLowerCase().includes(g)));
          }
          return { items, totalResults: items.length };
        },
        { ttlSeconds: 600, staleTtlSeconds: 21_600 },
      );

      return {
        ...result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-live',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    } catch (err) {
      this.logger.warn(`TMDB search failed (${(err as Error).message}); serving fallback results`);
      const fallback = filterFallback();
      return {
        ...fallback,
        meta: {
          cacheStatus: 'STALE',
          latencyMs: 0,
          dataSource: 'tmdb-fallback',
          degraded: true,
          cachedAt: new Date().toISOString(),
        },
      };
    }
  }

  async getDetail(mediaType: 'movie' | 'tv', id: number): Promise<{
    item: NormalizedMediaDetail;
    meta: MediaResponseMeta;
  }> {
    const cacheKey = `tmdb:detail:${mediaType}:${id}`;

    if (!this.apiKey) {
      const entry = FALLBACK_CATALOG.find((c) => c.id === id && c.mediaType === mediaType);
      if (!entry) {
        throw new NotFoundException({
          code: 'MEDIA_NOT_FOUND',
          message: `Title #${id} (${mediaType}) was not found in the catalog.`,
        });
      }
      const result = await this.cache.getOrFetch(cacheKey, async () => toDetailItem(entry), {
        ttlSeconds: 1800,
        staleTtlSeconds: 86_400,
      });
      return {
        item: result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-sandbox',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    }

    try {
      const result = await this.cache.getOrFetch(
        cacheKey,
        async () => {
          const url = `${this.baseUrl}/${mediaType}/${id}?api_key=${encodeURIComponent(this.apiKey!)}&append_to_response=credits,similar&language=en-US`;
          const { data } = await this.http.fetchJson(url, TmdbDetailSchema, {
            provider: 'tmdb',
            maxRequestsPerMinute: 120,
            timeoutMs: 6000,
          });
          const dateStr = data.release_date || data.first_air_date || '';
          const director =
            data.credits?.crew.find((c) => c.job === 'Director')?.name ??
            data.credits?.crew.find((c) => c.job === 'Executive Producer')?.name ??
            'Acclaimed Creative Team';
          const similar = (data.similar?.results ?? []).slice(0, 6).map((sim) => ({
            id: sim.id,
            mediaType,
            title: sim.title || sim.name || 'Untitled',
            overview: sim.overview || '',
            posterPath: sim.poster_path ?? null,
            posterUrl: toTmdbImageUrl(sim.poster_path, 'w500'),
            backdropUrl: toTmdbImageUrl(sim.backdrop_path, 'w780'),
            releaseYear: (sim.release_date || sim.first_air_date || '').slice(0, 4) || 'TBA',
            voteAverage: Math.round(sim.vote_average * 10) / 10,
            voteCount: sim.vote_count,
            genres: sim.genre_ids.map((gid) => TMDB_GENRE_MAP[gid]).filter(Boolean),
            originalLanguage: sim.original_language,
          }));

          return {
            id: data.id,
            mediaType,
            title: data.title || data.name || 'Untitled',
            tagline: data.tagline || '',
            overview: data.overview || 'No synopsis available.',
            posterPath: data.poster_path ?? null,
            posterUrl: toTmdbImageUrl(data.poster_path, 'w500'),
            backdropUrl: toTmdbImageUrl(data.backdrop_path, 'w780'),
            releaseYear: dateStr ? dateStr.slice(0, 4) : 'TBA',
            voteAverage: Math.round(data.vote_average * 10) / 10,
            voteCount: data.vote_count,
            genres: data.genres.map((g) => g.name),
            originalLanguage: 'en',
            runtimeMinutes: data.runtime ?? data.episode_run_time?.[0] ?? null,
            seasons: data.number_of_seasons ?? null,
            status: data.status ?? 'Released',
            directorOrCreator: director,
            cast: (data.credits?.cast ?? []).slice(0, 6).map((c) => ({
              id: c.id,
              name: c.name,
              character: c.character,
            })),
            similar,
          } satisfies NormalizedMediaDetail;
        },
        { ttlSeconds: 3600, staleTtlSeconds: 86_400 },
      );

      return {
        item: result.data,
        meta: {
          cacheStatus: result.cacheStatus,
          latencyMs: result.latencyMs,
          dataSource: 'tmdb-live',
          degraded: result.degraded,
          cachedAt: result.cachedAt,
        },
      };
    } catch (err) {
      const entry = FALLBACK_CATALOG.find((c) => c.id === id && c.mediaType === mediaType);
      if (entry) {
        return {
          item: toDetailItem(entry),
          meta: {
            cacheStatus: 'STALE',
            latencyMs: 0,
            dataSource: 'tmdb-fallback',
            degraded: true,
            cachedAt: new Date().toISOString(),
          },
        };
      }
      throw err;
    }
  }

  async findBestMatchByTitle(title: string, mediaType?: 'movie' | 'tv'): Promise<NormalizedMediaItem | null> {
    try {
      const res = await this.searchMedia(title, mediaType ?? 'all');
      return res.items[0] ?? null;
    } catch {
      return null;
    }
  }

  getGenres(): string[] {
    return [
      'Science Fiction',
      'Thriller',
      'Drama',
      'Comedy',
      'Mystery',
      'Adventure',
      'Animation',
      'Crime',
      'Romance',
      'History',
    ];
  }
}
