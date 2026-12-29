import Redis from 'ioredis';
import { sql } from './db';
import { PAYMENT_QUEUE_KEY, invalidateEventSeatsCache } from './redis';

const REDIS_URL = process.env.REDIS_URL || 'redis://redis:6379';
const workerRedis = new Redis(REDIS_URL);

let running = true;
process.on('SIGINT', () => {
  running = false;
});
process.on('SIGTERM', () => {
  running = false;
});

async function processPaymentQueue() {
  console.log('Ticket worker started: listening on', PAYMENT_QUEUE_KEY);
  while (running) {
    try {
      const item = await workerRedis.brpop(PAYMENT_QUEUE_KEY, 2);
      if (!item) continue;

      const job = JSON.parse(item[1]) as {
        paymentId: string;
        reservationId: string;
        eventId: string;
      };

      await sql.begin(async (tx) => {
        const resRows = await tx`
          select id, status
          from ticket_reservation
          where id = ${job.reservationId}::uuid
          for update
        `;

        if (resRows.length === 0 || resRows[0].status !== 'pending') {
          await tx`
            update ticket_payment
            set status = 'failed'
            where id = ${job.paymentId}::uuid
          `;
          return;
        }

        await tx`
          update ticket_reservation
          set status = 'paid'
          where id = ${job.reservationId}::uuid
        `;

        await tx`
          update ticket_seat s
          set status = 'sold', version = s.version + 1, updated_at = now()
          from ticket_reservation_seat rs
          where rs.reservation_id = ${job.reservationId}::uuid
            and rs.seat_id = s.id
        `;

        await tx`
          update ticket_payment
          set status = 'approved'
          where id = ${job.paymentId}::uuid
        `;
      });

      await invalidateEventSeatsCache(job.eventId);
    } catch (err) {
      console.error('Worker payment error:', err);
      await Bun.sleep(500);
    }
  }
}

async function expirePendingReservations() {
  while (running) {
    try {
      const expired = await sql.begin(async (tx) => {
        const rows = await tx`
          update ticket_reservation
          set status = 'expired'
          where id in (
            select id
            from ticket_reservation
            where status = 'pending' and expires_at < now()
            limit 100
            for update skip locked
          )
          returning id, event_id
        `;

        if (rows.length > 0) {
          const ids = rows.map((r) => r.id);
          await tx`
            update ticket_seat s
            set status = 'available', version = s.version + 1, updated_at = now()
            from ticket_reservation_seat rs
            where rs.reservation_id = any(${ids}::uuid[])
              and rs.seat_id = s.id
              and s.status = 'reserved'
          `;
        }

        return rows;
      });

      const eventIds = new Set(expired.map((r) => r.event_id as string));
      for (const eventId of eventIds) {
        await invalidateEventSeatsCache(eventId);
      }
    } catch (err) {
      console.error('Worker expiration error:', err);
    }

    await Bun.sleep(5000);
  }
}

async function closeExpiredAuctions() {
  while (running) {
    try {
      const closed = await sql`
        update auction_item
        set status = 'closed', version = version + 1
        where id in (
          select id
          from auction_item
          where status = 'open' and ends_at < now()
          limit 100
          for update skip locked
        )
        returning id
      `;
      for (const row of closed) {
        await workerRedis.del(`auction:item:${row.id}`);
      }
    } catch (err) {
      console.error('Worker auction close error:', err);
    }

    await Bun.sleep(5000);
  }
}

await Promise.all([
  processPaymentQueue(),
  expirePendingReservations(),
  closeExpiredAuctions(),
]);
