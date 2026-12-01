// Anonymous buyer journey: list events → open one → read checkout config →
// look up tickets. Touches no write path, Mercado Pago or email.
//
//   k6 run -e PROFILE=smoke|load|stress|spike loadtests/public-browse.js
import http from 'k6/http'
import { check, sleep, fail } from 'k6'
import { BASE_URL, profile } from './lib/config.js'
import { trackStatus } from './lib/status.js'
import { summaryWriter } from './lib/summary.js'

const { name: PROFILE, scenario } = profile()

export const options = {
  scenarios: { browse: scenario },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:events_list}': ['p(95)<800'],
    'http_req_duration{name:event_detail}': ['p(95)<800'],
    'http_req_duration{name:checkout_config}': ['p(95)<500'],
    'http_req_duration{name:ticket_lookup}': ['p(95)<800'],
  },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
}

export function setup() {
  const res = http.get(`${BASE_URL}/api/events`)
  if (res.status !== 200) fail(`GET /api/events returned ${res.status}`)
  const ids = res.json().map((e) => e.id)
  if (ids.length === 0) fail('No approved events on the target to browse')
  return { eventIds: ids }
}

export default function (data) {
  const list = http.get(`${BASE_URL}/api/events`, { tags: { name: 'events_list' } })
  trackStatus(list)
  check(list, { 'list 200': (r) => r.status === 200 })
  sleep(1)

  const id = data.eventIds[Math.floor(Math.random() * data.eventIds.length)]
  const detail = http.get(`${BASE_URL}/api/events/${id}`, { tags: { name: 'event_detail' } })
  trackStatus(detail)
  check(detail, { 'detail 200': (r) => r.status === 200 })

  const config = http.get(`${BASE_URL}/api/config/checkout`, { tags: { name: 'checkout_config' } })
  trackStatus(config)
  check(config, { 'config 200': (r) => r.status === 200 })
  sleep(1)

  // Unknown buyer: exercises the lookup query path and returns an empty list.
  const dni = String(30000000 + Math.floor(Math.random() * 9999999))
  const lookup = http.get(
    `${BASE_URL}/api/tickets/lookup?email=k6-${__VU}-${__ITER}@example.com&dni=${dni}`,
    { tags: { name: 'ticket_lookup' } }
  )
  trackStatus(lookup)
  check(lookup, { 'lookup 200': (r) => r.status === 200 })
  sleep(1)
}

export const handleSummary = summaryWriter('public-browse', PROFILE)
