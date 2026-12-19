export interface UserProfile {
  id: string;
  email: string;
  name: string;
  plan: 'FREE' | 'PRO' | string;
  subscriptionStatus: 'INACTIVE' | 'ACTIVE' | 'TRIALING' | 'PAST_DUE' | 'CANCELED' | string;
  currentPeriodEnd: string | null;
  createdAt: string;
}

export interface MediaItem {
  id: number;
  mediaType: 'movie' | 'tv';
  title: string;
  overview: string;
  posterUrl: string | null;
  backdropUrl: string | null;
  posterPath: string | null;
  releaseYear: string;
  voteAverage: number;
  voteCount: number;
  genres: string[];
  originalLanguage: string;
}

export interface MediaDetail extends MediaItem {
  tagline: string;
  runtimeMinutes: number | null;
  seasons: number | null;
  status: string;
  directorOrCreator: string;
  cast: Array<{ id: number; name: string; character: string }>;
  similar: MediaItem[];
}

export interface LibraryEntry {
  id: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv';
  title: string;
  posterPath: string | null;
  posterUrl: string | null;
  releaseYear: string;
  genres: string[];
  voteAverage: number;
  status: 'WATCHLIST' | 'WATCHED';
  userRating: number | null;
  moodTags: string[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface BillingStatusResponse {
  billingMode: 'stripe_test' | 'sandbox';
  sandboxAllowed: boolean;
  plan: string;
  subscriptionStatus: string;
  isProActive: boolean;
  currentPeriodEnd: string | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  proPriceMonthlyUsd: number;
  webhookEvents: Array<{
    id: string;
    stripeEventId: string;
    eventType: string;
    source: string;
    status: string;
    summary: string;
    processedAt: string;
  }>;
}

export interface TelemetryResponse {
  service: string;
  timestamp: string;
  modes: {
    tmdb: string;
    gemini: string;
    geminiModel: string;
    stripe: string;
  };
  cache: {
    backend: 'redis' | 'memory';
    redisConnected: boolean;
    hits: number;
    misses: number;
    staleHits: number;
    coalescedRequests: number;
    hitRatioPercent: number;
    memoryEntries: number;
  };
  circuits: Record<
    string,
    {
      state: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
      consecutiveFailures: number;
      totalCalls: number;
      totalErrors: number;
      totalRetries: number;
      lastLatencyMs: number;
      lastError?: string;
    }
  >;
}
