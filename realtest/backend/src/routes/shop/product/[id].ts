import { Elysia, t } from 'elysia';
import { eq } from 'drizzle-orm';
import { db } from '../../../db';
import { shopProduct } from '../../../schema';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ params, set }) => {
      const rows = await db
        .select({
          id: shopProduct.id,
          name: shopProduct.name,
          price: shopProduct.price,
          stock: shopProduct.stock,
          category_id: shopProduct.categoryId,
          created_at: shopProduct.createdAt,
        })
        .from(shopProduct)
        .where(eq(shopProduct.id, params.id))
        .limit(1);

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
