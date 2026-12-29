import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { CACHE_TTL_SEC, redis } from '../../../redis';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ params, set }) => {
      const cacheKey = `auction:item:${params.id}`;
      if (CACHE_TTL_SEC > 0) {
        const cached = await redis.get(cacheKey);
        if (cached) {
          set.headers['x-cache'] = 'HIT';
          return JSON.parse(cached);
        }
      }

      const items = await sql`
        select id, title, starting_price, current_price, highest_bidder_id, status, version, ends_at
        from auction_item
        where id = ${params.id}::uuid
        limit 1
      `;

      if (items.length === 0) {
        set.status = 404;
        return { error: 'Auction item not found' };
      }

      const recentBids = await sql`
        select id, customer_id, amount, created_at
        from auction_bid
        where item_id = ${params.id}::uuid
        order by created_at desc
        limit 10
      `;

      const payload = { ...items[0], recent_bids: recentBids };
      set.headers['x-cache'] = 'MISS';
      if (CACHE_TTL_SEC > 0) {
        await redis.set(cacheKey, JSON.stringify(payload), 'EX', CACHE_TTL_SEC);
      }
      return payload;
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: {
        summary: 'Get auction item details and recent bids (cached)',
        tags: ['Auction'],
      },
    }
  );
