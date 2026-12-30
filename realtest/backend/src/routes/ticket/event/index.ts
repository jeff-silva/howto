import { Elysia, t } from 'elysia';
import { and, asc, count, ilike, inArray, sql } from 'drizzle-orm';
import { db } from '../../../db';
import { ticketEvent } from '../../../schema';
import {
  MAX_PAGE,
  encodeCursor,
  getCachedCount,
  paginatedResponse,
  parsePagination,
} from '../../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query, set }) => {
      const { page, limit, offset, cursor, rawCursor, includes } = parsePagination(query, 200);
      const search = query.search?.trim();

      if (rawCursor && !cursor) {
        set.status = 400;
        return { error: 'Invalid cursor' };
      }

      if (!cursor && query.offset === undefined && page > MAX_PAGE) {
        set.status = 400;
        return { error: `Page exceeds MAX_PAGE (${MAX_PAGE}). Use ?cursor= or ?search= instead.` };
      }

      const withRelations: { seats?: { limit: number } } = {};
      if (includes.has('seats')) withRelations.seats = { limit: 20 };
      const withArg = Object.keys(withRelations).length > 0 ? withRelations : undefined;

      const baseWhere = search ? ilike(ticketEvent.name, `%${search}%`) : undefined;

      if (cursor) {
        const cursorWhere = sql`(${ticketEvent.startsAt}, ${ticketEvent.id}) > (${new Date(cursor.v)}, ${cursor.id}::uuid)`;
        const rows = await db.query.ticketEvent.findMany({
          where: baseWhere ? and(baseWhere, cursorWhere) : cursorWhere,
          with: withArg,
          orderBy: [asc(ticketEvent.startsAt), asc(ticketEvent.id)],
          limit: limit + 1,
        });

        const hasMore = rows.length > limit;
        const data = hasMore ? rows.slice(0, limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last ? encodeCursor(last.startsAt, last.id) : null;

        return paginatedResponse(data, null, limit, nextCursor);
      }

      const [idRows, total] = await Promise.all([
        db
          .select({ id: ticketEvent.id })
          .from(ticketEvent)
          .where(baseWhere)
          .orderBy(asc(ticketEvent.startsAt), asc(ticketEvent.id))
          .limit(limit)
          .offset(offset),
        getCachedCount('count:ticket_event', !search, async () => {
          const res = await db.select({ count: count() }).from(ticketEvent).where(baseWhere);
          return Number(res[0]?.count ?? 0);
        }),
      ]);

      const ids = idRows.map((r) => r.id);
      const data =
        ids.length === 0
          ? []
          : await db.query.ticketEvent.findMany({
              where: inArray(ticketEvent.id, ids),
              with: withArg,
              orderBy: [asc(ticketEvent.startsAt), asc(ticketEvent.id)],
            });

      const last = data[data.length - 1];
      const nextCursor =
        offset + data.length < total && last ? encodeCursor(last.startsAt, last.id) : null;

      return paginatedResponse(data, total, limit, nextCursor);
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        cursor: t.Optional(t.String()),
        search: t.Optional(t.String()),
        include: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search ticket events (hybrid page + cursor pagination)',
        tags: ['Ticket'],
      },
    }
  );
