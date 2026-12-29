import { Elysia, t } from 'elysia';
import { sql } from '../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ query }) => {
      const limit = Math.min(Number(query.limit ?? 50), 500);
      return sql`
        select id, name, email, created_at
        from app_customer
        limit ${limit}
      `;
    },
    {
      query: t.Object({
        limit: t.Optional(t.String()),
      }),
      detail: {
        summary: 'List shared app customers',
        tags: ['App'],
      },
    }
  );
