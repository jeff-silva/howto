import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://api:3000';
const SCENARIO = (__ENV.SCENARIO || 'smoke').toLowerCase();
const VUS = Number(__ENV.VUS || 0);
const DURATION = __ENV.DURATION || '';

function buildScenarios() {
  switch (SCENARIO) {
    case 'smoke':
      return {
        smoke: { executor: 'constant-vus', vus: VUS || 3, duration: DURATION || '20s' },
      };
    case 'load':
      return {
        load: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '15s', target: VUS || 20 },
            { duration: DURATION || '1m', target: VUS || 20 },
            { duration: '10s', target: 0 },
          ],
        },
      };
    case 'spike':
      return {
        spike: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '10s', target: 5 },
            { duration: '10s', target: VUS || 80 },
            { duration: '30s', target: VUS || 80 },
            { duration: '10s', target: 0 },
          ],
        },
      };
    default:
      return {
        stress: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '20s', target: 20 },
            { duration: '30s', target: 50 },
            { duration: '30s', target: 90 },
            { duration: '15s', target: 0 },
          ],
        },
      };
  }
}

export const options = {
  scenarios: buildScenarios(),
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<500', 'p(99)<1500'],
  },
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function setup() {
  const custRes = http.get(`${BASE_URL}/app/customer?limit=200`);
  const evtRes = http.get(`${BASE_URL}/ticket/event?limit=20`);

  const customers =
    custRes.status === 200 && Array.isArray(custRes.json()?.data)
      ? custRes.json().data.map((c) => c.id)
      : [];
  const events =
    evtRes.status === 200 && Array.isArray(evtRes.json()?.data)
      ? evtRes.json().data.map((e) => e.id)
      : [];

  if (customers.length === 0 || events.length === 0) {
    throw new Error('Ticket seed missing. Run 04-ticket-schema.sql and 05-ticket-seed.sql');
  }

  return { customers, events };
}

export default function (data) {
  const eventId = pick(data.events);
  const customerId = pick(data.customers);
  const r = Math.random();

  if (r < 0.50) {
    // 50%: Read seat map (tests Redis cache vs Postgres)
    const res = http.get(`${BASE_URL}/ticket/seat?event_id=${eventId}`, {
      tags: { endpoint: 'ticket_seat_map' },
    });
    check(res, {
      'seat map 200': (resp) => resp.status === 200,
      'seat map array': (resp) => Array.isArray(resp.json()?.data),
    });
  } else if (r < 0.65) {
    // 15%: Event stats aggregation
    const res = http.get(`${BASE_URL}/ticket/event/${eventId}/stats`, {
      tags: { endpoint: 'ticket_event_stats' },
    });
    check(res, {
      'event stats 200': (resp) => resp.status === 200,
    });
  } else if (r < 0.75) {
    // 10%: Search events
    const res = http.get(`${BASE_URL}/ticket/event?search=Rock&limit=20`, {
      tags: { endpoint: 'ticket_event_search' },
    });
    check(res, {
      'event search 200': (resp) => resp.status === 200,
    });
  } else {
    // 25%: Reserve 1-2 available seats, then either pay or cancel
    const seatsRes = http.get(
      `${BASE_URL}/ticket/seat?event_id=${eventId}&status=available&limit=30`,
      { tags: { endpoint: 'ticket_seat_available' } }
    );
    const available =
      seatsRes.status === 200 && Array.isArray(seatsRes.json()?.data)
        ? seatsRes.json().data
        : [];
    if (available.length > 0) {
      const seat1 = pick(available).id;
      const seat2 = available.length > 1 && Math.random() < 0.4 ? pick(available).id : null;
      const seatIds = seat2 && seat2 !== seat1 ? [seat1, seat2] : [seat1];

      const resvRes = http.post(
        `${BASE_URL}/ticket/reservation`,
        JSON.stringify({ customer_id: customerId, event_id: eventId, seat_ids: seatIds }),
        {
          headers: { 'Content-Type': 'application/json' },
          tags: { endpoint: 'ticket_reserve' },
        }
      );

      // 201 = reserved, 409 = another VU grabbed the seat first (expected contention!)
      check(resvRes, {
        'reserve 201 or 409': (resp) => resp.status === 201 || resp.status === 409,
      });

      if (resvRes.status === 201) {
        const reservationId = resvRes.json().reservation.id;
        sleep(0.2 + Math.random() * 0.4);

        if (Math.random() < 0.7) {
          const payRes = http.post(
            `${BASE_URL}/ticket/payment`,
            JSON.stringify({ reservation_id: reservationId }),
            {
              headers: {
                'Content-Type': 'application/json',
                'Idempotency-Key': `k6-${reservationId}`,
              },
              tags: { endpoint: 'ticket_pay' },
            }
          );
          check(payRes, {
            'pay 202 or 200': (resp) => resp.status === 202 || resp.status === 200,
          });
        } else {
          const delRes = http.del(`${BASE_URL}/ticket/reservation/${reservationId}`, null, {
            tags: { endpoint: 'ticket_cancel' },
          });
          check(delRes, {
            'cancel 200': (resp) => resp.status === 200,
          });
        }
      }
    }
  }

  sleep(0.2 + Math.random() * 0.5);
}
