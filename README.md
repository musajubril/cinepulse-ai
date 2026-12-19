# CinePulse AI — AI-Powered Media & Cinema Companion

A senior-level full-stack SaaS portfolio application combining **TMDB structured cinema search**, **Google Gemini 3.8 Flash (Interactions API)** personalized recommendations & watch-night planning, and **Stripe Test-Mode subscription billing** with cryptographically verified, idempotent webhooks.

> **Stack:** Next.js 15 (App Router + BFF Route Handler Proxy) · NestJS 11 · TypeScript · Prisma ORM (SQLite local / PostgreSQL Docker) · Redis / LRU TTL Cache · `@google/genai` (Interactions API) · Stripe SDK · Zod · `class-validator`

---

## Senior Engineering Highlights

1. **Zero Secret Exposure (Strict BFF -> NestJS Proxy Pattern)**
   - Browser clients never talk to TMDB, Google Gemini, or Stripe directly.
   - Next.js exposes a same-origin BFF Route Handler (`/api/backend/[...path]`) that forwards HttpOnly JWT cookies and surfaces observability headers (`X-Cache`, `X-Upstream-Latency-Ms`, `X-Data-Source`, `X-Request-Id`, `X-Degraded-Mode`) from NestJS.
2. **Tiered TTL Caching + Single-Flight Stampede Protection + Stale Fallback**
   - `CacheService` connects to **Redis** when `REDIS_URL` is provided and degrades seamlessly to a bounded **LRU in-memory TTL cache** locally.
   - Concurrent cache misses on the same key coalesce onto a single upstream promise (preventing cache stampedes).
   - If TMDB times out or the circuit breaker trips, the backend automatically serves `X-Cache: STALE` shadow copies (`X-Degraded-Mode: true`) instead of failing the UI.
3. **Resilient External HTTP Client & Strict Runtime Schema Validation**
   - `ResilientHttpService` wraps upstream calls with per-provider **Token-Bucket rate limiting**, **Circuit Breaker** (`CLOSED` → `OPEN` → `HALF_OPEN`), **Exponential Backoff with Full Jitter** (respecting `Retry-After`), and strict **Zod schema validation** before external JSON ever enters domain services.
   - All incoming NestJS payloads are validated by `class-validator` + `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })`.
4. **Google Gemini 3.8 Flash Structured Output + Stateful Multi-Turn Refinement**
   - Uses `@google/genai` (`client.interactions.create`) with `response_format: { type: 'text', mime_type: 'application/json', schema }` + Zod post-validation, TMDB cross-enrichment for real poster art, and `previous_interaction_id` for stateful refinement turns.
5. **Production SaaS Billing Gate with Idempotent Stripe Webhooks**
   - `POST /api/v1/billing/webhook` verifies exact `rawBody` signatures via `stripe.webhooks.constructEvent(...)`.
   - Every `stripeEventId` is recorded in `StripeWebhookEvent` (`@unique`) inside a Prisma transaction so duplicate webhook deliveries are safely deduplicated.
   - AI endpoints are strictly protected by `@UseGuards(JwtAuthGuard, SubscriptionGuard)` + `@RequirePro()`.
   - Includes a clearly labeled **Sandbox Fallback Mode** when API keys are omitted so portfolio reviewers can immediately test search, curation, checkout, payment failures, cancellations, and idempotency replays locally.

---

## Quick Start (Zero Docker Required)

```bash
# 1. Install dependencies
npm run install:all

# 2. Initialize local SQLite database + seed Free & Pro demo accounts
npm run db:setup

# 3. Run NestJS API (port 4001) and Next.js Web (port 3001) in separate terminals
npm run dev:api
npm run dev:web
```

Open **http://localhost:3001**.

**Pre-seeded Reviewer Accounts** (password: `DemoPass123!`):
- **Free Tier:** `demo@cinepulse.dev` (AI Curator locked until upgraded on `/billing`)
- **Pro Tier:** `pro@cinepulse.dev` (Full Gemini AI Curator & Watch-Night Planner unlocked)

### Docker Compose (PostgreSQL 16 + Redis 7 + API + Web)

```bash
docker compose up --build
```

### Connecting Live API Keys & Stripe CLI

Copy `.env.example` to `api/.env` and set:
- `TMDB_API_KEY` — Live TMDB v3 key
- `GEMINI_API_KEY` — Google AI Studio key (`gemini-3.8-flash`)
- `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` — Stripe Test Mode credentials

Forward Stripe test webhooks locally:
```bash
stripe listen --forward-to http://localhost:4001/api/v1/billing/webhook
```

---

## Automated Tests

```bash
npm test
```

Covers:
- `CacheService`: TTL hits/misses, single-flight coalescing, stale-while-error failover.
- `ResilientHttpService`: Retry with exponential backoff on HTTP 503, Zod schema rejection on corrupt JSON, Circuit Breaker tripping to `OPEN`.
- `BillingService` & `SubscriptionGuard`: Stripe webhook idempotency deduplication, subscription lifecycle state transitions, and Pro access enforcement.
