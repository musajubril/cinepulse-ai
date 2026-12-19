import { z } from 'zod';

export const TmdbMediaListItemSchema = z.object({
  id: z.number().int(),
  media_type: z.enum(['movie', 'tv', 'person']).optional(),
  title: z.string().optional(),
  name: z.string().optional(),
  overview: z.string().default(''),
  poster_path: z.string().nullable().optional(),
  backdrop_path: z.string().nullable().optional(),
  release_date: z.string().optional(),
  first_air_date: z.string().optional(),
  vote_average: z.number().default(0),
  vote_count: z.number().default(0),
  popularity: z.number().default(0),
  genre_ids: z.array(z.number().int()).default([]),
  original_language: z.string().default('en'),
});

export const TmdbPagedResponseSchema = z.object({
  page: z.number().int().default(1),
  total_pages: z.number().int().default(1),
  total_results: z.number().int().default(0),
  results: z.array(TmdbMediaListItemSchema).default([]),
});

export const TmdbGenreListSchema = z.object({
  genres: z.array(z.object({ id: z.number().int(), name: z.string() })).default([]),
});

export const TmdbDetailSchema = z.object({
  id: z.number().int(),
  title: z.string().optional(),
  name: z.string().optional(),
  tagline: z.string().nullable().optional(),
  overview: z.string().default(''),
  poster_path: z.string().nullable().optional(),
  backdrop_path: z.string().nullable().optional(),
  release_date: z.string().optional(),
  first_air_date: z.string().optional(),
  runtime: z.number().nullable().optional(),
  episode_run_time: z.array(z.number()).optional(),
  number_of_seasons: z.number().nullable().optional(),
  vote_average: z.number().default(0),
  vote_count: z.number().default(0),
  status: z.string().optional(),
  genres: z.array(z.object({ id: z.number().int(), name: z.string() })).default([]),
  credits: z
    .object({
      cast: z
        .array(
          z.object({
            id: z.number().int(),
            name: z.string(),
            character: z.string().default(''),
            profile_path: z.string().nullable().optional(),
          }),
        )
        .default([]),
      crew: z
        .array(
          z.object({
            id: z.number().int(),
            name: z.string(),
            job: z.string().default(''),
          }),
        )
        .default([]),
    })
    .optional(),
  similar: z
    .object({
      results: z.array(TmdbMediaListItemSchema).default([]),
    })
    .optional(),
});

export interface NormalizedMediaItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  posterPath: string | null;
  releaseYear: string;
  voteAverage: number;
  voteCount: number;
  genres: string[];
  originalLanguage: string;
}

export interface NormalizedMediaDetail extends NormalizedMediaItem {
  tagline: string;
  runtimeMinutes: number | null;
  seasons: number | null;
  status: string;
  directorOrCreator: string;
  cast: Array<{ id: number; name: string; character: string }>;
  similar: NormalizedMediaItem[];
}

export const TMDB_GENRE_MAP: Record<number, string> = {
  28: 'Action',
  12: 'Adventure',
  16: 'Animation',
  35: 'Comedy',
  80: 'Crime',
  99: 'Documentary',
  18: 'Drama',
  10751: 'Family',
  14: 'Fantasy',
  36: 'History',
  27: 'Horror',
  10402: 'Music',
  9648: 'Mystery',
  10749: 'Romance',
  878: 'Science Fiction',
  53: 'Thriller',
  10752: 'War',
  37: 'Western',
  10759: 'Action & Adventure',
  10765: 'Sci-Fi & Fantasy',
};

export function toTmdbImageUrl(path: string | null | undefined, size: 'w500' | 'w780' | 'original' = 'w500'): string | null {
  if (!path) return null;
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  return `https://image.tmdb.org/t/p/${size}${path}`;
}
