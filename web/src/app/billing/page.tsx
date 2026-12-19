'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CreditCard,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Webhook,
} from 'lucide-react';
import { useAuth } from '@/components/AuthProvider';
import { NativeDialog } from '@/components/NativeDialog';
import { apiRequest } from '@/lib/api';
import { BillingStatusResponse } from '@/lib/types';

export default function BillingPage() {
  const { user, loading: authLoading, refreshUser } = useAuth();
  const [billing, setBilling] = useState<BillingStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);
  const [lastEventId, setLastEventId] = useState<string | null>(null);

  const loadBilling = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const { data } = await apiRequest<BillingStatusResponse>('billing/status');
      setBilling(data);
    } catch {
      setBilling(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
      loadBilling();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading, loadBilling]);

  const startCheckout = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await apiRequest<{
        mode: 'stripe_test' | 'sandbox';
        checkoutUrl: string | null;
        sessionId: string;
      }>('billing/checkout-session', { method: 'POST' });

      if (data.mode === 'stripe_test' && data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setSandboxModalOpen(true);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to initialize checkout session.');
    } finally {
      setBusy(false);
    }
  };

  const openPortal = async () => {
    setBusy(true);
    try {
      const { data } = await apiRequest<{ mode: string; portalUrl: string | null; message?: string }>(
        'billing/portal-session',
        { method: 'POST' },
      );
      if (data.portalUrl) {
        window.location.href = data.portalUrl;
      } else {
        setMessage(data.message || 'Use the Sandbox Webhook Simulator below to manage test subscription state.');
      }
    } finally {
      setBusy(false);
    }
  };

  const triggerWebhook = async (
    eventType:
      | 'checkout.session.completed'
      | 'customer.subscription.updated'
      | 'invoice.payment_failed'
      | 'customer.subscription.deleted',
    replayEventId?: string,
  ) => {
    setBusy(true);
    setMessage(null);
    try {
      const { data } = await apiRequest<{
        received: boolean;
        duplicate: boolean;
        stripeEventId: string;
        eventType: string;
      }>('billing/sandbox/simulate-webhook', {
        method: 'POST',
        body: JSON.stringify({ eventType, eventId: replayEventId }),
      });
      setLastEventId(data.stripeEventId);
      setSandboxModalOpen(false);
      setMessage(
        data.duplicate
          ? `Idempotency verified: duplicate event "${data.stripeEventId}" was safely ignored without double-applying state.`
          : `Webhook processed: ${data.eventType} (${data.stripeEventId}). Subscription state updated in database.`,
      );
      await Promise.all([loadBilling(), refreshUser()]);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Webhook simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl rounded-3xl border border-white/10 bg-[#11131b] p-10 text-center">
        <CreditCard className="mx-auto mb-3 h-10 w-10 text-amber-400" />
        <h1 className="font-display text-2xl font-bold text-white">SaaS Billing & Stripe Webhooks</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to test the complete Free → Pro Stripe Checkout lifecycle, NestJS SubscriptionGuard gating, and idempotent webhook event ledger.
        </p>
        <Link
          href="/auth"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400"
        >
          Sign In / Launch Demo Account
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-white">Subscription & Webhook Console</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Real Stripe Test-Mode integration with raw-body HMAC signature verification and Prisma idempotency ledger.
          </p>
        </div>
        {billing && (
          <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono-code text-xs text-zinc-300">
            Billing Mode:{' '}
            <strong className="text-amber-300 uppercase">{billing.billingMode}</strong>
          </span>
        )}
      </div>

      {message && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200"
        >
          {message}
        </div>
      )}

      {/* Plans */}
      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-3xl border border-white/10 bg-[#11131b] p-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold text-white">Explorer (Free)</h2>
            <span className="font-display text-2xl font-bold text-zinc-200">$0</span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">Full TMDB search & personal watchlist tracking</p>
          <ul className="mt-5 space-y-2.5 text-sm text-zinc-300">
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Proxied TMDB Search, Trending & Cast Details</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Tiered TTL Cache & Stale-While-Error Fallback</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-emerald-400" /> Unlimited Watchlist, Ratings & Taste Stats</li>
          </ul>
        </div>

        <div className="relative rounded-3xl border border-amber-400/40 bg-gradient-to-br from-[#1b1623] via-[#12141e] to-[#1a1312] p-6">
          <div className="flex items-center justify-between">
            <div>
              <span className="font-mono-code text-[11px] font-semibold uppercase text-amber-400">
                Stripe Subscription
              </span>
              <h2 className="font-display text-xl font-bold text-white">CinePulse Pro</h2>
            </div>
            <div className="text-right">
              <span className="font-display text-3xl font-bold text-white">$12</span>
              <span className="text-xs text-zinc-400">/mo</span>
            </div>
          </div>

          <ul className="mt-5 space-y-2.5 text-sm text-zinc-200">
            <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-400" /> Gemini 3.8 Flash Personalized Taste Curator</li>
            <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-400" /> Watch-Night Double/Triple Feature Planner</li>
            <li className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-amber-400" /> Stateful Multi-Turn Refinement (`previous_interaction_id`)</li>
          </ul>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {billing?.isProActive ? (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/30 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-300">
                  <ShieldCheck className="h-4 w-4" />
                  Active Pro ({billing.subscriptionStatus})
                </span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={openPortal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Billing Portal <ExternalLink className="h-3.5 w-3.5" />
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy || loading}
                onClick={startCheckout}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:opacity-60"
              >
                <CreditCard className="h-4 w-4" />
                Upgrade to Pro (Test Mode)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sandbox Webhook Controls for Portfolio Evaluators */}
      {billing?.sandboxAllowed && (
        <section className="rounded-3xl border border-white/10 bg-[#11131b] p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-white">
                <Webhook className="h-5 w-5 text-amber-400" />
                Stripe Webhook State-Machine Simulator (Sandbox Mode)
              </h2>
              <p className="mt-1 text-xs text-zinc-400">
                Dispatches real-schema lifecycle transitions through the exact same idempotent Prisma transaction used by live <code className="font-mono-code text-zinc-200">POST /api/v1/billing/webhook</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={loadBilling}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-zinc-300 hover:text-white"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Ledger
            </button>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerWebhook('checkout.session.completed')}
              className="rounded-xl bg-emerald-500/20 px-3.5 py-2 font-mono-code text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30"
            >
              + checkout.session.completed
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerWebhook('customer.subscription.updated')}
              className="rounded-xl bg-sky-500/20 px-3.5 py-2 font-mono-code text-xs font-semibold text-sky-300 hover:bg-sky-500/30"
            >
              ↻ customer.subscription.updated
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerWebhook('invoice.payment_failed')}
              className="rounded-xl bg-amber-500/20 px-3.5 py-2 font-mono-code text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
            >
              ! invoice.payment_failed
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerWebhook('customer.subscription.deleted')}
              className="rounded-xl bg-rose-500/20 px-3.5 py-2 font-mono-code text-xs font-semibold text-rose-300 hover:bg-rose-500/30"
            >
              × customer.subscription.deleted
            </button>
            {lastEventId && (
              <button
                type="button"
                disabled={busy}
                onClick={() => triggerWebhook('checkout.session.completed', lastEventId)}
                className="rounded-xl border border-amber-400/40 bg-black/40 px-3.5 py-2 font-mono-code text-xs font-semibold text-amber-200 hover:bg-white/10"
              >
                Test Idempotent Replay ({lastEventId.slice(0, 16)}…)
              </button>
            )}
          </div>
        </section>
      )}

      {/* Webhook Ledger */}
      <section className="rounded-3xl border border-white/10 bg-[#11131b] p-6">
        <h2 className="font-display text-lg font-bold text-white">Idempotent Webhook Event Ledger</h2>
        <p className="mt-1 text-xs text-zinc-400">
          Every processed <code className="font-mono-code">stripeEventId</code> is persisted with a unique database constraint to prevent duplicate subscription mutations on retries.
        </p>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-white/10 text-zinc-400">
                <th className="py-2.5 pr-4 font-medium">Event ID</th>
                <th className="py-2.5 pr-4 font-medium">Type</th>
                <th className="py-2.5 pr-4 font-medium">Source</th>
                <th className="py-2.5 pr-4 font-medium">Summary</th>
                <th className="py-2.5 font-medium">Processed At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(billing?.webhookEvents ?? []).length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-zinc-500">
                    No webhook events recorded for this account yet. Click Upgrade or simulate a webhook above.
                  </td>
                </tr>
              ) : (
                billing!.webhookEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-3 pr-4 font-mono-code text-zinc-300">{ev.stripeEventId}</td>
                    <td className="py-3 pr-4 font-mono-code text-amber-300">{ev.eventType}</td>
                    <td className="py-3 pr-4 uppercase text-zinc-400">{ev.source}</td>
                    <td className="py-3 pr-4 text-zinc-200">{ev.summary}</td>
                    <td className="py-3 font-mono-code text-zinc-400">
                      {new Date(ev.processedAt).toLocaleString()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <NativeDialog
        open={sandboxModalOpen}
        onClose={() => setSandboxModalOpen(false)}
        title="Stripe Test-Mode Sandbox Checkout"
        subtitle="STRIPE_SECRET_KEY is unset locally — simulate the exact checkout.session.completed webhook"
      >
        <div className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-black/40 p-4 text-sm text-zinc-300">
            <div className="flex items-center justify-between font-semibold text-white">
              <span>CinePulse Pro Monthly</span>
              <span>$12.00 / month</span>
            </div>
            <p className="mt-2 text-xs text-zinc-400">
              In production / live test mode, clicking Pay redirects to hosted Stripe Checkout and awaits a cryptographically signed <code className="font-mono-code">stripe-signature</code> webhook on <code className="font-mono-code">POST /api/v1/billing/webhook</code>.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSandboxModalOpen(false)}
              className="rounded-xl border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => triggerWebhook('checkout.session.completed')}
              className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-semibold text-zinc-950 hover:bg-amber-400"
            >
              Complete Test Payment & Emit Webhook
            </button>
          </div>
        </div>
      </NativeDialog>
    </div>
  );
}
