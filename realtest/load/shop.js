import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://api:3000';
const SCENARIO = (__ENV.SCENARIO || 'smoke').toLowerCase();
const VUS = Number(__ENV.VUS || 0);
const DURATION = __ENV.DURATION || '';

const SEARCH_TERMS = [
  'Keyboard',
  'Mouse',
  'Monitor',
  'Headset',
  'Chair',
  'Desk',
  'Laptop',
  'Webcam',
  'Hub',
  'SSD',
];

function buildScenarios() {
  switch (SCENARIO) {
    case 'smoke':
      return {
        smoke: {
          executor: 'constant-vus',
          vus: VUS || 3,
          duration: DURATION || '20s',
        },
      };
    case 'load':
      return {
        load: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '20s', target: VUS || 15 },
            { duration: DURATION || '1m', target: VUS || 15 },
            { duration: '15s', target: 0 },
          ],
        },
      };
    case 'stress':
      return {
        stress: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '20s', target: 15 },
            { duration: '30s', target: 35 },
            { duration: '30s', target: 60 },
            { duration: '30s', target: 90 },
            { duration: '20s', target: 0 },
          ],
        },
      };
    case 'spike':
      return {
        spike: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '15s', target: 5 },
            { duration: '10s', target: VUS || 80 },
            { duration: '30s', target: VUS || 80 },
            { duration: '15s', target: 5 },
            { duration: '10s', target: 0 },
          ],
        },
      };
    case 'soak':
      return {
        soak: {
          executor: 'ramping-vus',
          startVUs: 0,
          stages: [
            { duration: '30s', target: VUS || 12 },
            { duration: DURATION || '10m', target: VUS || 12 },
            { duration: '30s', target: 0 },
          ],
        },
      };
    default:
      throw new Error(`Unknown SCENARIO: ${SCENARIO}. Use smoke|load|stress|spike|soak`);
  }
}

export const options = {
  scenarios: buildScenarios(),
  thresholds: {
    http_req_failed: ['rate<0.02'],
    http_req_duration: ['p(95)<800', 'p(99)<2000'],
    'http_req_duration{endpoint:products_list}': ['p(95)<400'],
    'http_req_duration{endpoint:products_search}': ['p(95)<500'],
    'http_req_duration{endpoint:product_detail}': ['p(95)<300'],
    'http_req_duration{endpoint:products_embedded}': ['p(95)<500'],
    'http_req_duration{endpoint:create_order}': ['p(95)<600'],
    'http_req_duration{endpoint:sales_report}': ['p(95)<3000'],
  },
};

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function setup() {
  const prodRes = http.get(`${BASE_URL}/shop/product?limit=500`);
  const catRes = http.get(`${BASE_URL}/shop/category?limit=50`);
  const custRes = http.get(`${BASE_URL}/shop/customer?limit=200`);

  const products =
    prodRes.status === 200 && Array.isArray(prodRes.json()?.data)
      ? prodRes.json().data.map((r) => r.id)
      : [];
  const categories =
    catRes.status === 200 && Array.isArray(catRes.json()?.data)
      ? catRes.json().data.map((r) => r.id)
      : [];
  const customers =
    custRes.status === 200 && Array.isArray(custRes.json()?.data)
      ? custRes.json().data.map((r) => r.id)
      : [];

  if (products.length === 0 || customers.length === 0) {
    throw new Error(
      `Seed data missing (products=${products.length}, customers=${customers.length}). Run 02-schema.sql and 03-seed.sql first.`
    );
  }

  return { products, categories, customers };
}

export default function (data) {
  const r = Math.random();

  if (r < 0.40) {
    // 40%: Paginated product listing
    const page = 1 + Math.floor(Math.random() * 50);
    const res = http.get(
      `${BASE_URL}/shop/product?page=${page}&limit=20`,
      { tags: { endpoint: 'products_list' } }
    );
    check(res, {
      'list status 200': (resp) => resp.status === 200,
      'list returns paginated data': (resp) => {
        const body = resp.json();
        return Array.isArray(body?.data) && typeof body?.total === 'number' && typeof body?.pages === 'number';
      },
    });
  } else if (r < 0.60) {
    // 20%: Name search (trigram index)
    const term = pick(SEARCH_TERMS);
    const res = http.get(
      `${BASE_URL}/shop/product?search=${term}&limit=20`,
      { tags: { endpoint: 'products_search' } }
    );
    check(res, {
      'search status 200': (resp) => resp.status === 200,
      'search returns paginated data': (resp) => Array.isArray(resp.json()?.data),
    });
  } else if (r < 0.75) {
    // 15%: Product detail by real UUID
    const id = pick(data.products);
    const res = http.get(
      `${BASE_URL}/shop/product/${id}`,
      { tags: { endpoint: 'product_detail' } }
    );
    check(res, {
      'detail status 200': (resp) => resp.status === 200,
      'detail has id': (resp) => Boolean(resp.json()?.id),
    });
  } else if (r < 0.90) {
    // 15%: Product listing with category join
    const offset = Math.floor(Math.random() * 20) * 20;
    const res = http.get(
      `${BASE_URL}/shop/product?include=category&limit=20&offset=${offset}`,
      { tags: { endpoint: 'products_embedded' } }
    );
    check(res, {
      'embedded status 200': (resp) => resp.status === 200,
      'embedded has category': (resp) => {
        const data = resp.json()?.data;
        return Array.isArray(data) && data.length > 0 && data[0].category !== undefined;
      },
    });
  } else if (r < 0.97) {
    // 7%: Write path - atomic order creation
    const payload = JSON.stringify({
      customer_id: pick(data.customers),
      product_id: pick(data.products),
      quantity: 1 + Math.floor(Math.random() * 3),
    });
    const res = http.post(`${BASE_URL}/shop/order`, payload, {
      headers: { 'Content-Type': 'application/json' },
      tags: { endpoint: 'create_order' },
    });
    check(res, {
      'create_order status 201': (resp) => resp.status === 201,
      'create_order returns order_id': (resp) => Boolean(resp.json()?.order_id),
    });
  } else {
    // 3%: Heavy aggregation report
    const res = http.post(
      `${BASE_URL}/shop/report/sales`,
      JSON.stringify({ days: 30 }),
      {
        headers: { 'Content-Type': 'application/json' },
        tags: { endpoint: 'sales_report' },
      }
    );
    check(res, {
      'sales_report status 200': (resp) => resp.status === 200,
      'sales_report returns rows': (resp) => Array.isArray(resp.json()),
    });
  }

  sleep(0.3 + Math.random() * 0.7);
}
