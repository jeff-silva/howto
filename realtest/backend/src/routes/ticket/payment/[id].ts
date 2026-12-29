import { Elysia, t } from 'elysia';
import { sql } from '../../../db';

export default (app: Elysia) =>
  app.get(
    '/',
    async ({ params, set }) => {
      const rows = await sql`
        select id, reservation_id, idempotency_key, amount, status, created_at
        from ticket_payment
        where id = ${params.id}::uuid
        limit 1
      `;

      if (rows.length === 0) {
        set.status = 404;
        return { error: 'Payment not found' };
      }
      return rows[0];
    },
    {
      params: t.Object({ id: t.String({ format: 'uuid' }) }),
      detail: {
        summary: 'Get payment status',
        tags: ['Ticket'],
      },
    }
  );
