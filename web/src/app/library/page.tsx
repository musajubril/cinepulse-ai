'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Bookmark, CheckCircle2, Sparkles, Star, Trash2 } from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { apiRequest } from '@/lib/api';
import { LibraryEntry } from '@/lib/types';

interface LibraryResponse {
  items: LibraryEntry[];
  stats: {
    total: number;
    watchlistCount: number;
    watchedCount: number;
    averageRating: number | null;
    topGenres: Array<{ genre: string; count: number }>;
  };
}

export default function LibraryPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<LibraryResponse | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'WATCHLIST' | 'WATCHED'>('ALL');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadLibrary = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<LibraryResponse>('library');
      setData(res.data);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      loadLibrary();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading, loadLibrary]);

  const updateItem = async (id: string, patch: Partial<Pick<LibraryEntry, 'status' | 'userRating' | 'notes'>>) => {
    setBusyId(id);
    try {
      await apiRequest(`library/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadLibrary();
    } finally {
      setBusyId(null);
    }
  };

  const deleteItem = async (id: string) => {
    setBusyId(id);
    try {
      await apiRequest(`library/${id}`, { method: 'DELETE' });
      await loadLibrary();
    } finally {
      setBusyId(null);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#11131b] p-10 text-center">
        <Bookmark className="mx-auto mb-3 h-10 w-10 text-amber-400" />
        <h1 className="font-display text-2xl font-bold text-white">Your Personal Taste Library</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to track your watchlist, rate films you have seen, and feed your taste profile directly into Gemini 3.8 Flash.
        </p>
        <Link
          href="/auth"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          Sign In or Try Demo Account
        </Link>
      </div>
    );
  }

  const filtered = (data?.items ?? []).filter((i) => filter === 'ALL' || i.status === filter);

  return (
    <div className="space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">My Library & Taste Profile</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Ratings and genres logged here automatically ground your Gemini AI curation prompts.
          </p>
        </div>
        <Link
          href="/curator"
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
        >
          <Sparkles className="h-4 w-4" />
          Curate from My Library
        </Link>
      </div>

      {data && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-2xl border border-white/10 bg-[#11131b] p-5">
            <div className="text-xs text-zinc-400">Saved Titles</div>
            <div className="mt-1 font-display text-3xl font-bold text-white">{data.stats.total}</div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#11131b] p-5">
            <div className="text-xs text-zinc-400">Watched / Watchlist</div>
            <div className="mt-1 font-display text-3xl font-bold text-amber-300">
              {data.stats.watchedCount} <span className="text-base text-zinc-500">/ {data.stats.watchlistCount}</span>
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#11131b] p-5">
            <div className="text-xs text-zinc-400">Average Personal Rating</div>
            <div className="mt-1 font-display text-3xl font-bold text-white">
              {data.stats.averageRating ? `${data.stats.averageRating} ★` : '—'}
            </div>
          </div>
          <div className="rounded-2xl border border-white/10 bg-[#11131b] p-5">
            <div className="text-xs text-zinc-400">Top Taste Pillars</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {data.stats.topGenres.slice(0, 3).map((g) => (
                <span key={g.genre} className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] text-zinc-200">
                  {g.genre} ({g.count})
                </span>
              ))}
              {data.stats.topGenres.length === 0 && <span className="text-xs text-zinc-500">Add titles to unlock</span>}
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2">
        {(['ALL', 'WATCHLIST', 'WATCHED'] as const).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition ${
              filter === tab
                ? 'bg-amber-500 text-zinc-950'
                : 'border border-white/10 bg-white/5 text-zinc-300 hover:text-white'
            }`}
          >
            {tab === 'ALL' ? 'All Saved' : tab === 'WATCHLIST' ? 'Watchlist' : 'Watched'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl bg-white/5" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-[#11131b] p-12 text-center">
          <p className="text-sm text-zinc-400">No items in this view yet.</p>
          <Link href="/" className="mt-3 inline-block text-xs font-semibold text-amber-400 hover:underline">
            Browse Discover Catalog →
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((item) => (
            <article
              key={item.id}
              className="flex gap-4 rounded-2xl border border-white/10 bg-[#11131b] p-4"
            >
              <div className="h-36 w-24 shrink-0 overflow-hidden rounded-xl bg-zinc-900">
                {item.posterUrl ? (
                  <img
                    src={item.posterUrl}
                    alt={`${item.title} poster`}
                    loading="lazy"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center p-2 text-center text-[11px] text-zinc-400">
                    {item.title}
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-base font-semibold text-white">{item.title}</h2>
                      <p className="font-mono-code text-xs text-zinc-400">
                        {item.releaseYear} · {item.mediaType.toUpperCase()} · TMDB {item.voteAverage.toFixed(1)}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => deleteItem(item.id)}
                      aria-label={`Remove ${item.title}`}
                      className="rounded-lg p-1.5 text-zinc-500 hover:bg-white/5 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="mt-2 flex flex-wrap gap-1">
                    {item.genres.slice(0, 3).map((g) => (
                      <span key={g} className="rounded bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300">
                        {g}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() =>
                      updateItem(item.id, {
                        status: item.status === 'WATCHED' ? 'WATCHLIST' : 'WATCHED',
                      })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      item.status === 'WATCHED'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-white/10 text-zinc-200 hover:bg-white/15'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {item.status === 'WATCHED' ? 'Watched' : 'Mark Watched'}
                  </button>

                  <div className="flex items-center gap-1" aria-label={`Rate ${item.title}`}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => updateItem(item.id, { userRating: star, status: 'WATCHED' })}
                        aria-label={`Rate ${star} out of 5`}
                        className="p-0.5"
                      >
                        <Star
                          className={`h-4 w-4 transition ${
                            (item.userRating ?? 0) >= star
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-zinc-600 hover:text-amber-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
