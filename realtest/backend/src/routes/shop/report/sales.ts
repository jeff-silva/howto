import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body }) => {
      const days = Math.max(body?.days ?? 30, 1);
      return sql`select * from shop_sales_report(${days}::int)`;
    },
    {
      body: t.Optional(
        t.Object({
          days: t.Optional(t.Integer({ minimum: 1, default: 30 })),
        })
      ),
      detail: {
        summary: 'Heavy shop sales aggregation report',
        tags: ['Shop'],
      },
    }
  );
