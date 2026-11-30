// Authenticated dashboards: organizer metrics, admin metrics and the admin
// purchases listing. Logs in ONCE per role in setup (login is limited to
// 10/min per IP) and shares the session cookie with every VU.
//
//   k6 run -e PROFILE=smoke|light -e ADMIN_EMAIL=.. -e ADMIN_PASSWORD=.. \
//          -e ORG_EMAIL=.. -e ORG_PASSWORD=.. -e EVENT_ID=.. loadtests/dashboards.js
import http from 'k6/http'
import { check, sleep, fail } from 'k6'
import { BASE_URL, profile } from './lib/config.js'
import { trackStatus } from './lib/status.js'
import { summaryWriter } from './lib/summary.js'

const { name: PROFILE, scenario } = profile()

export const options = {
  scenarios: { dashboards: scenario },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:organizer_metrics}': ['p(95)<1000'],
    'http_req_duration{name:admin_metrics}': ['p(95)<1500'],
    'http_req_duration{name:admin_purchases}': ['p(95)<1000'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
}

function login(email, password) {
  const res = http.post(`${BASE_URL}/api/auth/login`, JSON.stringify({ email, password }), {
    headers: { 'Content-Type': 'application/json' },
  })
  if (res.status !== 200) fail(`login ${email} → ${res.status}`)
  const token = res.cookies.token && res.cookies.token[0] && res.cookies.token[0].value
  if (!token) fail(`login ${email} returned no session cookie`)
  return token
}

export function setup() {
  return {
    admin: login(__ENV.ADMIN_EMAIL, __ENV.ADMIN_PASSWORD),
    org: login(__ENV.ORG_EMAIL, __ENV.ORG_PASSWORD),
  }
}

export default function (tokens) {
  const jar = http.cookieJar()

  jar.set(BASE_URL, 'token', tokens.org)
  const org = http.get(`${BASE_URL}/api/metrics/organizer`, { tags: { name: 'organizer_metrics' } })
  trackStatus(org)
  check(org, { 'organizer metrics 200': (r) => r.status === 200 })
  sleep(1)

  jar.set(BASE_URL, 'token', tokens.admin)
  const admin = http.get(`${BASE_URL}/api/metrics/admin`, { tags: { name: 'admin_metrics' } })
  trackStatus(admin)
  check(admin, { 'admin metrics 200': (r) => r.status === 200 })
  sleep(1)

  const purchases = http.get(`${BASE_URL}/api/admin/events/${__ENV.EVENT_ID}/purchases`, {
    tags: { name: 'admin_purchases' },
  })
  trackStatus(purchases)
  check(purchases, { 'purchases 200': (r) => r.status === 200 })
  sleep(1)
}

export const handleSummary = summaryWriter('dashboards', PROFILE)
