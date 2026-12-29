import { Elysia, t } from 'elysia';
import { sql } from '../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const limit = Math.min(Number(query.limit ?? 50), 200);
      return sql`
        select id, name, created_at
        from shop_category
        order by name asc
        limit ${limit}
      `;
    },
    {
      query: t.Object({
        limit: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List categories',
        tags: ['Categories'],
      },
    }
  );
