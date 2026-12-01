# Load tests (k6)

k6 scripts that load and stress the deployed API. They never reach Mercado Pago
(`/api/payments/*`) or send email.

| Script | What it measures |
|--------|------------------|
| `public-browse.js` | Anonymous journey: event list → detail → checkout config → ticket lookup |
| `dashboards.js` | Organizer metrics, admin metrics and admin purchases (logs in once per role) |
| `reservations-oversell.js` | Concurrent reservations on a 20-ticket sector: the stock lock must reject the overflow |
| `reservations-ratelimit.js` | Reservation rate limit (5/min per IP), optionally with a forged `X-Forwarded-For` |

## Run

```bash
# Profiles: smoke | light | load | stress | spike  (lib/config.js)
k6 run -e PROFILE=smoke loadtests/public-browse.js
k6 run --out csv=results/public-browse-stress.csv -e PROFILE=stress loadtests/public-browse.js
```

Target defaults to staging (`https://ticketstart.onrender.com`); override with `-e BASE_URL=...`.
Run from inside `loadtests/` so summaries land in `loadtests/results/` (git-ignored).

## Fixtures

`dashboards.js` and the reservation scripts need an Admin, an organizer and an approved
event. `seed.sh` creates them through the API from an existing Admin and appends the ids to
the env file:

```bash
ENV_FILE=~/k6-staging.env bash loadtests/seed.sh   # needs K6_ADMIN_EMAIL / K6_ADMIN_PASSWORD
```

Everything it creates is prefixed `k6-`. Delete it after the run.

## Read the results

```bash
python summarize.py                               # every results/*.json
python breakdown.py results/public-browse-stress.csv   # rps / p95 / errors per VU level
```
