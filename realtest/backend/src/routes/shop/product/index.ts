import { Elysia, t } from 'elysia';
import { and, count, desc, ilike, inArray, sql } from 'drizzle-orm';
import { db } from '../../../db';
import { shopProduct } from '../../../schema';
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
      const { page, limit, offset, cursor, rawCursor, includes } = parsePagination(query);
      const search = query.search?.trim();

      if (rawCursor && !cursor) {
        set.status = 400;
        return { error: 'Invalid cursor' };
      }

      if (!cursor && query.offset === undefined && page > MAX_PAGE) {
        set.status = 400;
        return { error: `Page exceeds MAX_PAGE (${MAX_PAGE}). Use ?cursor= or ?search= instead.` };
      }

      const withRelations: { category?: true } = {};
      if (includes.has('category')) withRelations.category = true;
      const withArg = Object.keys(withRelations).length > 0 ? withRelations : undefined;

      const baseWhere = search ? ilike(shopProduct.name, `%${search}%`) : undefined;

      if (cursor) {
        const cursorWhere = sql`(${shopProduct.createdAt}, ${shopProduct.id}) < (${new Date(cursor.v)}, ${cursor.id}::uuid)`;
        const rows = await db.query.shopProduct.findMany({
          where: baseWhere ? and(baseWhere, cursorWhere) : cursorWhere,
          with: withArg,
          orderBy: [desc(shopProduct.createdAt), desc(shopProduct.id)],
          limit: limit + 1,
        });

        const hasMore = rows.length > limit;
        const data = hasMore ? rows.slice(0, limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last ? encodeCursor(last.createdAt, last.id) : null;

        return paginatedResponse(data, null, limit, nextCursor);
      }

      // Deferred join: paginate index-only IDs first, then hydrate full rows
      const [idRows, total] = await Promise.all([
        db
          .select({ id: shopProduct.id })
          .from(shopProduct)
          .where(baseWhere)
          .orderBy(desc(shopProduct.createdAt), desc(shopProduct.id))
          .limit(limit)
          .offset(offset),
        getCachedCount('count:shop_product', !search, async () => {
          const res = await db.select({ count: count() }).from(shopProduct).where(baseWhere);
          return Number(res[0]?.count ?? 0);
        }),
      ]);

      const ids = idRows.map((r) => r.id);
      const data =
        ids.length === 0
          ? []
          : await db.query.shopProduct.findMany({
              where: inArray(shopProduct.id, ids),
              with: withArg,
              orderBy: [desc(shopProduct.createdAt), desc(shopProduct.id)],
            });

      const last = data[data.length - 1];
      const nextCursor =
        offset + data.length < total && last ? encodeCursor(last.createdAt, last.id) : null;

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
        summary: 'List or search shop products (hybrid page + cursor pagination)',
        tags: ['Shop'],
      },
    }
  );
