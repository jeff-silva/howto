import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { redis } from '../../../redis';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body, set }) => {
      const result = await sql.begin(async (tx) => {
        const rows = await tx`
          select id, current_price, status, ends_at, version
          from auction_item
          where id = ${body.item_id}::uuid
          for update
        `;

        if (rows.length === 0) {
          return { error: 'Auction item not found', status: 404 as const };
        }

        const item = rows[0];
        if (item.status !== 'open' || new Date(item.ends_at) <= new Date()) {
          return { error: 'Auction is closed', status: 409 as const };
        }

        if (Number(body.amount) <= Number(item.current_price)) {
          return {
            error: `Bid must be higher than current_price (${item.current_price})`,
            current_price: item.current_price,
            status: 409 as const,
          };
        }

        const [bid] = await tx`
          insert into auction_bid (item_id, customer_id, amount)
          values (${body.item_id}::uuid, ${body.customer_id}::uuid, ${body.amount})
          returning id, item_id, customer_id, amount, created_at
        `;

        // Anti-sniping: extend ends_at by 30s if bid arrives in the last 10s
        const [updatedItem] = await tx`
          update auction_item
          set
            current_price = ${body.amount},
            highest_bidder_id = ${body.customer_id}::uuid,
            version = version + 1,
            ends_at = case
              when ends_at - now() < interval '10 seconds' then ends_at + interval '30 seconds'
              else ends_at
            end
          where id = ${body.item_id}::uuid
          returning id, current_price, highest_bidder_id, version, ends_at
        `;

        return { bid, item: updatedItem, status: 201 as const };
      });

      if ('error' in result) {
        set.status = result.status;
        return result;
      }

      try {
        await redis.del(`auction:item:${body.item_id}`);
      } catch {
        // Non-fatal cache invalidation
      }

      set.status = 201;
      return result;
    },
    {
      body: t.Object({
        item_id: t.String({ format: 'uuid' }),
        customer_id: t.String({ format: 'uuid' }),
        amount: t.Number({ minimum: 0.01 }),
      }),
      detail: {
        summary: 'Place a bid atomically on an auction item',
        tags: ['Auction'],
      },
    }
  );
