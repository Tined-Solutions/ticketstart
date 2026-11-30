// Shared configuration for the k6 load tests.
// Target defaults to the staging API; override with `-e BASE_URL=...`.
export const BASE_URL = (__ENV.BASE_URL || 'https://ticketstart.onrender.com').replace(/\/$/, '')

// Every mutating request (POST/PUT/PATCH/DELETE) must carry this header; the
// backend only checks its presence (CsrfHeaderMiddleware).
export const CSRF_HEADERS = { 'Content-Type': 'application/json', 'X-CSRF-PROTECT': '1' }

// Load profiles shared by every script. Pick one with `-e PROFILE=<name>`.
export const PROFILES = {
  // Sanity check: one user, verifies every request works before loading.
  smoke: { executor: 'constant-vus', vus: 1, duration: '30s' },
  // Back-office traffic: a handful of staff on dashboards at the same time.
  light: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '30s', target: 10 },
      { duration: '2m', target: 10 },
      { duration: '30s', target: 20 },
      { duration: '2m', target: 20 },
      { duration: '30s', target: 0 },
    ],
    gracefulRampDown: '30s',
  },
  // Expected normal traffic: ramp to 50 concurrent users and hold.
  load: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '1m', target: 50 },
      { duration: '3m', target: 50 },
      { duration: '30s', target: 0 },
    ],
    gracefulRampDown: '30s',
  },
  // Step up until the system degrades, to find the breaking point. Fine steps
  // because the first run already degraded at 50 concurrent users.
  stress: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '30s', target: 10 }, { duration: '1m', target: 10 },
      { duration: '30s', target: 20 }, { duration: '1m', target: 20 },
      { duration: '30s', target: 30 }, { duration: '1m', target: 30 },
      { duration: '30s', target: 40 }, { duration: '1m', target: 40 },
      { duration: '30s', target: 60 }, { duration: '1m', target: 60 },
      { duration: '30s', target: 100 }, { duration: '1m', target: 100 },
      { duration: '30s', target: 150 }, { duration: '1m', target: 150 },
      { duration: '30s', target: 0 },
    ],
    gracefulRampDown: '30s',
  },
  // A/B comparison of two configurations: three plateaus past the known
  // breaking point (~60-70 users in session mode).
  ab: {
    executor: 'ramping-vus',
    startVUs: 0,
    stages: [
      { duration: '30s', target: 50 }, { duration: '1m', target: 50 },
      { duration: '30s', target: 100 }, { duration: '1m', target: 100 },
      { duration: '30s', target: 150 }, { duration: '1m', target: 150 },
      { duration: '30s', target: 0 },
    ],
    gracefulRampDown: '30s',
  },
  // Sudden burst (e.g. tickets go on sale): 10 → 150 users in 10 seconds.
  spike: {
    executor: 'ramping-vus',
    startVUs: 10,
    stages: [
      { duration: '30s', target: 10 },
      { duration: '10s', target: 150 },
      { duration: '1m', target: 150 },
      { duration: '10s', target: 10 },
      { duration: '30s', target: 10 },
    ],
    gracefulRampDown: '30s',
  },
}

export function profile() {
  const name = __ENV.PROFILE || 'smoke'
  const scenario = PROFILES[name]
  if (!scenario) throw new Error(`Unknown PROFILE "${name}". Use: ${Object.keys(PROFILES).join(', ')}`)
  return { name, scenario }
}
