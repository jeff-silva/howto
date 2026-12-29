import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const limit = Math.min(Number(query.limit ?? 20), 200);
      const offset = Math.max(Number(query.offset ?? 0), 0);
      const search = query.search?.trim();

      if (search) {
        return sql`
          select id, title, starting_price, current_price, status, version, ends_at
          from auction_item
          where status = 'open' and title ilike ${'%' + search + '%'}
          order by ends_at asc
          limit ${limit}
          offset ${offset}
        `;
      }

      return sql`
        select id, title, starting_price, current_price, status, version, ends_at
        from auction_item
        where status = 'open'
        order by ends_at asc
        limit ${limit}
        offset ${offset}
      `;
    },
    {
      query: t.Object({
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        search: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search open auction items',
        tags: ['Auction'],
      },
    }
  );
