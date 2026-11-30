// Reservation rate-limit probe. Fires N reservation attempts back to back from
// this machine and records how many are accepted (201) vs throttled (429).
// With SPOOF_XFF=1 every attempt carries a different X-Forwarded-For value, to
// check whether the limiter can be bypassed by forging the client IP.
// Every accepted reservation is cancelled right away to release the stock.
// No Mercado Pago or email is involved in this flow.
//
//   k6 run -e EVENT_ID=<id> -e TICKET_TYPE_ID=<id> [-e ATTEMPTS=12] [-e SPOOF_XFF=1] loadtests/reservations-ratelimit.js
import http from 'k6/http'
import { check, fail } from 'k6'
import { Counter } from 'k6/metrics'
import { BASE_URL, CSRF_HEADERS } from './lib/config.js'
import { summaryWriter } from './lib/summary.js'

const ATTEMPTS = Number(__ENV.ATTEMPTS || 12)
const SPOOF = __ENV.SPOOF_XFF === '1'
const accepted = new Counter('status_201_count')
const throttled = new Counter('status_429_count')
const other = new Counter('status_other_count')

export const options = {
  scenarios: { probe: { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '2m' } },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
}

export default function () {
  const eventId = __ENV.EVENT_ID
  const ticketTypeId = __ENV.TICKET_TYPE_ID
  if (!eventId || !ticketTypeId) fail('EVENT_ID and TICKET_TYPE_ID are required')

  for (let i = 0; i < ATTEMPTS; i++) {
    const headers = { ...CSRF_HEADERS }
    if (SPOOF) headers['X-Forwarded-For'] = `203.0.113.${i + 1}`
    const res = http.post(
      `${BASE_URL}/api/reservations`,
      JSON.stringify({
        eventId,
        ticketTypeId,
        quantity: 1,
        purchaserDNI: '31234561',
        purchaserEmail: `k6-ratelimit-${i}@example.com`,
        confirmEmail: `k6-ratelimit-${i}@example.com`,
        purchaserName: 'Prueba Carga',
      }),
      { headers, tags: { name: 'reservation_create' } }
    )

    if (res.status === 201 || res.status === 200) {
      accepted.add(1)
      const body = res.json()
      const cancel = http.post(
        `${BASE_URL}/api/reservations/${body.id}/cancel`,
        JSON.stringify({ token: body.token }),
        { headers: CSRF_HEADERS, tags: { name: 'reservation_cancel' } }
      )
      check(cancel, { 'cancel 204': (r) => r.status === 204 })
    } else if (res.status === 429) {
      throttled.add(1)
    } else {
      other.add(1)
      console.warn(`attempt ${i}: ${res.status} ${res.body}`)
    }
  }
}

export const handleSummary = summaryWriter('reservations-ratelimit', SPOOF ? 'spoof' : 'plain')
