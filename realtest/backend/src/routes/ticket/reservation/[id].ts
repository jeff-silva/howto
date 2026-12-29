import { Elysia, t } from 'elysia';
import { sql } from '../../../db';
import { invalidateEventSeatsCache } from '../../../redis';

export default (app: Elysia) =>
  app
    .get(
      '/',
      async ({ params, set }) => {
        const rows = await sql`
          select
            r.id,
            r.customer_id,
            r.event_id,
            r.status,
            r.total,
            r.expires_at,
            r.created_at,
            coalesce(
              json_agg(
                json_build_object('seat_id', rs.seat_id, 'price', rs.price)
              ) filter (where rs.id is not null),
              '[]'::json
            ) as seats
          from ticket_reservation r
          left join ticket_reservation_seat rs on rs.reservation_id = r.id
          where r.id = ${params.id}::uuid
          group by r.id
        `;

        if (rows.length === 0) {
          set.status = 404;
          return { error: 'Reservation not found' };
        }
        return rows[0];
      },
      {
        params: t.Object({ id: t.String({ format: 'uuid' }) }),
        detail: { summary: 'Get reservation status and seats', tags: ['Ticket'] },
      }
    )
    .delete(
      '/',
      async ({ params, set }) => {
        const result = await sql.begin(async (tx) => {
          const rows = await tx`
            select id, event_id, status
            from ticket_reservation
            where id = ${params.id}::uuid
            for update
          `;

          if (rows.length === 0) {
            return { error: 'Reservation not found', status: 404 as const };
          }
          const reservation = rows[0];
          if (reservation.status !== 'pending') {
            return {
              error: `Cannot cancel reservation in status '${reservation.status}'`,
              status: 409 as const,
            };
          }

          await tx`
            update ticket_reservation
            set status = 'cancelled'
            where id = ${params.id}::uuid
          `;

          await tx`
            update ticket_seat s
            set status = 'available', version = s.version + 1, updated_at = now()
            from ticket_reservation_seat rs
            where rs.reservation_id = ${params.id}::uuid
              and rs.seat_id = s.id
              and s.status = 'reserved'
          `;

          return { id: reservation.id, event_id: reservation.event_id, status: 'cancelled' };
        });

        if ('error' in result) {
          set.status = result.status;
          return result;
        }

        await invalidateEventSeatsCache(result.event_id);
        return result;
      },
      {
        params: t.Object({ id: t.String({ format: 'uuid' }) }),
        detail: { summary: 'Cancel reservation and release seats', tags: ['Ticket'] },
      }
    );
