import { Elysia } from 'elysia';
import { swagger } from '@elysiajs/swagger';
import { autoload } from 'elysia-autoload';
import { httpRequestDuration, httpRequestsTotal } from './metrics';

const app = new Elysia()
  .derive(() => ({ _startedAt: performance.now() }))
  .onRequest(({ request, set }) => {
    set.headers['access-control-allow-origin'] = '*';
    set.headers['access-control-allow-methods'] = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
    set.headers['access-control-allow-headers'] = 'Content-Type, Authorization';
    if (request.method === 'OPTIONS') {
      set.status = 204;
      return '';
    }
  })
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
  )
  .listen(3000);

console.log(`Elysia running at http://${app.server?.hostname}:${app.server?.port}`);
