import { Elysia, t } from 'elysia';
import { sql } from '../../db';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body, set }) => {
      const rows = await sql`
        select * from shop_create_order(
          ${body.customer_id}::uuid,
          ${body.product_id}::uuid,
          ${body.quantity}::int
        )
      `;
      set.status = 201;
      return rows[0];
    },
    {
      body: t.Object({
        customer_id: t.String({ format: 'uuid' }),
        product_id: t.String({ format: 'uuid' }),
        quantity: t.Integer({ minimum: 1, default: 1 }),
      }),
      detail: {
        summary: 'Create shop order atomically',
        tags: ['Shop'],
      },
    }
  );
