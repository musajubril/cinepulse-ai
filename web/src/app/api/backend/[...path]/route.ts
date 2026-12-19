import { NextRequest, NextResponse } from 'next/server';

const BACKEND_BASE = (process.env.BACKEND_INTERNAL_URL || 'http://localhost:4001').replace(/\/$/, '');

const PASSTHROUGH_RESPONSE_HEADERS = [
  'content-type',
  'x-cache',
  'x-upstream-latency-ms',
  'x-data-source',
  'x-request-id',
  'x-response-time-ms',
  'x-degraded-mode',
  'x-ratelimit-remaining',
];

async function proxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const { path } = await context.params;
  const search = req.nextUrl.search || '';
  const targetUrl = `${BACKEND_BASE}/api/v1/${path.join('/')}${search}`;

  const headers = new Headers();
  const contentType = req.headers.get('content-type');
  if (contentType) headers.set('content-type', contentType);
  const cookie = req.headers.get('cookie');
  if (cookie) headers.set('cookie', cookie);
  const auth = req.headers.get('authorization');
  if (auth) headers.set('authorization', auth);
  const reqId = req.headers.get('x-request-id');
  if (reqId) headers.set('x-request-id', reqId);

  const method = req.method;
  const body = method !== 'GET' && method !== 'HEAD' ? await req.text() : undefined;

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers,
      body,
      cache: 'no-store',
    });

    const responseText = await upstream.text();
    const outHeaders = new Headers();
    for (const key of PASSTHROUGH_RESPONSE_HEADERS) {
      const val = upstream.headers.get(key);
      if (val) outHeaders.set(key, val);
    }

    const setCookies = upstream.headers.getSetCookie?.() ?? [];
    for (const c of setCookies) {
      outHeaders.append('set-cookie', c);
    }

    return new NextResponse(responseText, {
      status: upstream.status,
      headers: outHeaders,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error: {
          statusCode: 503,
          code: 'BACKEND_UNREACHABLE',
          message: 'NestJS API gateway is currently unreachable. Ensure the backend service is running.',
          retryable: true,
          details: (err as Error).message,
        },
      },
      { status: 503 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
