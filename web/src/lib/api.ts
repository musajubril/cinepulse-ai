export interface ResponseMetaHeaders {
  cacheStatus: string | null;
  upstreamLatencyMs: number | null;
  dataSource: string | null;
  requestId: string | null;
  degraded: boolean;
}

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
    public readonly retryable: boolean,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<{ data: T; headers: ResponseMetaHeaders }> {
  const url = `/api/backend/${path.replace(/^\//, '')}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    credentials: 'include',
    cache: 'no-store',
  });

  const meta: ResponseMetaHeaders = {
    cacheStatus: res.headers.get('x-cache'),
    upstreamLatencyMs: res.headers.get('x-upstream-latency-ms')
      ? Number(res.headers.get('x-upstream-latency-ms'))
      : null,
    dataSource: res.headers.get('x-data-source'),
    requestId: res.headers.get('x-request-id'),
    degraded: res.headers.get('x-degraded-mode') === 'true',
  };

  const rawText = await res.text();
  const parsed = rawText ? JSON.parse(rawText) : {};

  if (!res.ok) {
    const err = parsed?.error;
    throw new ApiClientError(
      err?.message || `Request failed with status ${res.status}`,
      err?.statusCode || res.status,
      err?.code || 'API_ERROR',
      Boolean(err?.retryable),
      err?.details,
    );
  }

  return { data: parsed as T, headers: meta };
}
