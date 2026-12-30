import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { CACHE_TTL_SEC, redis } from '../../../redis';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body, set }) => {
      const days = Math.max(body?.days ?? 30, 1);
      const cacheKey = `shop:report:sales:${days}`;

      if (CACHE_TTL_SEC > 0) {
        try {
          const cached = await redis.get(cacheKey);
          if (cached) {
            set.headers['x-cache'] = 'HIT';
            return JSON.parse(cached);
          }
        } catch {
          // Fail-open: fallback to Postgres if Redis is unavailable
        }
      }

      const rows = await sql`select * from shop_sales_report(${days}::int)`;
      set.headers['x-cache'] = 'MISS';

      if (CACHE_TTL_SEC > 0) {
        try {
          await redis.set(cacheKey, JSON.stringify(rows), 'EX', CACHE_TTL_SEC);
        } catch {
          // Non-fatal
        }
      }

      return rows;
    },
    {
      body: t.Optional(
        t.Object({
          days: t.Optional(t.Integer({ minimum: 1, default: 30 })),
        })
      ),
      detail: {
        summary: 'Heavy shop sales aggregation report (cached in Redis)',
        tags: ['Shop'],
      },
    }
  );
