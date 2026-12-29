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
  const itemRes = http.get(`${BASE_URL}/auction/item?limit=20`);

  const customers =
    custRes.status === 200 && Array.isArray(custRes.json()?.data)
      ? custRes.json().data.map((c) => c.id)
      : [];
  const items =
    itemRes.status === 200 && Array.isArray(itemRes.json()?.data)
      ? itemRes.json().data.map((i) => i.id)
      : [];

  if (customers.length === 0 || items.length === 0) {
    throw new Error('Auction seed missing. Run 06-auction-schema.sql and 07-auction-seed.sql');
  }

  return { customers, items };
}

export default function (data) {
  const itemId = pick(data.items);
  const customerId = pick(data.customers);
  const r = Math.random();

  if (r < 0.50) {
    const res = http.get(`${BASE_URL}/auction/item/${itemId}`, {
      tags: { endpoint: 'auction_item_detail' },
    });
    check(res, {
      'item detail 200': (resp) => resp.status === 200,
    });
  } else if (r < 0.70) {
    const res = http.get(`${BASE_URL}/auction/item?search=Watch&limit=20`, {
      tags: { endpoint: 'auction_item_list' },
    });
    check(res, {
      'item list 200': (resp) => resp.status === 200,
    });
  } else {
    const detailRes = http.get(`${BASE_URL}/auction/item/${itemId}`, {
      tags: { endpoint: 'auction_item_detail' },
    });
    if (detailRes.status === 200) {
      const currentPrice = Number(detailRes.json().current_price || 0);
      const bidRes = http.post(
        `${BASE_URL}/auction/bid`,
        JSON.stringify({
          item_id: itemId,
          customer_id: customerId,
          amount: Number((currentPrice + 5).toFixed(2)),
        }),
        {
          headers: { 'Content-Type': 'application/json' },
          tags: { endpoint: 'auction_bid' },
        }
      );
      // 201 = winning bid, 409 = outbid concurrently
      check(bidRes, {
        'bid 201 or 409': (resp) => resp.status === 201 || resp.status === 409,
      });
    }
  }

  sleep(0.2 + Math.random() * 0.5);
}
