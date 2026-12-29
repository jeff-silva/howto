import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const limit = Math.min(Number(query.limit ?? 20), 500);
      const offset = Math.max(Number(query.offset ?? 0), 0);
      const search = query.search?.trim();
      const includeCategory = query.include === 'category';

      if (search) {
        return sql`
          select p.id, p.name, p.price, p.stock, p.created_at
          from shop_product p
          where p.name ilike ${'%' + search + '%'}
          limit ${limit}
          offset ${offset}
        `;
      }

      if (includeCategory) {
        return sql`
          select
            p.id,
            p.name,
            p.price,
            p.stock,
            json_build_object('id', c.id, 'name', c.name) as category
          from shop_product p
          left join shop_category c on c.id = p.category_id
          order by p.created_at desc
          limit ${limit}
          offset ${offset}
        `;
      }

      return sql`
        select id, name, price, stock, created_at
        from shop_product
        order by created_at desc
        limit ${limit}
        offset ${offset}
      `;
    },
    {
      query: t.Object({
        limit: t.Optional(t.String()),
        offset: t.Optional(t.String()),
        search: t.Optional(t.String()),
        include: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List or search shop products',
        tags: ['Shop'],
      },
    }
  );
