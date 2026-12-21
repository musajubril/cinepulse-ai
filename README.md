# CinePulse AI — AI-Powered Media & Cinema Companion

[![Next.js 15](https://img.shields.io/badge/Next.js-15_App_Router-black?logo=next.js)](https://nextjs.org)
[![NestJS 11](https://img.shields.io/badge/NestJS-11_API_Gateway-E0234E?logo=nestjs&logoColor=white)](https://nestjs.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Gemini 3.8 Flash](https://img.shields.io/badge/Google_Gemini-3.8_Flash_Interactions_API-4285F4?logo=google&logoColor=white)](https://ai.google.dev)
[![Stripe Billing](https://img.shields.io/badge/Stripe-Test_Mode_Webhooks-635BFF?logo=stripe&logoColor=white)](https://stripe.com)
[![Prisma ORM](https://img.shields.io/badge/Prisma-SQLite_%2F_PostgreSQL-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io)

> **Live App (Vercel):** https://cinepulse-ai-one.vercel.app  
> **Live API Health (Vercel NestJS):** https://cinepulse-ai-api.vercel.app/api/v1/health  
> **GitHub Repository:** https://github.com/musajubril/cinepulse-ai

**CinePulse AI** is a full-stack SaaS media discovery and curation platform built to demonstrate production-grade API engineering. It combines **structured movie and TV catalog search (TMDB)**, a **personal taste library & ratings tracker**, **Google Gemini 3.8 Flash** personalized recommendations and multi-film watch-night itineraries, and **Stripe Test-Mode subscription gating** powered by cryptographically verified, idempotent webhooks.

---

## Table of Contents

- [What This Product Does](#what-this-product-does)
- [System Architecture](#system-architecture)
- [Senior Engineering Patterns Demonstrated](#senior-engineering-patterns-demonstrated)
- [Interactive Evaluator Walkthrough](#interactive-evaluator-walkthrough)
- [API Reference](#api-reference)
- [Tech Stack & Project Structure](#tech-stack--project-structure)
- [Running Locally & With Docker](#running-locally--with-docker)
- [Environment Configuration (Sandbox vs Live Mode)](#environment-configuration-sandbox-vs-live-mode)
- [Automated Test Suite](#automated-test-suite)

---

## What This Product Does

Most cinema apps stop at basic keyword search. CinePulse AI bridges **structured external catalog data** with **context-aware generative AI** inside a real **freemium SaaS billing boundary**:

1. **Resilient Media Discovery (`/`)** — Search and filter movies and prestige series by title, director, format, or genre. Every request is proxied through NestJS, validated with Zod, cached with TTLs, and annotated with live observability headers (`X-Cache`, `X-Upstream-Latency-Ms`, `X-Data-Source`).
2. **Personal Watchlist & Taste Profile (`/library`)** — Track Watchlist vs. Watched titles, assign 1–5 star ratings, inspect top taste pillars, and feed your personal viewing history directly into AI curation prompts.
3. **Pro AI Curator & Watch-Night Planner (`/curator`)** — Server-side gated behind an active Stripe subscription:
   - **Taste-Based Recommendations:** Synthesizes your library, ratings, mood, and runtime budget via **Gemini 3.8 Flash** structured JSON output, then automatically cross-enriches every AI pick against TMDB to attach real posters and ratings.
   - **Watch-Night Marathon Planner:** Generates a timed double- or triple-feature screening itinerary with pacing arcs, intermission tips, and food/drink pairings for solo, date-night, friends, or family sessions.
   - **Stateful Multi-Turn Refinement:** Steer previous curations iteratively (e.g., *"Make them darker and under 2 hours"*) using Gemini's `previous_interaction_id`.
4. **SaaS Subscription & Webhook Ledger (`/billing`)** — Full Free → Pro Stripe Checkout lifecycle, Customer Billing Portal integration, an interactive **Sandbox Webhook State-Machine Simulator** (for evaluators without Stripe CLI), and a live **Idempotent Webhook Event Ledger**.
5. **Live Resilience Telemetry Drawer (Header → `API Telemetry`)** — Inspect live cache hit ratio, active cache backend (`Redis` vs `LRU Memory`), stampede-coalesced requests, provider modes, and per-upstream circuit breaker states in real time.

---

## System Architecture

```mermaid
flowchart LR
    Browser["Browser UI (Next.js 15 App Router)"]
    BFF["Next.js BFF Proxy (/api/backend/[...path])"]
    Nest["NestJS 11 API Gateway (/api/v1)"]
    Guard["JwtAuthGuard + SubscriptionGuard (@RequirePro)"]
    Cache["Tiered CacheService (Redis -> Bounded LRU + Single-Flight + Stale Shadow)"]
    Http["ResilientHttpService (Token Bucket + Retry/Jitter + Circuit Breaker + Zod)"]
    TMDB["TMDB v3 API (or Curated Fallback)"]
    Gemini["Google Gemini 3.8 Flash (@google/genai Interactions API)"]
    Stripe["Stripe Test Mode + HMAC Webhook Verification"]
    DB["Prisma ORM (PostgreSQL / SQLite)"]

    Browser -- "Same-Origin HttpOnly JWT Cookie" --> BFF
    BFF -- "Forwards Cookies & X-Cache / X-Request-Id" --> Nest
    Nest --> Guard
    Nest --> Cache
    Cache --> Http
    Http -- "Zod Schema Validation" --> TMDB
    Guard -- "PRO Active Only" --> Gemini
    Stripe -- "Raw Body POST /api/v1/billing/webhook" --> Nest
    Nest --> DB
```

---

## Senior Engineering Patterns Demonstrated

| Engineering Pillar | How It Is Implemented in CinePulse AI |
|---|---|
| **Zero Secret Leakage** | The browser never calls TMDB, Gemini, or Stripe directly. All keys live strictly server-side in NestJS, fronted by a same-origin Next.js BFF Route Handler (`web/src/app/api/backend/[...path]/route.ts`) that forwards HttpOnly JWT cookies and observability headers. |
| **Tiered TTL Caching & Stampede Protection** | `CacheService` (`api/src/common/cache/cache.service.ts`) uses **Redis** (`ioredis`) when `REDIS_URL` is configured and degrades cleanly to a bounded **LRU in-memory TTL cache**. Concurrent misses on the same key coalesce via single-flight deduplication (`inflight` map). |
| **Graceful Degradation (Stale-While-Error)** | Every cache entry retains a shadow stale copy (`staleTtlSeconds`). If TMDB returns 5xx or the circuit breaker trips `OPEN`, NestJS serves `X-Cache: STALE` with `X-Degraded-Mode: true`, and the UI renders a non-blocking resilience banner instead of crashing. |
| **Retry, Jitter & Circuit Breakers** | `ResilientHttpService` (`api/src/common/http/resilient-http.service.ts`) enforces per-provider token-bucket throttling, `AbortSignal.timeout`, exponential backoff with full jitter (honoring `Retry-After`), and a `CLOSED` → `OPEN` → `HALF_OPEN` circuit breaker. |
| **Dual Runtime Validation (Inbound + Outbound)** | Incoming HTTP DTOs are enforced via `class-validator` + `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`. Outgoing external API payloads (TMDB + Gemini structured JSON) are validated through strict **Zod schemas** before domain code consumes them. |
| **Idempotent Stripe SaaS Webhooks** | NestJS boots with `rawBody: true` so `POST /api/v1/billing/webhook` verifies `stripe-signature` via `stripe.webhooks.constructEvent`. Every `stripeEventId` is persisted with a `@unique` DB constraint inside a Prisma `$transaction`—guaranteeing safe at-most-once execution across Stripe retries. |
| **Modern Accessible Web Standards** | Uses native top-layer `<dialog closedby="any">` modals (with Safari bounding-box click fallback), CSS container queries (`container-type: inline-size`) on `MediaCard`, LCP `fetchPriority="high"` without `loading="lazy"`, and post-interaction `:user-invalid` + ARIA-synced auth forms. |

---

## Interactive Evaluator Walkthrough

Try the full SaaS workflow immediately using the pre-seeded demo accounts (password: **`DemoPass123!`**):

| Account | Email | Tier | What to Test |
|---|---|---|---|
| **Free Explorer** | `demo@cinepulse.dev` | `FREE` | Browse Discover, inspect `X-Cache: MISS` → `HIT`, verify `/curator` is locked (`403 PRO_SUBSCRIPTION_REQUIRED`), then upgrade via `/billing` webhook simulator. |
| **Pro Member** | `pro@cinepulse.dev` | `PRO (ACTIVE)` | Immediately generate Gemini 3.8 Flash Taste Recommendations, Watch-Night Marathon plans, and stateful follow-up refinements on `/curator`. |

**Testing Webhook Idempotency in 30 Seconds:**
1. Sign in as `demo@cinepulse.dev` via `/auth` → **Demo Free User**.
2. Open `/billing` and click **`+ checkout.session.completed`** (or complete the Sandbox Checkout modal).
3. Click **`Test Idempotent Replay`** — the API verifies the duplicate `stripeEventId` against `StripeWebhookEvent` and safely ignores it without re-mutating the user record.
4. Click **`! invoice.payment_failed`** to verify `SubscriptionGuard` immediately re-locks `/curator` when a subscription enters `PAST_DUE`.

---

## API Reference

All endpoints are served under `/api/v1` (and proxied by Next.js at `/api/backend/*`).

| Method & Path | Auth / Gate | Description |
|---|---|---|
| `GET /health` · `GET /health/telemetry` | Public | Liveness probe, DB status, cache hit ratio, circuit breaker report, and live/sandbox provider modes |
| `POST /auth/register` · `/login` · `/demo` · `/logout` | Public | HttpOnly JWT authentication + 1-click Free/Pro reviewer logins |
| `GET /auth/me` | JWT | Returns authenticated user profile & active subscription plan |
| `GET /media/trending` · `/search` · `/genres` · `/:type/:id` | Public | Proxied, Zod-validated, TTL-cached TMDB catalog with `X-Cache` & latency headers |
| `GET/POST/PATCH/DELETE /library` | JWT | Personal Watchlist/Watched CRUD, 1–5 star ratings, mood tags, and taste statistics |
| `POST /ai/recommendations` · `/watch-plan` · `/refine` | JWT + `@RequirePro()` | Stripe-gated Gemini 3.8 Flash structured curation & stateful multi-turn refinement |
| `GET /ai/history` | JWT | Persisted history of user AI curations |
| `GET /billing/status` · `POST /checkout-session` · `/portal-session` | JWT | Subscription status, webhook ledger, and Stripe Checkout / Customer Portal sessions |
| `POST /billing/webhook` | Stripe HMAC Signature | Raw-body verified, idempotent Stripe lifecycle webhook processor |
| `POST /billing/sandbox/simulate-webhook` | JWT (Sandbox Mode) | Dispatches test-mode webhook transitions through the identical Prisma state machine |

---

## Tech Stack & Project Structure

```text
cinepulse-ai/
├── api/                          # NestJS 11 Backend API Gateway (Port 4001)
│   ├── prisma/
│   │   ├── schema.prisma         # SQLite dev + Vercel zero-config schema
│   │   ├── schema.postgres.prisma# Production PostgreSQL schema (Docker)
│   │   └── seed.ts               # Seeds Free & Pro demo accounts + watchlist
│   └── src/
│       ├── ai/                   # @google/genai Interactions API + Zod schemas
│       ├── auth/                 # bcrypt + HttpOnly JWT auth
│       ├── billing/              # Stripe SDK, raw-body webhooks, idempotency tests
│       ├── common/               # CacheService, ResilientHttpService, Guards, Filters
│       ├── health/               # /health and /health/telemetry observability
│       ├── library/              # Watchlist, ratings, taste profile stats
│       └── tmdb/                 # Proxied TMDB v3 client, Zod schemas & fallback catalog
├── web/                          # Next.js 15 App Router Frontend (Port 3001)
│   └── src/
│       ├── app/api/backend/      # Same-origin BFF Route Handler proxy
│       ├── app/                  # Discover (/), /library, /curator, /billing, /auth
│       └── components/           # AppShell + Telemetry Dialog, NativeDialog, MediaCard
├── docker-compose.yml            # PostgreSQL 16 + Redis 7 + NestJS API + Next.js Web
└── .env.example                  # Full environment variable reference
```

---

## Running Locally & With Docker

### Option 1: Zero-Docker Local Development (SQLite + Bounded LRU Cache)

```bash
# 1. Install dependencies for both API and Web
npm run install:all

# 2. Generate Prisma client, push SQLite schema, and seed demo users
npm run db:setup

# 3. Start NestJS API (http://localhost:4001) and Next.js Web (http://localhost:3001)
npm run dev:api
npm run dev:web
```

### Option 2: Full Production-Like Stack via Docker Compose (PostgreSQL 16 + Redis 7)

```bash
docker compose up --build
```

### Forwarding Live Stripe Test Webhooks Locally

```bash
stripe listen --forward-to http://localhost:4001/api/v1/billing/webhook
```

---

## Environment Configuration (Sandbox vs Live Mode)

CinePulse AI boots cleanly **out of the box with zero API keys** in transparent Sandbox Fallback Mode so anyone reviewing the repository can immediately exercise every feature. Adding real keys in `api/.env` (or Vercel Environment Variables) automatically promotes each provider to live mode:

| Variable | Where | Default / Sandbox Behavior | Live Mode |
|---|---|---|---|
| `DATABASE_URL` | `api` | `file:./dev.db` (or `/tmp/cinepulse.db` on Vercel) | PostgreSQL connection URI |
| `REDIS_URL` | `api` | Bounded LRU in-memory TTL cache | Distributed Redis tiered cache |
| `TMDB_API_KEY` | `api` | Curated 16-title TMDB-format catalog | Live TMDB v3 Search, Trending & Details |
| `GEMINI_API_KEY` | `api` | Deterministic library-aware Sandbox Curator | Live **Google Gemini 3.8 Flash** (`@google/genai`) |
| `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | `api` | Interactive Sandbox Checkout & Webhook Simulator | Live Stripe Test Checkout, Portal & Signed Webhooks |
| `BACKEND_INTERNAL_URL` | `web` | `http://localhost:4001` | Deployed NestJS API URL |

---

## Automated Test Suite

```bash
npm test
```

Runs Jest unit & resilience suites verifying:
- **`cache.service.spec.ts`** — TTL cache hits/misses, single-flight request coalescing under concurrent stampedes, and `X-Cache: STALE` failover on upstream errors.
- **`resilient-http.service.spec.ts`** — Exponential backoff retry on HTTP `503`, strict Zod rejection of corrupt external JSON, and circuit breaker tripping to `OPEN`.
- **`billing.service.spec.ts`** — Idempotent Stripe webhook replay deduplication, lifecycle state transitions (`ACTIVE` → `PAST_DUE` → `CANCELED`), and `SubscriptionGuard` enforcement.
