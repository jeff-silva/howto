import { Elysia } from 'elysia';
import { swagger } from '@elysiajs/swagger';
import { autoload } from 'elysia-autoload';
import { httpRequestDuration, httpRequestsTotal } from './metrics';
import { redis } from './redis';

const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX || 0);

const app = new Elysia()
  .derive(() => ({ _startedAt: performance.now() }))
  .onAfterResponse(({ path, request, set, _startedAt }) => {
    if (!path || path === '/metrics' || path.startsWith('/swagger')) {
      return;
    }
    const durationSec = (performance.now() - (_startedAt ?? performance.now())) / 1000;
    const status = String(set.status ?? 200);
    httpRequestDuration.observe({ method: request.method, route: path, status }, durationSec);
    httpRequestsTotal.inc({ method: request.method, route: path, status });
  })
  .use(
    swagger({
      specPath: '/',
      documentation: {
        info: {
          title: 'Realtest Load Lab API',
          version: '1.0.0',
          description: 'File-based Elysia + Bun + PostgreSQL API for load testing',
        },
      },
    })
  )
  .use(
    autoload({
      dir: './routes',
      prefix: '',
    })
  );

const server = Bun.serve({
  port: 3000,
  async fetch(req) {
    const origin = req.headers.get('origin') || '*';
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin,
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD',
          'Access-Control-Allow-Headers': '*',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    if (RATE_LIMIT_MAX > 0) {
      const url = new URL(req.url);
      if (url.pathname !== '/metrics' && url.pathname !== '/health') {
        const ip = req.headers.get('x-forwarded-for') || 'local';
        const key = `ratelimit:${ip}:${Math.floor(Date.now() / 10000)}`;
        const count = await redis.incr(key);
        if (count === 1) await redis.expire(key, 10);
        if (count > RATE_LIMIT_MAX) {
          return new Response(JSON.stringify({ error: 'Too Many Requests' }), {
            status: 429,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': origin,
              'Retry-After': '10',
            },
          });
        }
      }
    }

    const res = await app.fetch(req);
    const headers = new Headers(res.headers);
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS, HEAD');
    headers.set('Access-Control-Allow-Headers', '*');
    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  },
});

console.log(`Elysia running at http://${server.hostname}:${server.port}`);
