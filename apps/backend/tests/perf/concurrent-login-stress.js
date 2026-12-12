/* global __ENV, __VU */
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    concurrent_login_burst: {
      executor: 'per-vu-iterations',
      vus: 100,
      iterations: 10,
      maxDuration: '60s',
    },
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:4000/api';

export default function () {
  const payload = JSON.stringify({
    email: `stress.vu.${__VU}@example.com`,
    password: 'StressPassword123',
  });

  const res = http.post(`${BASE_URL}/auth/login`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'server stayed responsive (no 5xx)': (r) => r.status < 500,
  });
}
