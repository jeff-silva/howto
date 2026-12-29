import { Elysia, t } from 'elysia';
import { and, asc, count, desc, eq, ilike } from 'drizzle-orm';
import { db } from '../../../db';
import { auctionBid, auctionItem } from '../../../schema';
import { paginatedResponse, parsePagination } from '../../../pagination';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const { limit, offset, includes } = parsePagination(query, 200);
      const search = query.search?.trim();

      const whereClause = search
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

      const [data, countRows] = await Promise.all([
        db.query.auctionItem.findMany({
          where: whereClause,
          with: Object.keys(withRelations).length > 0 ? withRelations : undefined,
          orderBy: asc(auctionItem.endsAt),
          limit,
          offset,
        }),
        db.select({ count: count() }).from(auctionItem).where(whereClause),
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
        summary: 'List or search open auction items with pagination (?include=highestBidder,bids)',
        tags: ['Auction'],
      },
    }
  );
