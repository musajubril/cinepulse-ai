'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Bookmark,
  CalendarClock,
  Check,
  Clock,
  History,
  Lock,
  Send,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { ApiClientError, apiRequest } from '@/lib/api';

interface EnrichedPick {
  title: string;
  year: string;
  mediaType: 'movie' | 'tv';
  directorOrCreator: string;
  matchScore: number;
  runtimeHint: string;
  moodTags: string[];
  pitch: string;
  whyItFitsYou: string;
  tmdbId: number | null;
  posterUrl: string | null;
  posterPath: string | null;
  voteAverage: number | null;
  genres: string[];
}

interface RecommendationsResult {
  tasteSummary: string;
  dominantThemes: string[];
  recommendations: EnrichedPick[];
}

interface WatchPlanResult {
  planTitle: string;
  vibeArc: string;
  totalRuntimeMinutes: number;
  intermissionTip: string;
  lineup: Array<{
    order: number;
    title: string;
    year: string;
    mediaType: 'movie' | 'tv';
    runtimeMinutes: number;
    roleInNight: string;
    pacingNote: string;
    pairingSuggestion: string;
  }>;
}

interface GenerationRecord {
  id: string;
  kind: 'RECOMMENDATIONS' | 'WATCH_PLAN' | string;
  promptSummary?: string;
  interactionId: string | null;
  aiMode: string;
  modelUsed: string;
  latencyMs: number;
  createdAt: string;
  result: RecommendationsResult | WatchPlanResult;
}

const MOOD_PRESETS = [
  'Cerebral sci-fi thriller with razor-sharp pacing',
  'Rainy-night neo-noir with rich cinematography',
  'Witty prestige satire for a weekend binge',
  'Heartfelt intimate drama under 2 hours',
];

export default function CuratorPage() {
  const { user, isPro, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<'recommendations' | 'watch-plan'>('recommendations');

  // Recommendations form
  const [mood, setMood] = useState(MOOD_PRESETS[0]);
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [maxRuntime, setMaxRuntime] = useState(150);

  // Watch-plan form
  const [vibe, setVibe] = useState('Mind-bending Sci-Fi Double Feature');
  const [companions, setCompanions] = useState<'solo' | 'date-night' | 'friends' | 'family'>('friends');
  const [totalHours, setTotalHours] = useState(5);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState<GenerationRecord | null>(null);
  const [history, setHistory] = useState<GenerationRecord[]>([]);
  const [refineInput, setRefineInput] = useState('');
  const [refining, setRefining] = useState(false);
  const [savedTitles, setSavedTitles] = useState<Set<string>>(new Set());

  const loadHistory = useCallback(async () => {
    if (!user) return;
    try {
      const { data } = await apiRequest<{ history: GenerationRecord[] }>('ai/history');
      setHistory(data.history);
      if (data.history.length > 0 && !current) {
        setCurrent(data.history[0]);
      }
    } catch {
      // Ignore if unauthenticated
    }
  }, [user, current]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setError(null);
    try {
      if (mode === 'recommendations') {
        const { data } = await apiRequest<GenerationRecord>('ai/recommendations', {
          method: 'POST',
          body: JSON.stringify({
            mood,
            mediaType,
            maxRuntimeMinutes: maxRuntime,
          }),
        });
        setCurrent(data);
      } else {
        const { data } = await apiRequest<GenerationRecord>('ai/watch-plan', {
          method: 'POST',
          body: JSON.stringify({
            vibe,
            companions,
            totalHours,
          }),
        });
        setCurrent(data);
      }
      await loadHistory();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to generate AI curation right now.',
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleRefine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || !refineInput.trim()) return;
    setRefining(true);
    setError(null);
    try {
      const { data } = await apiRequest<GenerationRecord>('ai/refine', {
        method: 'POST',
        body: JSON.stringify({
          generationId: current.id,
          instruction: refineInput.trim(),
        }),
      });
      setCurrent(data);
      setRefineInput('');
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refinement failed.');
    } finally {
      setRefining(false);
    }
  };

  const savePick = async (pick: EnrichedPick) => {
    if (!pick.tmdbId) return;
    await apiRequest('library', {
      method: 'POST',
      body: JSON.stringify({
        tmdbId: pick.tmdbId,
        mediaType: pick.mediaType,
        title: pick.title,
        posterPath: pick.posterPath,
        releaseYear: pick.year,
        genres: pick.genres,
        voteAverage: pick.voteAverage ?? 8.0,
        status: 'WATCHLIST',
      }),
    });
    setSavedTitles((prev) => new Set(prev).add(pick.title));
  };

  // Gated Paywall Preview for unauthenticated or FREE users
  if (!authLoading && (!user || !isPro)) {
    return (
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#191522] via-[#11131b] to-[#1a1312] p-8 sm:p-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 py-1 font-mono-code text-xs font-semibold text-amber-300">
            <Lock className="h-3.5 w-3.5" />
            <span>Protected by NestJS SubscriptionGuard (@RequirePro)</span>
          </div>
          <h1 className="mt-4 font-display text-3xl font-bold text-white sm:text-4xl">
            Unlock CinePulse AI Curator & Watch-Night Planner
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-300">
            AI generation endpoints (<code className="font-mono-code text-amber-300">POST /api/v1/ai/recommendations</code>,{' '}
            <code className="font-mono-code text-amber-300">/watch-plan</code>, and{' '}
            <code className="font-mono-code text-amber-300">/refine</code>) are server-side gated behind an active Stripe Test-Mode subscription synchronized via verified webhooks.
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                title: 'Gemini 3.8 Flash JSON Schema',
                desc: 'Structured outputs strictly validated by Zod and cross-enriched with TMDB posters.',
              },
              {
                title: 'Stateful Multi-Turn Refine',
                desc: 'Iteratively steer recommendations using Gemini previous_interaction_id.',
              },
              {
                title: 'Watch-Night Pacing Arcs',
                desc: 'Generates timed double/triple-feature lineups with intermission pairings.',
              },
            ].map((feat) => (
              <div key={feat.title} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                <h2 className="font-display text-sm font-semibold text-white">{feat.title}</h2>
                <p className="mt-1 text-xs text-zinc-400">{feat.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            {user ? (
              <Link
                href="/billing"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Sparkles className="h-4 w-4" />
                Upgrade via Stripe Test Checkout (/billing)
              </Link>
            ) : (
              <>
                <Link
                  href="/auth"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
                >
                  Sign In / Launch Pro Demo Account
                </Link>
                <Link
                  href="/billing"
                  className="rounded-xl border border-white/15 bg-white/5 px-5 py-3 text-sm font-medium text-white hover:bg-white/10"
                >
                  View Pricing & Webhook Flow
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const isRec = current?.kind === 'RECOMMENDATIONS';
  const recData = isRec ? (current.result as RecommendationsResult) : null;
  const planData = current && !isRec ? (current.result as WatchPlanResult) : null;

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* Left Control Studio */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-3xl border border-white/10 bg-[#11131b] p-6">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-bold text-white">AI Curator Studio</h1>
            <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 font-mono-code text-[11px] font-semibold text-emerald-300">
              PRO ACTIVE
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Powered by Google Gemini Interactions API with Zod structured output verification.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-2 rounded-2xl border border-white/10 bg-black/30 p-1">
            <button
              type="button"
              onClick={() => setMode('recommendations')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                mode === 'recommendations' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" />
              Taste Picks
            </button>
            <button
              type="button"
              onClick={() => setMode('watch-plan')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                mode === 'watch-plan' ? 'bg-amber-500 text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Watch-Night Plan
            </button>
          </div>

          <form onSubmit={handleGenerate} className="mt-5 space-y-4">
            {mode === 'recommendations' ? (
              <>
                <div>
                  <label htmlFor="mood-input" className="block text-xs font-medium text-zinc-300">
                    What mood or texture are you craving?
                  </label>
                  <textarea
                    id="mood-input"
                    rows={3}
                    required
                    value={mood}
                    onChange={(e) => setMood(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white focus:border-amber-400/60 focus:outline-none"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {MOOD_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setMood(preset)}
                        className="rounded-lg border border-white/10 bg-white/5 px-2 py-1 text-[11px] text-zinc-400 hover:text-white"
                      >
                        {preset.slice(0, 32)}…
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="curate-type" className="block text-xs font-medium text-zinc-300">
                      Format
                    </label>
                    <select
                      id="curate-type"
                      value={mediaType}
                      onChange={(e) => setMediaType(e.target.value as 'all' | 'movie' | 'tv')}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="all">Movies & TV</option>
                      <option value="movie">Movies Only</option>
                      <option value="tv">TV Series Only</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="max-runtime" className="block text-xs font-medium text-zinc-300">
                      Max Runtime ({maxRuntime}m)
                    </label>
                    <input
                      id="max-runtime"
                      type="range"
                      min={80}
                      max={210}
                      step={10}
                      value={maxRuntime}
                      onChange={(e) => setMaxRuntime(Number(e.target.value))}
                      className="mt-3 w-full accent-amber-400"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="vibe-input" className="block text-xs font-medium text-zinc-300">
                    Marathon / Watch-Night Theme
                  </label>
                  <input
                    id="vibe-input"
                    type="text"
                    required
                    value={vibe}
                    onChange={(e) => setVibe(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="companions-select" className="block text-xs font-medium text-zinc-300">
                      Companions
                    </label>
                    <select
                      id="companions-select"
                      value={companions}
                      onChange={(e) => setCompanions(e.target.value as typeof companions)}
                      className="mt-1.5 w-full rounded-xl border border-white/10 bg-black/50 px-3 py-2.5 text-sm text-white"
                    >
                      <option value="solo">Solo Deep Dive</option>
                      <option value="date-night">Date Night</option>
                      <option value="friends">Friends Screening</option>
                      <option value="family">Family Night</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="hours-select" className="block text-xs font-medium text-zinc-300">
                      Total Hours ({totalHours}h)
                    </label>
                    <input
                      id="hours-select"
                      type="range"
                      min={2}
                      max={8}
                      value={totalHours}
                      onChange={(e) => setTotalHours(Number(e.target.value))}
                      className="mt-3 w-full accent-amber-400"
                    />
                  </div>
                </div>
              </>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={generating}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
            >
              <Sparkles className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`} />
              {generating
                ? 'Running Gemini 3.8 Flash...'
                : mode === 'recommendations'
                  ? 'Generate Personalized Picks'
                  : 'Generate Watch-Night Itinerary'}
            </button>
          </form>
        </div>

        {/* History */}
        <div className="rounded-3xl border border-white/10 bg-[#11131b] p-5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <History className="h-3.5 w-3.5" />
            Recent AI Sessions ({history.length})
          </div>
          <div className="mt-3 space-y-2">
            {history.length === 0 ? (
              <p className="text-xs text-zinc-500">Your Gemini curations will be archived here.</p>
            ) : (
              history.slice(0, 6).map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setCurrent(h)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    current?.id === h.id
                      ? 'border-amber-400/50 bg-amber-500/10'
                      : 'border-white/10 bg-white/5 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] font-mono-code text-zinc-400">
                    <span>{h.kind}</span>
                    <span>{h.latencyMs}ms · {h.aiMode}</span>
                  </div>
                  <div className="mt-1 truncate text-xs font-medium text-white">
                    {h.promptSummary || 'Curated Session'}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Right Results Canvas */}
      <div className="space-y-6 lg:col-span-7">
        {!current ? (
          <div className="flex min-h-[420px] flex-col items-center justify-center rounded-3xl border border-dashed border-white/15 bg-[#11131b]/60 p-10 text-center">
            <Sparkles className="mb-3 h-10 w-10 text-amber-400/80" />
            <h2 className="font-display text-xl font-semibold text-white">Ready to Program Your Screen</h2>
            <p className="mt-2 max-w-md text-sm text-zinc-400">
              Choose a mood or watch-night theme on the left. NestJS will blend your saved library with Gemini 3.8 Flash structured outputs and enrich each pick via TMDB.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/10 bg-[#11131b] px-4 py-3 font-mono-code text-xs text-zinc-400">
              <span>Model: <strong className="text-amber-300">{current.modelUsed}</strong></span>
              <span>Latency: {current.latencyMs}ms · Interaction: {current.interactionId?.slice(0, 18) ?? 'n/a'}</span>
            </div>

            {recData && (
              <>
                <div className="rounded-3xl border border-amber-400/20 bg-gradient-to-br from-[#171522] to-[#11131b] p-6">
                  <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Taste Synthesis
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-zinc-200">{recData.tasteSummary}</p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {recData.dominantThemes.map((t) => (
                      <span
                        key={t}
                        className="rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs text-amber-200"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {recData.recommendations.map((pick) => (
                    <article
                      key={`${pick.title}-${pick.year}`}
                      className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#11131b] p-5 sm:flex-row"
                    >
                      <div className="h-40 w-28 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                        {pick.posterUrl ? (
                          <img
                            src={pick.posterUrl}
                            alt={`${pick.title} poster`}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center p-2 text-center text-xs text-zinc-400">
                            {pick.title}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-bold text-white">
                              {pick.title}{' '}
                              <span className="font-mono-code text-xs font-normal text-zinc-400">
                                ({pick.year})
                              </span>
                            </h3>
                            <p className="text-xs text-zinc-400">
                              {pick.directorOrCreator} · {pick.runtimeHint}
                            </p>
                          </div>
                          <span className="rounded-full bg-emerald-500/15 px-3 py-1 font-mono-code text-xs font-semibold text-emerald-300">
                            {Math.round(pick.matchScore)}% Match
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-zinc-300">{pick.pitch}</p>
                        <p className="rounded-xl border border-white/10 bg-white/5 p-3 text-xs text-amber-100">
                          <strong className="text-amber-300">Why it fits:</strong> {pick.whyItFitsYou}
                        </p>
                        {pick.tmdbId && (
                          <button
                            type="button"
                            onClick={() => savePick(pick)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                          >
                            {savedTitles.has(pick.title) ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-400" /> Added to Watchlist
                              </>
                            ) : (
                              <>
                                <Bookmark className="h-3.5 w-3.5 text-amber-400" /> Save to Watchlist
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            {planData && (
              <div className="space-y-4 rounded-3xl border border-white/10 bg-[#11131b] p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl font-bold text-white">{planData.planTitle}</h2>
                    <p className="mt-1 text-sm text-zinc-300">{planData.vibeArc}</p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 px-3 py-1.5 font-mono-code text-xs font-semibold text-amber-300">
                    <Clock className="h-3.5 w-3.5" />
                    {planData.totalRuntimeMinutes} min total
                  </span>
                </div>

                <div className="space-y-3">
                  {planData.lineup.map((slot) => (
                    <div key={slot.order} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code text-xs font-semibold uppercase text-amber-400">
                          0{slot.order} · {slot.roleInNight}
                        </span>
                        <span className="font-mono-code text-xs text-zinc-400">{slot.runtimeMinutes}m</span>
                      </div>
                      <h3 className="mt-1 font-display text-lg font-bold text-white">
                        {slot.title} <span className="text-xs font-normal text-zinc-400">({slot.year})</span>
                      </h3>
                      <p className="mt-1 text-xs text-zinc-300">{slot.pacingNote}</p>
                      {slot.pairingSuggestion && (
                        <p className="mt-2 text-xs text-emerald-300">Pairing: {slot.pairingSuggestion}</p>
                      )}
                    </div>
                  ))}
                </div>

                <div className="rounded-2xl border border-amber-400/20 bg-amber-500/10 p-4 text-xs text-amber-100">
                  <strong>Intermission Note:</strong> {planData.intermissionTip}
                </div>
              </div>
            )}

            {/* Stateful Follow-up Refinement */}
            <form
              onSubmit={handleRefine}
              className="flex flex-col gap-2 rounded-2xl border border-white/10 bg-[#11131b] p-4 sm:flex-row"
            >
              <label htmlFor="refine-prompt" className="visually-hidden">
                Follow-up refinement prompt
              </label>
              <input
                id="refine-prompt"
                type="text"
                value={refineInput}
                onChange={(e) => setRefineInput(e.target.value)}
                placeholder='Refine statefully (e.g. "Make them darker, under 2 hours, or Korean thrillers")...'
                className="flex-1 rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={refining || !refineInput.trim()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {refining ? 'Refining...' : 'Refine Turn'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
