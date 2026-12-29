import { Elysia, t } from 'elysia';
import { sql } from '../../../../db';
import { CACHE_TTL_SEC, redis } from '../../../../redis';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ params, set }) => {
      const cacheKey = `ticket:stats:${params.id}`;
      if (CACHE_TTL_SEC > 0) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          set.headers['x-cache'] = 'HIT';
          return JSON.parse(cached);
        }
      }

      const rows = await sql`
        select
          e.id as event_id,
          e.name as event_name,
          count(s.id)::int as total_seats,
          count(s.id) filter (where s.status = 'available')::int as available_seats,
          count(s.id) filter (where s.status = 'reserved')::int as reserved_seats,
          count(s.id) filter (where s.status = 'sold')::int as sold_seats,
          coalesce(sum(s.price) filter (where s.status = 'sold'), 0)::numeric(12, 2) as revenue
        from ticket_event e
        left join ticket_seat s on s.event_id = e.id
        where e.id = ${params.id}::uuid
        group by e.id, e.name
      `;

      if (rows.length === 0) {
        set.status = 404;
        return { error: 'Event not found' };
      }

      set.headers['x-cache'] = 'MISS';
      if (CACHE_TTL_SEC > 0) {
        await redis.set(cacheKey, JSON.stringify(rows[0]), 'EX', CACHE_TTL_SEC);
      }
      return rows[0];
    },
    {
      params: t.Object({
        id: t.String({ format: 'uuid' }),
      }),
      detail: {
        summary: 'Event occupancy and revenue stats',
        tags: ['Ticket'],
      },
    }
  );
