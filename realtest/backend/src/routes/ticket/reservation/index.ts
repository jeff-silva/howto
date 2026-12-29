import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { invalidateEventSeatsCache } from '../../../redis';

export default (app: Elysia) =>
  app.post(
    '/',
    async ({ body, set }) => {
      const seatIds = [...new Set(body.seat_ids)].sort();
      const ttlMinutes = Math.max(body.ttl_minutes ?? 5, 1);

      const result = await sql.begin(async (tx) => {
        // Lock seats in deterministic order to avoid deadlocks
        const seats = await tx`
          select id, price, status
          from ticket_seat
          where event_id = ${body.event_id}::uuid
            and id = any(${seatIds}::uuid[])
          order by id asc
          for update
        `;

        if (seats.length !== seatIds.length) {
          return { error: 'One or more seats not found for this event', status: 404 as const };
        }

        const unavailable = seats.filter((s) => s.status !== 'available');
        if (unavailable.length > 0) {
          return {
            error: 'One or more seats are no longer available',
            unavailable_seat_ids: unavailable.map((s) => s.id),
            status: 409 as const,
          };
        }

        const total = seats.reduce((acc, s) => acc + Number(s.price), 0);

        const [reservation] = await tx`
          insert into ticket_reservation (customer_id, event_id, status, total, expires_at)
          values (
            ${body.customer_id}::uuid,
            ${body.event_id}::uuid,
            'pending',
            ${total},
            now() + make_interval(mins => ${ttlMinutes})
          )
          returning id, customer_id, event_id, status, total, expires_at, created_at
        `;

        for (const seat of seats) {
          await tx`
            insert into ticket_reservation_seat (reservation_id, seat_id, price)
            values (${reservation.id}::uuid, ${seat.id}::uuid, ${seat.price})
          `;
        }

        await tx`
          update ticket_seat
          set status = 'reserved', version = version + 1, updated_at = now()
          where id = any(${seatIds}::uuid[])
        `;

        return { reservation, seat_ids: seatIds, status: 201 as const };
      });

      if ('error' in result) {
        set.status = result.status;
        return result;
      }

      await invalidateEventSeatsCache(body.event_id);
      set.status = 201;
      return result;
    },
    {
      body: t.Object({
        customer_id: t.String({ format: 'uuid' }),
        event_id: t.String({ format: 'uuid' }),
        seat_ids: t.Array(t.String({ format: 'uuid' }), { minItems: 1, maxItems: 10 }),
        ttl_minutes: t.Optional(t.Integer({ minimum: 1, maximum: 30 })),
      }),
      detail: {
        summary: 'Reserve one or more seats atomically',
        tags: ['Ticket'],
      },
    }
  );
