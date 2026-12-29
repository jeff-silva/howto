import { Elysia, t } from 'elysia';
import { count, desc, ilike } from 'drizzle-orm';
import { db } from '../../../db';
import { shopProduct } from '../../../schema';
import { paginatedResponse, parsePagination } from '../../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const { limit, offset, includes } = parsePagination(query);
      const search = query.search?.trim();

      const withRelations: { category?: true } = {};
      if (includes.has('category')) withRelations.category = true;

      const whereClause = search ? ilike(shopProduct.name, `%${search}%`) : undefined;

      const [data, countRows] = await Promise.all([
        db.query.shopProduct.findMany({
          where: whereClause,
          with: Object.keys(withRelations).length > 0 ? withRelations : undefined,
          orderBy: desc(shopProduct.createdAt),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(shopProduct).where(whereClause),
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
        summary: 'List or search shop products with pagination (?include=category)',
        tags: ['Shop'],
      },
    }
  );
