import { Elysia, t } from 'elysia';
import { asc, count, ilike } from 'drizzle-orm';
import { db } from '../../../db';
import { ticketEvent } from '../../../schema';
import { paginatedResponse, parsePagination } from '../../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const { limit, offset, includes } = parsePagination(query, 200);
      const search = query.search?.trim();
      const whereClause = search ? ilike(ticketEvent.name, `%${search}%`) : undefined;

      const withRelations: { seats?: { limit: number } } = {};
      if (includes.has('seats')) withRelations.seats = { limit: 20 };

      const [data, countRows] = await Promise.all([
        db.query.ticketEvent.findMany({
          where: whereClause,
          with: Object.keys(withRelations).length > 0 ? withRelations : undefined,
          orderBy: asc(ticketEvent.startsAt),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(ticketEvent).where(whereClause),
      ]);

      return paginatedResponse(data, countRows[0]?.count ?? 0, limit);
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        search: t.Optional(t.String()),
        include: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search ticket events with pagination (?include=seats)',
        tags: ['Ticket'],
      },
    }
  );
