import { Counter } from 'k6/metrics'

// One counter per HTTP status family so the summary shows *how* requests fail
// (0 = network error/timeout, 4xx, 5xx), not just that they failed.
const counters = {
  0: new Counter('status_0_network_count'),
  2: new Counter('status_2xx_count'),
  4: new Counter('status_4xx_count'),
  5: new Counter('status_5xx_count'),
}
const exact = {
  401: new Counter('status_401_count'),
  429: new Counter('status_429_count'),
  500: new Counter('status_500_count'),
  502: new Counter('status_502_count'),
  503: new Counter('status_503_count'),
  504: new Counter('status_504_count'),
}

export function trackStatus(res) {
  const family = Math.floor(res.status / 100)
  if (counters[family]) counters[family].add(1)
  if (exact[res.status]) exact[res.status].add(1)
}
