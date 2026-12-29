import { Elysia, t } from 'elysia';
import { asc, count, ilike } from 'drizzle-orm';
import { db } from '../../db';
import { shopCategory } from '../../schema';
import { paginatedResponse, parsePagination } from '../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const { limit, offset, includes } = parsePagination(query, 200);
      const search = query.search?.trim();
      const whereClause = search ? ilike(shopCategory.name, `%${search}%`) : undefined;

      const withRelations: { products?: { limit: number } } = {};
      if (includes.has('products')) withRelations.products = { limit: 10 };

      const [data, countRows] = await Promise.all([
        db.query.shopCategory.findMany({
          where: whereClause,
          with: Object.keys(withRelations).length > 0 ? withRelations : undefined,
          orderBy: asc(shopCategory.name),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(shopCategory).where(whereClause),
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
        summary: 'List or search shop categories with pagination (?include=products)',
        tags: ['Shop'],
      },
    }
  );
