// Oversell probe: fires CONCURRENT reservations against a small sector and
// checks the stock lock holds. Default: 5 parallel requests × 5 tickets
// against a 20-ticket sector → exactly 4 must succeed and 1 must be rejected.
// 5 requests fit inside the per-IP reservation limit (5/min), so 429s here mean
// the limiter, not the lock. Accepted holds are cancelled at the end.
// No Mercado Pago or email is involved in this flow.
//
//   k6 run -e EVENT_ID=<id> -e TICKET_TYPE_ID=<20-ticket sector> loadtests/reservations-oversell.js
import http from 'k6/http'
import { check, fail } from 'k6'
import { BASE_URL, CSRF_HEADERS } from './lib/config.js'
import { trackStatus } from './lib/status.js'
import { summaryWriter } from './lib/summary.js'

const PARALLEL = Number(__ENV.PARALLEL || 5)
const QUANTITY = Number(__ENV.QUANTITY || 5)

export const options = {
  scenarios: { oversell: { executor: 'per-vu-iterations', vus: 1, iterations: 1, maxDuration: '2m' } },
  summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
}

export default function () {
  const { EVENT_ID: eventId, TICKET_TYPE_ID: ticketTypeId } = __ENV
  if (!eventId || !ticketTypeId) fail('EVENT_ID and TICKET_TYPE_ID are required')

  const requests = Array.from({ length: PARALLEL }, (_, i) => ({
    method: 'POST',
    url: `${BASE_URL}/api/reservations`,
    body: JSON.stringify({
      eventId,
      ticketTypeId,
      quantity: QUANTITY,
      purchaserDNI: '31234561',
      purchaserEmail: `k6-oversell-${i}@example.com`,
      confirmEmail: `k6-oversell-${i}@example.com`,
      purchaserName: 'Prueba Carga',
    }),
    params: { headers: CSRF_HEADERS, tags: { name: 'reservation_create' } },
  }))
  const responses = http.batch(requests)

  const accepted = []
  const statuses = []
  for (const res of responses) {
    trackStatus(res)
    statuses.push(res.status)
    if (res.status === 200 || res.status === 201) accepted.push(res.json())
  }
  console.log(`statuses: ${statuses.join(', ')} · accepted ${accepted.length} × ${QUANTITY} tickets`)
  for (const res of responses.filter((r) => r.status >= 400 && r.status !== 429)) {
    console.log(`rejected body: ${res.body}`)
  }

  check(accepted, {
    'never reserves more than the stock (20)': (a) => a.length * QUANTITY <= 20,
    'fills the sector exactly (4 accepted)': (a) => a.length === Math.floor(20 / QUANTITY),
  })

  for (const r of accepted) {
    const cancel = http.post(
      `${BASE_URL}/api/reservations/${r.id}/cancel`,
      JSON.stringify({ token: r.token }),
      { headers: CSRF_HEADERS, tags: { name: 'reservation_cancel' } }
    )
    check(cancel, { 'cancel 204': (c) => c.status === 204 })
  }
}

export const handleSummary = summaryWriter('reservations-oversell', 'probe')
