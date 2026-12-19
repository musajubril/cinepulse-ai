import { GoogleGenAI } from '@google/genai';
import {
  BadGatewayException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { z } from 'zod';
import { LibraryService } from '../library/library.service';
import { PrismaService } from '../prisma/prisma.service';
import { FALLBACK_CATALOG } from '../tmdb/tmdb.fallback';
import { TmdbService } from '../tmdb/tmdb.service';
import {
  GenerateRecommendationsDto,
  GenerateWatchPlanDto,
  RefineGenerationDto,
} from './ai.dto';
import {
  RECOMMENDATIONS_JSON_SCHEMA,
  RecommendationsOutput,
  RecommendationsOutputSchema,
  WATCH_PLAN_JSON_SCHEMA,
  WatchPlanOutput,
  WatchPlanOutputSchema,
} from './ai.schemas';

@Injectable()
export class GeminiCuratorService {
  private readonly logger = new Logger(GeminiCuratorService.name);
  private readonly client: GoogleGenAI | null;
  private readonly model: string;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    private readonly libraryService: LibraryService,
    private readonly tmdbService: TmdbService,
  ) {
    const apiKey = this.config.get<string>('GEMINI_API_KEY');
    this.model = this.config.get<string>('GEMINI_MODEL') ?? 'gemini-3.8-flash';
    this.client = apiKey ? new GoogleGenAI({ apiKey }) : null;

    if (this.client) {
      this.logger.log(`Google Gemini Interactions API initialized (model: ${this.model})`);
    } else {
      this.logger.log('GEMINI_API_KEY not set — AI Curator running in clearly-labeled Sandbox mode');
    }
  }

  private async runStructuredInteraction<T>(params: {
    systemInstruction: string;
    input: string;
    jsonSchema: Record<string, unknown>;
    zodSchema: z.ZodType<T, z.ZodTypeDef, unknown>;
    previousInteractionId?: string;
  }): Promise<{ data: T; interactionId: string | null }> {
    if (!this.client) {
      throw new Error('GEMINI_CLIENT_NOT_CONFIGURED');
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const interaction = await this.client.interactions.create({
          model: this.model,
          system_instruction: params.systemInstruction,
          input: params.input,
          previous_interaction_id: params.previousInteractionId,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: params.jsonSchema,
          },
        });

        const rawText = interaction.output_text;
        if (!rawText) {
          throw new Error('Gemini returned empty output_text');
        }

        const parsedJson: unknown = JSON.parse(rawText);
        const validated = params.zodSchema.safeParse(parsedJson);
        if (!validated.success) {
          throw new Error(
            `Gemini structured output failed Zod validation: ${validated.error.issues
              .map((i) => `${i.path.join('.')}: ${i.message}`)
              .join('; ')}`,
          );
        }

        return {
          data: validated.data,
          interactionId: interaction.id ?? null,
        };
      } catch (err) {
        lastError = err;
        this.logger.warn(`Gemini interaction attempt ${attempt + 1} failed: ${(err as Error).message}`);
        if (attempt === 0) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }
    }

    throw new BadGatewayException({
      code: 'GEMINI_UPSTREAM_FAILED',
      message: `Gemini AI service temporarily unavailable: ${(lastError as Error)?.message ?? 'unknown error'}`,
      retryable: true,
    });
  }

  private async enrichRecommendations(output: RecommendationsOutput) {
    const enriched = await Promise.all(
      output.recommendations.map(async (pick) => {
        const match = await this.tmdbService.findBestMatchByTitle(pick.title, pick.mediaType);
        return {
          ...pick,
          tmdbId: match?.id ?? null,
          posterUrl: match?.posterUrl ?? null,
          posterPath: match?.posterPath ?? null,
          voteAverage: match?.voteAverage ?? null,
          genres: match?.genres ?? pick.moodTags,
        };
      }),
    );

    return {
      ...output,
      recommendations: enriched,
    };
  }

  private buildSandboxRecommendations(
    dto: GenerateRecommendationsDto,
    libraryTitles: string[],
    topGenres: string[],
  ): RecommendationsOutput {
    const moodLower = `${dto.mood} ${dto.extraPrompt ?? ''}`.toLowerCase();
    const excludeSet = new Set(libraryTitles.map((t) => t.toLowerCase()));

    const scored = FALLBACK_CATALOG.filter((c) => {
      if (dto.mediaType && dto.mediaType !== 'all' && c.mediaType !== dto.mediaType) return false;
      if (dto.maxRuntimeMinutes && c.mediaType === 'movie' && c.runtimeMinutes > dto.maxRuntimeMinutes + 20) {
        return false;
      }
      return !excludeSet.has(c.title.toLowerCase());
    })
      .map((entry) => {
        let score = 78;
        if (entry.moodKeywords.some((k) => moodLower.includes(k))) score += 12;
        if (dto.preferredGenres?.some((g) => entry.genres.some((eg) => eg.toLowerCase().includes(g.toLowerCase())))) {
          score += 8;
        }
        if (topGenres.some((g) => entry.genres.includes(g))) score += 6;
        if (entry.voteAverage >= 8.2) score += 3;
        return { entry, score: Math.min(98, score) };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 4);

    const picks = scored.length > 0 ? scored : FALLBACK_CATALOG.slice(0, 4).map((entry) => ({ entry, score: 88 }));

    return {
      tasteSummary: `Curated for a "${dto.mood}" session, anchored by your affinity for ${
        topGenres.slice(0, 3).join(', ') || 'character-driven cinema'
      } and high-craft storytelling.`,
      dominantThemes: [
        ...(topGenres.slice(0, 2)),
        'Precision Pacing',
        'Atmospheric World-Building',
      ].slice(0, 4),
      recommendations: picks.map(({ entry, score }) => ({
        title: entry.title,
        year: entry.releaseYear,
        mediaType: entry.mediaType,
        directorOrCreator: entry.directorOrCreator,
        matchScore: score,
        runtimeHint: entry.mediaType === 'tv' ? `${entry.seasons ?? 1} season(s) · ~${entry.runtimeMinutes}m eps` : `${entry.runtimeMinutes}m`,
        moodTags: entry.moodKeywords.slice(0, 3),
        pitch: entry.overview,
        whyItFitsYou: `Aligns with your "${dto.mood}" prompt and complements ${
          libraryTitles[0] ? `"${libraryTitles[0]}" in your library` : 'your recent watchlist'
        } through ${entry.genres.slice(0, 2).join(' & ').toLowerCase()} craft.`,
      })),
    };
  }

  private buildSandboxWatchPlan(dto: GenerateWatchPlanDto, libraryTitles: string[]): WatchPlanOutput {
    const budgetMins = dto.totalHours * 60;
    const vibeLower = `${dto.vibe} ${dto.notes ?? ''}`.toLowerCase();
    const candidates = [...FALLBACK_CATALOG]
      .filter((c) => c.mediaType === 'movie')
      .sort((a, b) => {
        const aHit = a.moodKeywords.some((k) => vibeLower.includes(k)) ? 1 : 0;
        const bHit = b.moodKeywords.some((k) => vibeLower.includes(k)) ? 1 : 0;
        return bHit - aHit || b.voteAverage - a.voteAverage;
      });

    const chosen: typeof candidates = [];
    let running = 0;
    for (const movie of candidates) {
      if (chosen.length >= 3) break;
      if (running + movie.runtimeMinutes <= budgetMins + 25 || chosen.length < 2) {
        chosen.push(movie);
        running += movie.runtimeMinutes;
      }
      if (running >= budgetMins - 30 && chosen.length >= 2) break;
    }

    const roles = ['Opening Hook (Warm-Up)', 'Centerpiece Feature', 'Late-Night Encore'];
    return {
      planTitle: `${dto.vibe.trim()} · ${dto.companions.replace('-', ' ').toUpperCase()} Screening`,
      vibeArc: `Builds momentum from sleek immersion into an unforgettable thematic payoff tailored for a ${dto.companions.replace('-', ' ')} night${
        libraryTitles[0] ? `, echoing the craft of ${libraryTitles[0]}` : ''
      }.`,
      totalRuntimeMinutes: running,
      intermissionTip:
        'Take a 15-minute reset between features to debate theories, refresh drinks, and keep energy high for the closer.',
      lineup: chosen.map((item, idx) => ({
        order: idx + 1,
        title: item.title,
        year: item.releaseYear,
        mediaType: 'movie' as const,
        runtimeMinutes: item.runtimeMinutes,
        roleInNight: roles[idx] ?? 'Feature Presentation',
        pacingNote: `${item.runtimeMinutes} min · ${item.genres.slice(0, 2).join(' / ')} — directed by ${item.directorOrCreator}.`,
        pairingSuggestion:
          idx === 0
            ? 'Crisp sparkling citrus or lightly salted popcorn'
            : 'Espresso tonic or dark chocolate for the climax',
      })),
    };
  }

  async generateRecommendations(userId: string, dto: GenerateRecommendationsDto) {
    const start = Date.now();
    const library = await this.libraryService.list(userId);
    const librarySummary = library.items
      .slice(0, 12)
      .map(
        (i) =>
          `${i.title} (${i.mediaType}, ${i.releaseYear}, status=${i.status}, rating=${i.userRating ?? 'unrated'}, genres=${i.genres.join('/')})`,
      )
      .join('\n');

    let output: RecommendationsOutput;
    let interactionId: string | null = null;
    let aiMode: 'live' | 'sandbox' = 'sandbox';

    if (this.client) {
      const prompt = [
        `User mood right now: "${dto.mood}"`,
        `Media preference: ${dto.mediaType ?? 'all'}`,
        dto.maxRuntimeMinutes ? `Preferred max runtime: ${dto.maxRuntimeMinutes} minutes` : '',
        dto.preferredGenres?.length ? `Preferred genres: ${dto.preferredGenres.join(', ')}` : '',
        dto.extraPrompt ? `Additional guidance: ${dto.extraPrompt}` : '',
        '',
        'User Library & Ratings:',
        librarySummary || 'No items logged yet.',
        '',
        'Recommend 4 to 5 real, critically acclaimed titles NOT already in their library.',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await this.runStructuredInteraction({
        systemInstruction:
          'You are CinePulse AI, an elite cinema and prestige television programmer. Always recommend real titles with spoiler-free pitches, exact match scores (50-99), and clear reasoning grounded in the user library.',
        input: prompt,
        jsonSchema: RECOMMENDATIONS_JSON_SCHEMA,
        zodSchema: RecommendationsOutputSchema,
      });
      output = res.data;
      interactionId = res.interactionId;
      aiMode = 'live';
    } else {
      output = this.buildSandboxRecommendations(
        dto,
        library.items.map((i) => i.title),
        library.stats.topGenres.map((g) => g.genre),
      );
      interactionId = `sandbox_int_${Date.now()}`;
      aiMode = 'sandbox';
    }

    const enriched = await this.enrichRecommendations(output);
    const latencyMs = Date.now() - start;

    const saved = await this.prisma.aiGeneration.create({
      data: {
        userId,
        kind: 'RECOMMENDATIONS',
        promptSummary: `${dto.mood}${dto.preferredGenres?.length ? ` · ${dto.preferredGenres.join(', ')}` : ''}`,
        interactionId,
        aiMode,
        modelUsed: aiMode === 'live' ? this.model : `${this.model} (sandbox)`,
        resultJson: JSON.stringify(enriched),
        latencyMs,
      },
    });

    return {
      id: saved.id,
      kind: saved.kind,
      interactionId,
      aiMode,
      modelUsed: saved.modelUsed,
      latencyMs,
      createdAt: saved.createdAt.toISOString(),
      result: enriched,
    };
  }

  async generateWatchPlan(userId: string, dto: GenerateWatchPlanDto) {
    const start = Date.now();
    const library = await this.libraryService.list(userId);
    let output: WatchPlanOutput;
    let interactionId: string | null = null;
    let aiMode: 'live' | 'sandbox' = 'sandbox';

    if (this.client) {
      const prompt = [
        `Create a curated watch-night double or triple feature itinerary.`,
        `Vibe: "${dto.vibe}"`,
        `Companions: ${dto.companions}`,
        `Total time budget: ${dto.totalHours} hours (~${dto.totalHours * 60} minutes)`,
        dto.notes ? `Notes: ${dto.notes}` : '',
        `User favorites for context: ${library.items
          .filter((i) => (i.userRating ?? 0) >= 4)
          .map((i) => i.title)
          .join(', ') || 'None specified'}`,
      ]
        .filter(Boolean)
        .join('\n');

      const res = await this.runStructuredInteraction({
        systemInstruction:
          'You are CinePulse AI, a repertory cinema programmer crafting seamless multi-film watch-night itineraries with pacing arcs and pairings.',
        input: prompt,
        jsonSchema: WATCH_PLAN_JSON_SCHEMA,
        zodSchema: WatchPlanOutputSchema,
      });
      output = res.data;
      interactionId = res.interactionId;
      aiMode = 'live';
    } else {
      output = this.buildSandboxWatchPlan(
        dto,
        library.items.map((i) => i.title),
      );
      interactionId = `sandbox_plan_${Date.now()}`;
      aiMode = 'sandbox';
    }

    const latencyMs = Date.now() - start;
    const saved = await this.prisma.aiGeneration.create({
      data: {
        userId,
        kind: 'WATCH_PLAN',
        promptSummary: `${dto.vibe} · ${dto.companions} · ${dto.totalHours}h`,
        interactionId,
        aiMode,
        modelUsed: aiMode === 'live' ? this.model : `${this.model} (sandbox)`,
        resultJson: JSON.stringify(output),
        latencyMs,
      },
    });

    return {
      id: saved.id,
      kind: saved.kind,
      interactionId,
      aiMode,
      modelUsed: saved.modelUsed,
      latencyMs,
      createdAt: saved.createdAt.toISOString(),
      result: output,
    };
  }

  async refineGeneration(userId: string, dto: RefineGenerationDto) {
    const start = Date.now();
    const prior = await this.prisma.aiGeneration.findFirst({
      where: { id: dto.generationId, userId },
    });
    if (!prior) {
      throw new NotFoundException({
        code: 'GENERATION_NOT_FOUND',
        message: 'Previous AI curation could not be found.',
      });
    }

    const isWatchPlan = prior.kind === 'WATCH_PLAN';
    let refinedPayload: unknown;
    let interactionId: string | null = null;
    let aiMode: 'live' | 'sandbox' = 'sandbox';

    if (this.client && prior.interactionId && !prior.interactionId.startsWith('sandbox_')) {
      const instructionPrompt = `Follow-up refinement request: "${dto.instruction}". Return the complete updated JSON object.`;
      const sys =
        'Refine your previous CinePulse AI recommendation or watch-night plan based on the user follow-up instruction while maintaining strict JSON schema conformance.';

      if (isWatchPlan) {
        const res = await this.runStructuredInteraction({
          systemInstruction: sys,
          input: instructionPrompt,
          previousInteractionId: prior.interactionId,
          jsonSchema: WATCH_PLAN_JSON_SCHEMA,
          zodSchema: WatchPlanOutputSchema,
        });
        refinedPayload = res.data;
        interactionId = res.interactionId;
      } else {
        const res = await this.runStructuredInteraction({
          systemInstruction: sys,
          input: instructionPrompt,
          previousInteractionId: prior.interactionId,
          jsonSchema: RECOMMENDATIONS_JSON_SCHEMA,
          zodSchema: RecommendationsOutputSchema,
        });
        refinedPayload = await this.enrichRecommendations(res.data);
        interactionId = res.interactionId;
      }
      aiMode = 'live';
    } else {
      // Deterministic stateful refinement in Sandbox mode
      const library = await this.libraryService.list(userId);
      if (isWatchPlan) {
        refinedPayload = this.buildSandboxWatchPlan(
          {
            vibe: `${prior.promptSummary} (${dto.instruction})`,
            companions: 'solo',
            totalHours: 4,
            notes: dto.instruction,
          },
          library.items.map((i) => i.title),
        );
      } else {
        const rec = this.buildSandboxRecommendations(
          {
            mood: dto.instruction,
            mediaType: 'all',
            extraPrompt: dto.instruction,
          },
          library.items.map((i) => i.title),
          library.stats.topGenres.map((g) => g.genre),
        );
        rec.tasteSummary = `Refined for "${dto.instruction}" — ${rec.tasteSummary}`;
        refinedPayload = await this.enrichRecommendations(rec);
      }
      interactionId = `sandbox_ref_${Date.now()}`;
      aiMode = 'sandbox';
    }

    const latencyMs = Date.now() - start;
    const saved = await this.prisma.aiGeneration.create({
      data: {
        userId,
        kind: prior.kind,
        promptSummary: `Refined: ${dto.instruction}`,
        interactionId,
        previousInteractionId: prior.interactionId,
        aiMode,
        modelUsed: aiMode === 'live' ? this.model : `${this.model} (sandbox)`,
        resultJson: JSON.stringify(refinedPayload),
        latencyMs,
      },
    });

    return {
      id: saved.id,
      kind: saved.kind,
      interactionId,
      previousInteractionId: prior.interactionId,
      aiMode,
      modelUsed: saved.modelUsed,
      latencyMs,
      createdAt: saved.createdAt.toISOString(),
      result: refinedPayload,
    };
  }

  async getHistory(userId: string) {
    const rows = await this.prisma.aiGeneration.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    });
    return {
      history: rows.map((row) => ({
        id: row.id,
        kind: row.kind,
        promptSummary: row.promptSummary,
        interactionId: row.interactionId,
        previousInteractionId: row.previousInteractionId,
        aiMode: row.aiMode,
        modelUsed: row.modelUsed,
        latencyMs: row.latencyMs,
        createdAt: row.createdAt.toISOString(),
        result: JSON.parse(row.resultJson),
      })),
    };
  }
}
