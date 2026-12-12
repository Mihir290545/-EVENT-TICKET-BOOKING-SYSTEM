/* global __ENV, __VU, __ITER */
import http from 'k6/http';
import { check } from 'k6';

export const options = {
  scenarios: {
    login_1000_per_min: {
      executor: 'constant-arrival-rate',
      rate: 1000,
      timeUnit: '1m',
      duration: '30s',
      preAllocatedVUs: 25,
      maxVUs: 80,
    },
  },
};

const BASE_URL = __ENV.API_BASE_URL || 'http://localhost:4000/api';

export default function () {
  const payload = JSON.stringify({
    email: `perf.user.${__VU}.${__ITER}@example.com`,
    password: 'PerfPassword123',
  });

  const res = http.post(`${BASE_URL}/auth/login`, payload, {
    headers: { 'Content-Type': 'application/json' },
  });

  check(res, {
    'expected auth or rate-limit status': (r) => r.status === 401 || r.status === 429 || r.status === 200,
  });
}
