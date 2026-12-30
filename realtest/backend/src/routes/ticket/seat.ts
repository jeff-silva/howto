import { Elysia, t } from 'elysia';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db';
import { ticketSeat } from '../../schema';
import {
  MAX_PAGE,
  encodeCursor,
  paginatedResponse,
  parsePagination,
} from '../../pagination';
import { CACHE_TTL_SEC, redis } from '../../redis';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query, set }) => {
      const eventId = query.event_id;
      const status = query.status?.trim();
      const { page, limit, offset, cursor, rawCursor, includes } = parsePagination(
        { ...query, limit: query.limit ?? '100' },
        1000
      );

      if (rawCursor && !cursor) {
        set.status = 400;
        return { error: 'Invalid cursor' };
      }

      if (!cursor && query.offset === undefined && page > MAX_PAGE) {
        set.status = 400;
        return { error: `Page exceeds MAX_PAGE (${MAX_PAGE}). Use ?cursor= instead.` };
      }

      const withRelations: { event?: true } = {};
      if (includes.has('event')) withRelations.event = true;
      const withArg = Object.keys(withRelations).length > 0 ? withRelations : undefined;

      const ver = CACHE_TTL_SEC > 0 ? (await redis.get(`ticket:seats:ver:${eventId}`)) ?? '0' : '0';
      const cacheKey = `ticket:seats:${eventId}:v${ver}:c${rawCursor ?? ''}:p${page}:l${limit}:o${offset}:s${status ?? 'all'}:i${[...includes].sort().join(',')}`;

      if (CACHE_TTL_SEC > 0) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          set.headers['x-cache'] = 'HIT';
          return JSON.parse(cached);
        }
      }

      const baseWhere = status
        ? and(eq(ticketSeat.eventId, eventId), eq(ticketSeat.status, status))
        : eq(ticketSeat.eventId, eventId);

      let payload;
      if (cursor) {
        const cursorWhere = sql`(${ticketSeat.code}, ${ticketSeat.id}) > (${cursor.v}, ${cursor.id}::uuid)`;
        const rows = await db.query.ticketSeat.findMany({
          where: and(baseWhere, cursorWhere),
          with: withArg,
          orderBy: [asc(ticketSeat.code), asc(ticketSeat.id)],
          limit: limit + 1,
        });

        const hasMore = rows.length > limit;
        const data = hasMore ? rows.slice(0, limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last ? encodeCursor(last.code, last.id) : null;
        payload = paginatedResponse(data, null, limit, nextCursor);
      } else {
        const [idRows, countRows] = await Promise.all([
          db
            .select({ id: ticketSeat.id })
            .from(ticketSeat)
            .where(baseWhere)
            .orderBy(asc(ticketSeat.code), asc(ticketSeat.id))
            .limit(limit)
            .offset(offset),
          db.select({ count: count() }).from(ticketSeat).where(baseWhere),
        ]);

        const total = Number(countRows[0]?.count ?? 0);
        const ids = idRows.map((r) => r.id);
        const data =
          ids.length === 0
            ? []
            : await db.query.ticketSeat.findMany({
                where: inArray(ticketSeat.id, ids),
                with: withArg,
                orderBy: [asc(ticketSeat.code), asc(ticketSeat.id)],
              });

        const last = data[data.length - 1];
        const nextCursor =
          offset + data.length < total && last ? encodeCursor(last.code, last.id) : null;
        payload = paginatedResponse(data, total, limit, nextCursor);
      }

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
        cursor: t.Optional(t.String()),
        include: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List seats for an event (hybrid page + cursor pagination + Redis cache)',
        tags: ['Ticket'],
      },
    }
  );
