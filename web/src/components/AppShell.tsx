'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Bookmark,
  Clapperboard,
  Compass,
  CreditCard,
  LogOut,
  RefreshCw,
  Sparkles,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { NativeDialog } from '@/components/NativeDialog';
import { apiRequest } from '@/lib/api';
import { TelemetryResponse } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: 'Discover', icon: Compass },
  { href: '/library', label: 'My Library', icon: Bookmark },
  { href: '/curator', label: 'AI Curator', icon: Sparkles, proBadge: true },
  { href: '/billing', label: 'Billing', icon: CreditCard },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, isPro, logout, lastTelemetry } = useAuth();
  const [telemetryOpen, setTelemetryOpen] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetryResponse | null>(null);
  const [loadingTelemetry, setLoadingTelemetry] = useState(false);

  const loadTelemetry = useCallback(async () => {
    setLoadingTelemetry(true);
    try {
      const { data } = await apiRequest<TelemetryResponse>('health/telemetry');
      setTelemetry(data);
    } catch {
      setTelemetry(null);
    } finally {
      setLoadingTelemetry(false);
    }
  }, []);

  useEffect(() => {
    if (telemetryOpen) {
      loadTelemetry();
    }
  }, [telemetryOpen, loadTelemetry]);

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#08090d]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-rose-600 text-zinc-950 shadow-lg shadow-amber-500/20">
              <Clapperboard className="h-5 w-5" />
            </span>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-white">
                CinePulse<span className="text-amber-400">AI</span>
              </span>
              <span className="hidden sm:block text-[10px] font-mono-code uppercase tracking-widest text-zinc-400">
                TMDB · Gemini 3.8 · Stripe
              </span>
            </div>
          </Link>

          <nav aria-label="Main navigation" className="flex items-center gap-1">
            {NAV_ITEMS.map(({ href, label, icon: Icon, proBadge }) => {
              const active = pathname === href;
              return (
                <Link
                  key={href}
                  href={href}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-white/10 text-white'
                      : 'text-zinc-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="hidden md:inline">{label}</span>
                  {proBadge && (
                    <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-amber-300">
                      PRO
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTelemetryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-2.5 py-1.5 font-mono-code text-xs text-zinc-300 transition hover:border-amber-400/40 hover:text-white"
              title="Inspect live NestJS proxy, cache, and circuit breaker telemetry"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span className="hidden lg:inline">
                {lastTelemetry?.cacheStatus ? `X-Cache: ${lastTelemetry.cacheStatus}` : 'API Telemetry'}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  href="/billing"
                  className={`rounded-full px-2.5 py-1 font-mono-code text-[11px] font-semibold ${
                    isPro
                      ? 'border border-amber-400/40 bg-amber-500/15 text-amber-300'
                      : 'border border-white/10 bg-white/5 text-zinc-300'
                  }`}
                >
                  {isPro ? 'PRO' : 'FREE'}
                </Link>
                <span className="hidden xl:inline text-xs text-zinc-300">{user.name}</span>
                <button
                  type="button"
                  onClick={logout}
                  aria-label="Sign out"
                  className="rounded-xl border border-white/10 bg-white/5 p-2 text-zinc-400 transition hover:bg-white/10 hover:text-white"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-amber-400"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">{children}</main>

      <footer className="border-t border-white/10 py-6 text-center text-xs text-zinc-500">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <p>CinePulse AI — Senior Portfolio Architecture: Next.js BFF · NestJS Proxy · Zod Validation · Tiered TTL Cache · Stripe Webhooks</p>
          <p className="font-mono-code text-zinc-400">Zero API keys exposed in browser</p>
        </div>
      </footer>

      <NativeDialog
        open={telemetryOpen}
        onClose={() => setTelemetryOpen(false)}
        title="Backend Resilience & Cache Telemetry"
        subtitle="Live observability from NestJS Proxy (/api/v1/health/telemetry)"
      >
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <span className="font-mono-code text-xs text-zinc-400">
              {lastTelemetry?.requestId ? `Last X-Request-Id: ${lastTelemetry.requestId}` : 'Real-time proxy diagnostics'}
            </span>
            <button
              type="button"
              onClick={loadTelemetry}
              disabled={loadingTelemetry}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingTelemetry ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {telemetry ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Cache Backend</div>
                  <div className="mt-1 font-mono-code text-sm font-semibold uppercase text-emerald-300">
                    {telemetry.cache.backend}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Hit Ratio</div>
                  <div className="mt-1 font-mono-code text-sm font-semibold text-white">
                    {telemetry.cache.hitRatioPercent}%
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Hits / Misses / Stale</div>
                  <div className="mt-1 font-mono-code text-sm font-semibold text-amber-300">
                    {telemetry.cache.hits} / {telemetry.cache.misses} / {telemetry.cache.staleHits}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/5 p-3">
                  <div className="text-[11px] text-zinc-400">Coalesced Stampedes</div>
                  <div className="mt-1 font-mono-code text-sm font-semibold text-white">
                    {telemetry.cache.coalescedRequests}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Upstream Provider Modes (Server-Side Secrets Only)
                </h3>
                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs">
                    <span className="text-zinc-300">TMDB Proxy</span>
                    <span className="font-mono-code uppercase text-amber-300">{telemetry.modes.tmdb}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs">
                    <span className="text-zinc-300">Gemini ({telemetry.modes.geminiModel})</span>
                    <span className="font-mono-code uppercase text-amber-300">{telemetry.modes.gemini}</span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 text-xs">
                    <span className="text-zinc-300">Stripe Billing</span>
                    <span className="font-mono-code uppercase text-emerald-300">{telemetry.modes.stripe}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-black/30 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Circuit Breakers
                </h3>
                {Object.keys(telemetry.circuits).length === 0 ? (
                  <p className="mt-2 text-xs text-zinc-400">
                    No live upstream network circuits tripped yet (all healthy / sandbox cached).
                  </p>
                ) : (
                  <div className="mt-2 space-y-2">
                    {Object.entries(telemetry.circuits).map(([name, rec]) => (
                      <div key={name} className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-2 font-mono-code text-xs">
                        <span className="text-white">{name}</span>
                        <span className={rec.state === 'CLOSED' ? 'text-emerald-400' : 'text-rose-400'}>
                          {rec.state} · {rec.lastLatencyMs}ms · retries={rec.totalRetries}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <p className="text-sm text-zinc-400">Unable to load telemetry from NestJS API.</p>
          )}
        </div>
      </NativeDialog>
    </div>
  );
}
