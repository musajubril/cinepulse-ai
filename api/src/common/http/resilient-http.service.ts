import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';

export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

export interface CircuitRecord {
  state: CircuitState;
  consecutiveFailures: number;
  openedAt: number;
  totalCalls: number;
  totalErrors: number;
  totalRetries: number;
  lastLatencyMs: number;
  lastError?: string;
}

interface TokenBucket {
  tokens: number;
  maxTokens: number;
  refillRatePerMs: number;
  lastRefillAt: number;
}

export interface ProviderPolicy {
  provider: string;
  timeoutMs?: number;
  maxRetries?: number;
  baseDelayMs?: number;
  failureThreshold?: number;
  cooldownMs?: number;
  maxRequestsPerMinute?: number;
  headers?: Record<string, string>;
}

export class UpstreamApiException extends HttpException {
  constructor(
    public readonly provider: string,
    message: string,
    status: HttpStatus,
    public readonly retryable: boolean,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super({ message, code, retryable, provider, details }, status);
  }
}

@Injectable()
export class ResilientHttpService {
  private readonly logger = new Logger(ResilientHttpService.name);
  private readonly circuits = new Map<string, CircuitRecord>();
  private readonly buckets = new Map<string, TokenBucket>();

  private getOrCreateCircuit(provider: string): CircuitRecord {
    let record = this.circuits.get(provider);
    if (!record) {
      record = {
        state: 'CLOSED',
        consecutiveFailures: 0,
        openedAt: 0,
        totalCalls: 0,
        totalErrors: 0,
        totalRetries: 0,
        lastLatencyMs: 0,
      };
      this.circuits.set(provider, record);
    }
    return record;
  }

  private consumeRateLimitToken(provider: string, maxRequestsPerMinute?: number): void {
    if (!maxRequestsPerMinute) return;
    const now = Date.now();
    let bucket = this.buckets.get(provider);
    if (!bucket) {
      bucket = {
        tokens: maxRequestsPerMinute,
        maxTokens: maxRequestsPerMinute,
        refillRatePerMs: maxRequestsPerMinute / 60_000,
        lastRefillAt: now,
      };
      this.buckets.set(provider, bucket);
    }

    const elapsed = now - bucket.lastRefillAt;
    bucket.tokens = Math.min(bucket.maxTokens, bucket.tokens + elapsed * bucket.refillRatePerMs);
    bucket.lastRefillAt = now;

    if (bucket.tokens < 1) {
      throw new UpstreamApiException(
        provider,
        `Upstream rate-limit protection active for ${provider}. Please retry shortly.`,
        HttpStatus.TOO_MANY_REQUESTS,
        true,
        'UPSTREAM_RATE_GUARD',
      );
    }

    bucket.tokens -= 1;
  }

  async fetchJson<T>(
    url: string,
    schema: z.ZodType<T, z.ZodTypeDef, unknown>,
    policy: ProviderPolicy,
  ): Promise<{ data: T; latencyMs: number; attempts: number }> {
    const {
      provider,
      timeoutMs = 7000,
      maxRetries = 2,
      baseDelayMs = 250,
      failureThreshold = 4,
      cooldownMs = 30_000,
      maxRequestsPerMinute,
      headers = {},
    } = policy;

    const circuit = this.getOrCreateCircuit(provider);

    // Circuit Breaker check
    if (circuit.state === 'OPEN') {
      if (Date.now() - circuit.openedAt < cooldownMs) {
        throw new UpstreamApiException(
          provider,
          `${provider} circuit breaker is OPEN due to recent upstream failures.`,
          HttpStatus.SERVICE_UNAVAILABLE,
          true,
          'CIRCUIT_BREAKER_OPEN',
        );
      }
      circuit.state = 'HALF_OPEN';
    }

    this.consumeRateLimitToken(provider, maxRequestsPerMinute);

    const start = Date.now();
    let lastError: unknown;

    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      circuit.totalCalls += 1;
      try {
        const res = await fetch(url, {
          headers: {
            Accept: 'application/json',
            ...headers,
          },
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (res.status === 429 || (res.status >= 500 && res.status <= 599)) {
          const retryAfterHeader = res.headers.get('retry-after');
          const retryAfterMs = retryAfterHeader ? Number(retryAfterHeader) * 1000 : NaN;
          if (attempt < maxRetries) {
            circuit.totalRetries += 1;
            const jitterDelay = !Number.isNaN(retryAfterMs)
              ? Math.min(retryAfterMs, 5000)
              : Math.round(baseDelayMs * Math.pow(2, attempt) * (0.5 + Math.random() * 0.5));
            this.logger.warn(
              `[${provider}] HTTP ${res.status} on attempt ${attempt + 1}; retrying in ${jitterDelay}ms`,
            );
            await this.sleep(jitterDelay);
            continue;
          }
          throw new UpstreamApiException(
            provider,
            `${provider} returned HTTP ${res.status}`,
            HttpStatus.BAD_GATEWAY,
            true,
            'UPSTREAM_HTTP_ERROR',
          );
        }

        if (!res.ok) {
          throw new UpstreamApiException(
            provider,
            `${provider} rejected request with HTTP ${res.status}`,
            res.status === 404 ? HttpStatus.NOT_FOUND : HttpStatus.BAD_GATEWAY,
            false,
            'UPSTREAM_CLIENT_ERROR',
          );
        }

        const rawJson: unknown = await res.json();
        const parsed = schema.safeParse(rawJson);
        if (!parsed.success) {
          this.logger.error(
            `[${provider}] External API response failed Zod schema validation: ${parsed.error.issues
              .slice(0, 3)
              .map((i) => `${i.path.join('.')}: ${i.message}`)
              .join('; ')}`,
          );
          throw new UpstreamApiException(
            provider,
            `${provider} returned an unexpected payload format.`,
            HttpStatus.BAD_GATEWAY,
            false,
            'UPSTREAM_SCHEMA_MISMATCH',
            parsed.error.issues.slice(0, 3),
          );
        }

        const latencyMs = Date.now() - start;
        circuit.state = 'CLOSED';
        circuit.consecutiveFailures = 0;
        circuit.lastLatencyMs = latencyMs;
        circuit.lastError = undefined;
        return { data: parsed.data, latencyMs, attempts: attempt + 1 };
      } catch (err) {
        lastError = err;
        const isSchemaOrClientError =
          err instanceof UpstreamApiException && !err.retryable;

        if (isSchemaOrClientError) {
          circuit.totalErrors += 1;
          circuit.lastError = err.message;
          throw err;
        }

        if (attempt < maxRetries) {
          circuit.totalRetries += 1;
          const jitterDelay = Math.round(baseDelayMs * Math.pow(2, attempt) * (0.5 + Math.random() * 0.5));
          this.logger.warn(
            `[${provider}] Request error (${(err as Error).message}); retrying in ${jitterDelay}ms`,
          );
          await this.sleep(jitterDelay);
          continue;
        }
      }
    }

    // Record failure and trip circuit if threshold reached
    circuit.totalErrors += 1;
    circuit.consecutiveFailures += 1;
    circuit.lastError = (lastError as Error)?.message ?? 'Unknown upstream error';

    if (circuit.consecutiveFailures >= failureThreshold) {
      circuit.state = 'OPEN';
      circuit.openedAt = Date.now();
      this.logger.error(
        `[${provider}] Circuit breaker OPENED after ${circuit.consecutiveFailures} consecutive failures`,
      );
    }

    if (lastError instanceof UpstreamApiException) {
      throw lastError;
    }

    throw new UpstreamApiException(
      provider,
      `Failed to communicate with ${provider}: ${circuit.lastError}`,
      HttpStatus.BAD_GATEWAY,
      true,
      'UPSTREAM_NETWORK_ERROR',
    );
  }

  getCircuitReport(): Record<string, CircuitRecord> {
    const out: Record<string, CircuitRecord> = {};
    for (const [provider, rec] of this.circuits.entries()) {
      out[provider] = { ...rec };
    }
    return out;
  }

  resetCircuit(provider: string): void {
    this.circuits.delete(provider);
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
