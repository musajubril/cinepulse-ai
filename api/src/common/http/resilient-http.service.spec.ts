import { z } from 'zod';
import { ResilientHttpService, UpstreamApiException } from './resilient-http.service';

describe('ResilientHttpService', () => {
  let service: ResilientHttpService;
  const originalFetch = global.fetch;

  beforeEach(() => {
    service = new ResilientHttpService();
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('retries transient 503 errors with backoff and succeeds once upstream recovers', async () => {
    let calls = 0;
    global.fetch = jest.fn(async () => {
      calls += 1;
      if (calls === 1) {
        return new Response('Upstream busy', { status: 503 });
      }
      return new Response(JSON.stringify({ id: 42, title: 'Parasite' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }) as unknown as typeof fetch;

    const schema = z.object({ id: z.number(), title: z.string() });
    const res = await service.fetchJson('https://api.example.test/movie/42', schema, {
      provider: 'tmdb-retry-test',
      maxRetries: 2,
      baseDelayMs: 10,
    });

    expect(res.data).toEqual({ id: 42, title: 'Parasite' });
    expect(res.attempts).toBe(2);
    expect(calls).toBe(2);
  });

  it('rejects malformed upstream JSON via Zod schema validation before app consumes it', async () => {
    global.fetch = jest.fn(async () =>
      new Response(JSON.stringify({ id: 'not-a-number', title: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const schema = z.object({ id: z.number().int(), title: z.string() });

    await expect(
      service.fetchJson('https://api.example.test/corrupt', schema, {
        provider: 'tmdb-schema-test',
        maxRetries: 2,
        baseDelayMs: 5,
      }),
    ).rejects.toMatchObject({
      code: 'UPSTREAM_SCHEMA_MISMATCH',
      retryable: false,
    });
  });

  it('trips the circuit breaker to OPEN after consecutive upstream failures', async () => {
    global.fetch = jest.fn(async () => new Response('down', { status: 502 })) as unknown as typeof fetch;
    const schema = z.object({ ok: z.boolean() });

    for (let i = 0; i < 2; i += 1) {
      await expect(
        service.fetchJson('https://api.example.test/down', schema, {
          provider: 'tmdb-cb-test',
          maxRetries: 0,
          failureThreshold: 2,
          cooldownMs: 30_000,
        }),
      ).rejects.toBeInstanceOf(UpstreamApiException);
    }

    // Next call must short-circuit immediately without hitting fetch
    const fetchCallsBefore = (global.fetch as jest.Mock).mock.calls.length;
    await expect(
      service.fetchJson('https://api.example.test/down', schema, {
        provider: 'tmdb-cb-test',
        maxRetries: 0,
        failureThreshold: 2,
        cooldownMs: 30_000,
      }),
    ).rejects.toMatchObject({ code: 'CIRCUIT_BREAKER_OPEN' });
    expect((global.fetch as jest.Mock).mock.calls.length).toBe(fetchCallsBefore);
    expect(service.getCircuitReport()['tmdb-cb-test'].state).toBe('OPEN');
  });
});
