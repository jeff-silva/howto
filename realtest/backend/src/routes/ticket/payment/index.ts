import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { PAYMENT_QUEUE_KEY, redis } from '../../../redis';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body, headers, set }) => {
      const idempotencyKey =
        headers['idempotency-key'] || body.idempotency_key || crypto.randomUUID();

      const existing = await sql`
        select id, reservation_id, idempotency_key, amount, status, created_at
        from ticket_payment
        where idempotency_key = ${idempotencyKey}
        limit 1
      `;
      if (existing.length > 0) {
        set.status = 200;
        return existing[0];
      }

      const resRows = await sql`
        select id, event_id, status, total, expires_at
        from ticket_reservation
        where id = ${body.reservation_id}::uuid
        limit 1
      `;

      if (resRows.length === 0) {
        set.status = 404;
        return { error: 'Reservation not found' };
      }

      const reservation = resRows[0];
      if (reservation.status !== 'pending') {
        set.status = 409;
        return { error: `Reservation is '${reservation.status}', cannot pay` };
      }

      if (new Date(reservation.expires_at) < new Date()) {
        set.status = 409;
        return { error: 'Reservation expired' };
      }

      const [payment] = await sql`
        insert into ticket_payment (reservation_id, idempotency_key, amount, status)
        values (
          ${reservation.id}::uuid,
          ${idempotencyKey},
          ${reservation.total},
          'processing'
        )
        on conflict (idempotency_key) do nothing
        returning id, reservation_id, idempotency_key, amount, status, created_at
      `;

      if (!payment) {
        const retryExisting = await sql`
          select id, reservation_id, idempotency_key, amount, status, created_at
          from ticket_payment
          where idempotency_key = ${idempotencyKey}
          limit 1
        `;
        return retryExisting[0];
      }

      await redis.lpush(
        PAYMENT_QUEUE_KEY,
        JSON.stringify({
          paymentId: payment.id,
          reservationId: reservation.id,
          eventId: reservation.event_id,
        })
      );

      set.status = 202;
      return payment;
    },
    {
      body: t.Object({
        reservation_id: t.String({ format: 'uuid' }),
        idempotency_key: t.Optional(t.String()),
      }),
      detail: {
        summary: 'Submit reservation payment (idempotent + async worker queue)',
        tags: ['Ticket'],
      },
    }
  );
