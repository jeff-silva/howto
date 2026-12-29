import { Elysia, t } from 'elysia';
import { sql } from '../../db';
import { CACHE_TTL_SEC, redis } from '../../redis';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query, set }) => {
      const eventId = query.event_id;
      const status = query.status;
      const limit = Math.min(Number(query.limit ?? 500), 1000);
      const cacheKey = `ticket:seats:${eventId}`;

      if (!status && CACHE_TTL_SEC > 0) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          set.headers['x-cache'] = 'HIT';
          return JSON.parse(cached);
        }
      }

      const rows = status
        ? await sql`
            select id, event_id, code, price, status, version
            from ticket_seat
            where event_id = ${eventId}::uuid and status = ${status}
            order by code asc
            limit ${limit}
          `
        : await sql`
            select id, event_id, code, price, status, version
            from ticket_seat
            where event_id = ${eventId}::uuid
            order by code asc
            limit ${limit}
          `;

      set.headers['x-cache'] = 'MISS';
      if (!status && CACHE_TTL_SEC > 0) {
        await redis.set(cacheKey, JSON.stringify(rows), 'EX', CACHE_TTL_SEC);
      }
      return rows;
    },
    {
      query: t.Object({
        event_id: t.String({ format: 'uuid' }),
        status: t.Optional(t.String()),
        limit: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List seats for an event (cached in Redis)',
        tags: ['Ticket'],
      },
    }
  );
