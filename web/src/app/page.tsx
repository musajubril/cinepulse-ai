'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Bookmark,
  Check,
  Clock,
  Film,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Tv,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { MediaCard } from '@/components/MediaCard';
import { NativeDialog } from '@/components/NativeDialog';
import { ApiClientError, apiRequest, ResponseMetaHeaders } from '@/lib/api';
import { LibraryEntry, MediaDetail, MediaItem } from '@/lib/types';

const GENRES = [
  'All',
  'Science Fiction',
  'Thriller',
  'Drama',
  'Comedy',
  'Mystery',
  'Adventure',
  'Animation',
];

export default function DiscoverPage() {
  const { user, setLastTelemetry } = useAuth();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [mediaType, setMediaType] = useState<'all' | 'movie' | 'tv'>('all');
  const [selectedGenre, setSelectedGenre] = useState('All');

  const [items, setItems] = useState<MediaItem[]>([]);
  const [meta, setMeta] = useState<ResponseMetaHeaders | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [libraryIds, setLibraryIds] = useState<Set<string>>(new Set());
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [selectedDetail, setSelectedDetail] = useState<MediaDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query), 300);
    return () => clearTimeout(t);
  }, [query]);

  const fetchMedia = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const hasFilter = debouncedQuery.trim().length > 0 || selectedGenre !== 'All';
      const params = new URLSearchParams();
      params.set('type', mediaType);
      if (debouncedQuery.trim()) params.set('q', debouncedQuery.trim());
      if (selectedGenre !== 'All') params.set('genre', selectedGenre);

      const endpoint = hasFilter ? `media/search?${params.toString()}` : `media/trending?type=${mediaType}`;
      const { data, headers } = await apiRequest<{ items: MediaItem[] }>(endpoint);
      setItems(data.items);
      setMeta(headers);
      setLastTelemetry(headers);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Unable to reach media catalog.');
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, mediaType, selectedGenre, setLastTelemetry]);

  useEffect(() => {
    fetchMedia();
  }, [fetchMedia]);

  useEffect(() => {
    if (!user) {
      setLibraryIds(new Set());
      return;
    }
    apiRequest<{ items: LibraryEntry[] }>('library')
      .then(({ data }) => {
        setLibraryIds(new Set(data.items.map((i) => `${i.mediaType}:${i.tmdbId}`)));
      })
      .catch(() => undefined);
  }, [user]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const handleSaveToWatchlist = async (item: MediaItem) => {
    if (!user) {
      showToast('Sign in (or use 1-click Demo Login) to save titles to your Watchlist.');
      return;
    }
    const key = `${item.mediaType}:${item.id}`;
    setSavingKey(key);
    try {
      await apiRequest('library', {
        method: 'POST',
        body: JSON.stringify({
          tmdbId: item.id,
          mediaType: item.mediaType,
          title: item.title,
          posterPath: item.posterPath,
          releaseYear: item.releaseYear,
          genres: item.genres,
          voteAverage: item.voteAverage,
          status: 'WATCHLIST',
        }),
      });
      setLibraryIds((prev) => new Set(prev).add(key));
      showToast(`Added "${item.title}" to your Watchlist.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save title.');
    } finally {
      setSavingKey(null);
    }
  };

  const handleInspect = async (item: MediaItem) => {
    setDetailOpen(true);
    setDetailLoading(true);
    setSelectedDetail(null);
    try {
      const { data, headers } = await apiRequest<{ item: MediaDetail }>(
        `media/${item.mediaType}/${item.id}`,
      );
      setSelectedDetail(data.item);
      setLastTelemetry(headers);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load full title details.');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const hero = items[0] ?? null;

  return (
    <div className="space-y-10">
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 right-6 z-50 rounded-xl border border-amber-400/40 bg-[#151822]/95 px-4 py-3 text-sm text-white shadow-2xl backdrop-blur"
        >
          {toast}
        </div>
      )}

      {/* Editorial Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#141722] via-[#10121a] to-[#1a1118] p-6 sm:p-10">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 font-mono-code text-[11px] text-amber-300">
              <Zap className="h-3.5 w-3.5" />
              <span>NestJS Proxied TMDB · Zod Schema Validated · TTL Cached</span>
            </div>
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl">
              Structured cinema discovery, supercharged by{' '}
              <span className="bg-gradient-to-r from-amber-300 via-amber-400 to-rose-400 bg-clip-text text-transparent">
                Gemini 3.8 Flash
              </span>
            </h1>
            <p className="max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Explore films and prestige series through a resilient server-side API gateway with tiered
              Redis/LRU caching, circuit breakers, and Stripe-gated AI taste curation & watch-night planning.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/curator"
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <Sparkles className="h-4 w-4" />
                Launch AI Curator (Pro)
              </Link>
              <Link
                href="/billing"
                className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-white/10"
              >
                Inspect Stripe Webhook Billing
              </Link>
            </div>
          </div>

          {hero && (
            <div className="lg:col-span-4">
              <MediaCard
                item={hero}
                isHeroLcp={true}
                inLibrary={libraryIds.has(`${hero.mediaType}:${hero.id}`)}
                onInspect={handleInspect}
                onSave={handleSaveToWatchlist}
                saving={savingKey === `${hero.mediaType}:${hero.id}`}
              />
            </div>
          )}
        </div>
      </section>

      {/* Search & Filter Toolbar */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <label htmlFor="media-search" className="visually-hidden">
              Search movies, TV shows, directors, or moods
            </label>
            <input
              id="media-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              enterKeyHint="search"
              placeholder="Search titles, directors, or vibes (e.g. Villeneuve, Parasite, noir, cyberpunk)..."
              className="w-full rounded-2xl border border-white/10 bg-[#11131b] py-3 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-amber-400/60 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 rounded-2xl border border-white/10 bg-[#11131b] p-1">
            {(['all', 'movie', 'tv'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMediaType(tab)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold capitalize transition ${
                  mediaType === tab
                    ? 'bg-amber-500 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {tab === 'movie' && <Film className="h-3.5 w-3.5" />}
                {tab === 'tv' && <Tv className="h-3.5 w-3.5" />}
                {tab === 'all' ? 'All Media' : tab === 'movie' ? 'Movies' : 'TV Series'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((genre) => (
              <button
                key={genre}
                type="button"
                onClick={() => setSelectedGenre(genre)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  selectedGenre === genre
                    ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                    : 'border border-white/10 bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                {genre}
              </button>
            ))}
          </div>

          {meta && (
            <div className="flex items-center gap-2 font-mono-code text-[11px] text-zinc-400">
              <span
                className={`rounded-md px-2 py-0.5 font-semibold ${
                  meta.cacheStatus === 'HIT'
                    ? 'bg-emerald-500/15 text-emerald-300'
                    : meta.cacheStatus === 'STALE'
                      ? 'bg-amber-500/15 text-amber-300'
                      : 'bg-sky-500/15 text-sky-300'
                }`}
              >
                X-Cache: {meta.cacheStatus ?? 'MISS'}
              </span>
              {meta.upstreamLatencyMs !== null && <span>{meta.upstreamLatencyMs}ms</span>}
              {meta.dataSource && (
                <span className="rounded-md border border-white/10 px-2 py-0.5 uppercase">
                  {meta.dataSource}
                </span>
              )}
            </div>
          )}
        </div>

        {meta?.degraded && (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Degraded resilience mode active: serving stale-cached or curated fallback catalog while upstream TMDB recovers.
            </span>
          </div>
        )}
      </section>

      {/* Results Grid */}
      {error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
          <AlertTriangle className="mx-auto mb-3 h-8 w-8 text-rose-400" />
          <h2 className="font-display text-lg font-semibold text-white">Catalog temporarily unavailable</h2>
          <p className="mt-1 text-sm text-rose-200">{error}</p>
          <button
            type="button"
            onClick={fetchMedia}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-zinc-200"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry Request
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, idx) => (
            <div key={idx} className="h-[420px] animate-pulse rounded-2xl border border-white/10 bg-white/5" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#11131b] p-12 text-center">
          <p className="text-sm text-zinc-400">
            No titles matched &ldquo;{debouncedQuery}&rdquo;. Try clearing genre filters or searching a director or mood.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item) => (
            <MediaCard
              key={`${item.mediaType}-${item.id}`}
              item={item}
              inLibrary={libraryIds.has(`${item.mediaType}:${item.id}`)}
              onInspect={handleInspect}
              onSave={handleSaveToWatchlist}
              saving={savingKey === `${item.mediaType}:${item.id}`}
            />
          ))}
        </div>
      )}

      {/* Native <dialog closedby="any"> Title Detail Inspector */}
      <NativeDialog
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={selectedDetail?.title ?? 'Loading title...'}
        subtitle={
          selectedDetail
            ? `${selectedDetail.releaseYear} · ${selectedDetail.directorOrCreator}${
                selectedDetail.runtimeMinutes ? ` · ${selectedDetail.runtimeMinutes}m` : ''
              }`
            : undefined
        }
      >
        {detailLoading || !selectedDetail ? (
          <div className="space-y-4">
            <div className="h-44 animate-pulse rounded-2xl bg-white/5" />
            <div className="h-24 animate-pulse rounded-2xl bg-white/5" />
          </div>
        ) : (
          <div className="space-y-6">
            <div className="grid gap-6 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <div className="aspect-[2/3] overflow-hidden rounded-2xl border border-white/10 bg-zinc-900">
                  {selectedDetail.posterUrl ? (
                    <img
                      src={selectedDetail.posterUrl}
                      alt={`${selectedDetail.title} poster`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-zinc-500">No Poster</div>
                  )}
                </div>
              </div>
              <div className="space-y-4 sm:col-span-8">
                {selectedDetail.tagline && (
                  <p className="italic text-amber-300">&ldquo;{selectedDetail.tagline}&rdquo;</p>
                )}
                <p className="text-sm leading-relaxed text-zinc-300">{selectedDetail.overview}</p>
                <div className="flex flex-wrap gap-2">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-300">
                    <Star className="h-3.5 w-3.5 fill-amber-400" />
                    {selectedDetail.voteAverage.toFixed(1)} ({selectedDetail.voteCount.toLocaleString()} votes)
                  </span>
                  {selectedDetail.runtimeMinutes && (
                    <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-xs text-zinc-300">
                      <Clock className="h-3.5 w-3.5" />
                      {selectedDetail.runtimeMinutes} min
                    </span>
                  )}
                  {selectedDetail.genres.map((g) => (
                    <span key={g} className="rounded-lg border border-white/10 px-2.5 py-1 text-xs text-zinc-300">
                      {g}
                    </span>
                  ))}
                </div>

                {selectedDetail.cast.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Featured Cast
                    </h3>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {selectedDetail.cast.slice(0, 4).map((member) => (
                        <div key={member.id} className="rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs">
                          <div className="font-semibold text-white">{member.name}</div>
                          <div className="text-zinc-400">{member.character}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleSaveToWatchlist(selectedDetail)}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
                  >
                    {libraryIds.has(`${selectedDetail.mediaType}:${selectedDetail.id}`) ? (
                      <>
                        <Check className="h-4 w-4" /> Saved in Watchlist
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-4 w-4" /> Save to Watchlist
                      </>
                    )}
                  </button>
                  <Link
                    href="/curator"
                    onClick={() => setDetailOpen(false)}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Sparkles className="h-4 w-4 text-amber-400" />
                    Curate Similar with Gemini AI
                  </Link>
                </div>
              </div>
            </div>
          </div>
        )}
      </NativeDialog>
    </div>
  );
}
