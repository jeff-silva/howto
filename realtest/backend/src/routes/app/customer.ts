import { Elysia, t } from 'elysia';
import { asc, count, ilike } from 'drizzle-orm';
import { db } from '../../db';
import { appCustomer } from '../../schema';
import { paginatedResponse, parsePagination } from '../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const { limit, offset } = parsePagination(query);
      const search = query.search?.trim();
      const whereClause = search ? ilike(appCustomer.name, `%${search}%`) : undefined;

      const [data, countRows] = await Promise.all([
        db.query.appCustomer.findMany({
          where: whereClause,
          orderBy: asc(appCustomer.name),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(appCustomer).where(whereClause),
      ]);

      return paginatedResponse(data, countRows[0]?.count ?? 0, limit);
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        search: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search shared app customers with pagination',
        tags: ['App'],
      },
    }
  );
