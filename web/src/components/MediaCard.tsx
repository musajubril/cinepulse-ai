'use client';

import React, { useState } from 'react';
import { Bookmark, Check, Film, Star, Tv } from 'lucide-react';
import { MediaItem } from '@/lib/types';

interface MediaCardProps {
  item: MediaItem;
  isHeroLcp?: boolean;
  inLibrary?: boolean;
  onInspect: (item: MediaItem) => void;
  onSave?: (item: MediaItem) => void;
  saving?: boolean;
}

export function MediaCard({
  item,
  isHeroLcp = false,
  inLibrary = false,
  onInspect,
  onSave,
  saving = false,
}: MediaCardProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="media-card-container h-full">
      <article className="media-card-layout group overflow-hidden rounded-2xl border border-white/10 bg-[#11131b] transition hover:border-amber-400/40 hover:shadow-[0_12px_40px_rgba(0,0,0,0.5)]">
        <button
          type="button"
          onClick={() => onInspect(item)}
          className="media-card-poster relative block overflow-hidden bg-zinc-900 text-left focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          {item.posterUrl && !imgFailed ? (
            <img
              src={item.posterUrl}
              alt={`${item.title} poster`}
              onError={() => setImgFailed(true)}
              fetchPriority={isHeroLcp ? 'high' : undefined}
              loading={isHeroLcp ? undefined : 'lazy'}
              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-[#1b1622] to-amber-950/40 p-4 text-center">
              {item.mediaType === 'tv' ? (
                <Tv className="mb-2 h-8 w-8 text-amber-400/80" />
              ) : (
                <Film className="mb-2 h-8 w-8 text-amber-400/80" />
              )}
              <span className="font-display text-sm font-semibold text-zinc-200">{item.title}</span>
            </div>
          )}
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-amber-300 backdrop-blur">
            {item.mediaType === 'tv' ? 'Series' : 'Film'}
          </span>
          <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-black/75 px-2 py-1 text-xs font-semibold text-white backdrop-blur">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
            {item.voteAverage.toFixed(1)}
          </span>
        </button>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <button
                type="button"
                onClick={() => onInspect(item)}
                className="text-left font-display text-base font-semibold leading-snug text-white transition hover:text-amber-300"
              >
                {item.title}
              </button>
              <span className="shrink-0 font-mono-code text-xs text-zinc-400">{item.releaseYear}</span>
            </div>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {item.genres.slice(0, 3).map((g) => (
                <span
                  key={g}
                  className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-zinc-300"
                >
                  {g}
                </span>
              ))}
            </div>

            <p className="media-card-extra mt-3 line-clamp-3 text-xs leading-relaxed text-zinc-400">
              {item.overview}
            </p>
          </div>

          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={() => onInspect(item)}
              className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-zinc-200 transition hover:bg-white/10 hover:text-white"
            >
              Details
            </button>
            {onSave && (
              <button
                type="button"
                disabled={saving}
                onClick={() => onSave(item)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                  inLibrary
                    ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                    : 'bg-amber-500 text-zinc-950 hover:bg-amber-400'
                }`}
              >
                {inLibrary ? <Check className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                {inLibrary ? 'Saved' : 'Watchlist'}
              </button>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
