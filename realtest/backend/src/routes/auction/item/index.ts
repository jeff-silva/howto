import { Elysia, t } from 'elysia';
import { and, asc, count, desc, eq, ilike, inArray, sql } from 'drizzle-orm';
import { db } from '../../../db';
import { auctionBid, auctionItem } from '../../../schema';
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

      const baseWhere = search
        ? and(eq(auctionItem.status, 'open'), ilike(auctionItem.title, `%${search}%`))
        : eq(auctionItem.status, 'open');

      const withRelations: {
        highestBidder?: true;
        bids?: { orderBy: ReturnType<typeof desc>; limit: number };
      } = {};
      if (includes.has('highestBidder')) withRelations.highestBidder = true;
      if (includes.has('bids')) {
        withRelations.bids = { orderBy: desc(auctionBid.createdAt), limit: 5 };
      }
      const withArg = Object.keys(withRelations).length > 0 ? withRelations : undefined;

      if (cursor) {
        const cursorWhere = sql`(${auctionItem.endsAt}, ${auctionItem.id}) > (${new Date(cursor.v)}, ${cursor.id}::uuid)`;
        const rows = await db.query.auctionItem.findMany({
          where: and(baseWhere, cursorWhere),
          with: withArg,
          orderBy: [asc(auctionItem.endsAt), asc(auctionItem.id)],
          limit: limit + 1,
        });

        const hasMore = rows.length > limit;
        const data = hasMore ? rows.slice(0, limit) : rows;
        const last = data[data.length - 1];
        const nextCursor = hasMore && last ? encodeCursor(last.endsAt, last.id) : null;

        return paginatedResponse(data, null, limit, nextCursor);
      }

      const [idRows, total] = await Promise.all([
        db
          .select({ id: auctionItem.id })
          .from(auctionItem)
          .where(baseWhere)
          .orderBy(asc(auctionItem.endsAt), asc(auctionItem.id))
          .limit(limit)
          .offset(offset),
        getCachedCount('count:auction_item:open', !search, async () => {
          const res = await db.select({ count: count() }).from(auctionItem).where(baseWhere);
          return Number(res[0]?.count ?? 0);
        }),
      ]);

      const ids = idRows.map((r) => r.id);
      const data =
        ids.length === 0
          ? []
          : await db.query.auctionItem.findMany({
              where: inArray(auctionItem.id, ids),
              with: withArg,
              orderBy: [asc(auctionItem.endsAt), asc(auctionItem.id)],
            });

      const last = data[data.length - 1];
      const nextCursor =
        offset + data.length < total && last ? encodeCursor(last.endsAt, last.id) : null;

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
        summary: 'List or search open auction items (hybrid page + cursor pagination)',
        tags: ['Auction'],
      },
    }
  );
