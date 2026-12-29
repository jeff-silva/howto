import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ params, set }) => {
      const rows = await sql`
        select p.id, p.name, p.price, p.stock, p.category_id, p.created_at
        from shop_product p
        where p.id = ${params.id}
        limit 1
      `;

      if (rows.length === 0) {
        set.status = 404;
        return { error: 'Product not found' };
      }

      return rows[0];
    },
    {
      params: t.Object({
        id: t.String({ format: 'uuid' }),
      }),
      detail: {
        summary: 'Get shop product by ID',
        tags: ['Shop'],
      },
    }
  );
