import { z } from 'zod';

export const RecommendationPickSchema = z.object({
  title: z.string().min(1),
  year: z.string().default(''),
  mediaType: z.enum(['movie', 'tv']).default('movie'),
  directorOrCreator: z.string().default(''),
  matchScore: z.number().min(50).max(99),
  runtimeHint: z.string().default('2h'),
  moodTags: z.array(z.string()).default([]),
  pitch: z.string().min(1),
  whyItFitsYou: z.string().min(1),
});

export const RecommendationsOutputSchema = z.object({
  tasteSummary: z.string().min(1),
  dominantThemes: z.array(z.string()).default([]),
  recommendations: z.array(RecommendationPickSchema).min(1).max(6),
});

export type RecommendationsOutput = z.infer<typeof RecommendationsOutputSchema>;

export const WatchPlanLineupItemSchema = z.object({
  order: z.number().int().min(1),
  title: z.string().min(1),
  year: z.string().default(''),
  mediaType: z.enum(['movie', 'tv']).default('movie'),
  runtimeMinutes: z.number().int().positive().default(110),
  roleInNight: z.string().min(1),
  pacingNote: z.string().min(1),
  pairingSuggestion: z.string().default(''),
});

export const WatchPlanOutputSchema = z.object({
  planTitle: z.string().min(1),
  vibeArc: z.string().min(1),
  totalRuntimeMinutes: z.number().int().positive(),
  intermissionTip: z.string().min(1),
  lineup: z.array(WatchPlanLineupItemSchema).min(1).max(4),
});

export type WatchPlanOutput = z.infer<typeof WatchPlanOutputSchema>;

export const RECOMMENDATIONS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    tasteSummary: { type: 'string', description: '2-sentence synthesis of the user taste profile' },
    dominantThemes: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 thematic pillars detected from the user library and mood',
    },
    recommendations: {
      type: 'array',
      minItems: 4,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          year: { type: 'string' },
          mediaType: { type: 'string', enum: ['movie', 'tv'] },
          directorOrCreator: { type: 'string' },
          matchScore: { type: 'number' },
          runtimeHint: { type: 'string' },
          moodTags: { type: 'array', items: { type: 'string' } },
          pitch: { type: 'string' },
          whyItFitsYou: { type: 'string' },
        },
        required: ['title', 'year', 'mediaType', 'directorOrCreator', 'matchScore', 'runtimeHint', 'moodTags', 'pitch', 'whyItFitsYou'],
      },
    },
  },
  required: ['tasteSummary', 'dominantThemes', 'recommendations'],
};

export const WATCH_PLAN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    planTitle: { type: 'string' },
    vibeArc: { type: 'string' },
    totalRuntimeMinutes: { type: 'integer' },
    intermissionTip: { type: 'string' },
    lineup: {
      type: 'array',
      minItems: 2,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          order: { type: 'integer' },
          title: { type: 'string' },
          year: { type: 'string' },
          mediaType: { type: 'string', enum: ['movie', 'tv'] },
          runtimeMinutes: { type: 'integer' },
          roleInNight: { type: 'string' },
          pacingNote: { type: 'string' },
          pairingSuggestion: { type: 'string' },
        },
        required: ['order', 'title', 'year', 'mediaType', 'runtimeMinutes', 'roleInNight', 'pacingNote', 'pairingSuggestion'],
      },
    },
  },
  required: ['planTitle', 'vibeArc', 'totalRuntimeMinutes', 'intermissionTip', 'lineup'],
};
