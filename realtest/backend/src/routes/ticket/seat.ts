import { Elysia, t } from 'elysia';
import { and, asc, count, eq } from 'drizzle-orm';
import { db } from '../../db';
import { ticketSeat } from '../../schema';
import { paginatedResponse, parsePagination } from '../../pagination';
import { CACHE_TTL_SEC, redis } from '../../redis';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query, set }) => {
      const eventId = query.event_id;
      const status = query.status?.trim();
      const { page, limit, offset, includes } = parsePagination(
        { ...query, limit: query.limit ?? '100' },
        1000
      );

      const withRelations: { event?: true } = {};
      if (includes.has('event')) withRelations.event = true;

      const ver = CACHE_TTL_SEC > 0 ? (await redis.get(`ticket:seats:ver:${eventId}`)) ?? '0' : '0';
      const cacheKey = `ticket:seats:${eventId}:v${ver}:p${page}:l${limit}:o${offset}:s${status ?? 'all'}:i${[...includes].sort().join(',')}`;

      if (CACHE_TTL_SEC > 0) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          set.headers['x-cache'] = 'HIT';
          return JSON.parse(cached);
        }
      }

      const whereClause = status
        ? and(eq(ticketSeat.eventId, eventId), eq(ticketSeat.status, status))
        : eq(ticketSeat.eventId, eventId);

      const [data, countRows] = await Promise.all([
        db.query.ticketSeat.findMany({
          where: whereClause,
          with: Object.keys(withRelations).length > 0 ? withRelations : undefined,
          orderBy: asc(ticketSeat.code),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(ticketSeat).where(whereClause),
      ]);

      const payload = paginatedResponse(data, countRows[0]?.count ?? 0, limit);
      set.headers['x-cache'] = 'MISS';
      if (CACHE_TTL_SEC > 0) {
        await redis.set(cacheKey, JSON.stringify(payload), 'EX', CACHE_TTL_SEC);
      }
      return payload;
    },
    {
      query: t.Object({
        event_id: t.String({ format: 'uuid' }),
        status: t.Optional(t.String()),
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        include: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List seats for an event with pagination & Redis cache (?include=event)',
        tags: ['Ticket'],
      },
    }
  );
