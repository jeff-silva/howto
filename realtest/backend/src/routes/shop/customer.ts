import { Elysia, t } from 'elysia';
import { and, asc, count, ilike, inArray, sql } from 'drizzle-orm';
import { db } from '../../db';
import { shopCustomer } from '../../schema';
import {
  MAX_PAGE,
  encodeCursor,
  getCachedCount,
  paginatedResponse,
  parsePagination,
} from '../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query, set }) => {
      const { page, limit, offset, cursor, rawCursor } = parsePagination(query);
      const search = query.search?.trim();

      if (rawCursor && !cursor) {
        set.status = 400;
        return { error: 'Invalid cursor' };
      }

      if (!cursor && query.offset === undefined && page > MAX_PAGE) {
        set.status = 400;
        return { error: `Page exceeds MAX_PAGE (${MAX_PAGE}). Use ?cursor= or ?search= instead.` };
      }

      const baseWhere = search ? ilike(shopCustomer.name, `%${search}%`) : undefined;

      if (cursor) {
        const cursorWhere = sql`(${shopCustomer.name}, ${shopCustomer.id}) > (${cursor.v}, ${cursor.id}::uuid)`;
        const rows = await db.query.shopCustomer.findMany({
          where: baseWhere ? and(baseWhere, cursorWhere) : cursorWhere,
          orderBy: [asc(shopCustomer.name), asc(shopCustomer.id)],
          limit: limit + 1,
        });

        const hasMore = rows.length > limit;
        const data = hasMore ? rows.slice(0, limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last ? encodeCursor(last.name, last.id) : null;

        return paginatedResponse(data, null, limit, nextCursor);
      }

      const [idRows, total] = await Promise.all([
        db
          .select({ id: shopCustomer.id })
          .from(shopCustomer)
          .where(baseWhere)
          .orderBy(asc(shopCustomer.name), asc(shopCustomer.id))
          .limit(limit)
          .offset(offset),
        getCachedCount('count:shop_customer', !search, async () => {
          const res = await db.select({ count: count() }).from(shopCustomer).where(baseWhere);
          return Number(res[0]?.count ?? 0);
        }),
      ]);

      const ids = idRows.map((r) => r.id);
      const data =
        ids.length === 0
          ? []
          : await db.query.shopCustomer.findMany({
              where: inArray(shopCustomer.id, ids),
              orderBy: [asc(shopCustomer.name), asc(shopCustomer.id)],
            });

      const last = data[data.length - 1];
      const nextCursor =
        offset + data.length < total && last ? encodeCursor(last.name, last.id) : null;

      return paginatedResponse(data, total, limit, nextCursor);
    },
    {
      query: t.Object({
        page: t.Optional(t.String()),
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        cursor: t.Optional(t.String()),
        search: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search shop customers (hybrid page + cursor pagination)',
        tags: ['Shop'],
      },
    }
  );
