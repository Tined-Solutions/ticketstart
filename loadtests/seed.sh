#!/usr/bin/env bash
# Seeds the load-test fixtures through the public API, as a real admin would:
# a k6 organizer, a k6 event with a small sector (oversell probe) and a large
# sector (reservation load), approved by the admin. Appends the created ids to
# the env file so the k6 scripts can read them.
#
#   ENV_FILE=~/k6-staging.env BASE_URL=https://ticketstart.onrender.com bash loadtests/seed.sh
#
# Requires K6_ADMIN_EMAIL / K6_ADMIN_PASSWORD in ENV_FILE (an existing Admin).
set -euo pipefail

ENV_FILE="${ENV_FILE:-$HOME/k6-staging.env}"
BASE_URL="${BASE_URL:-https://ticketstart.onrender.com}"
# shellcheck disable=SC1090
source "$ENV_FILE"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
admin_jar="$work/admin.txt"
org_jar="$work/org.txt"
json=(-H 'Content-Type: application/json' -H 'X-CSRF-PROTECT: 1')

login() { # $1 jar, $2 email, $3 password
  curl -sf -c "$1" "${json[@]}" -X POST "$BASE_URL/api/auth/login" \
    -d "{\"email\":\"$2\",\"password\":\"$3\"}" > /dev/null
}

login "$admin_jar" "$K6_ADMIN_EMAIL" "$K6_ADMIN_PASSWORD"
echo "admin login ok"

org_email="k6-organizer@example.com"
org_password="${K6_ORG_PASSWORD:-$(python -c 'import secrets,string;print("".join(secrets.choice(string.ascii_letters+string.digits) for _ in range(24)))')}"
status=$(curl -s -o "$work/org.json" -w '%{http_code}' -b "$admin_jar" "${json[@]}" -X POST "$BASE_URL/api/admin/users" \
  -d "{\"name\":\"k6 Organizer (load test)\",\"email\":\"$org_email\",\"password\":\"$org_password\",\"role\":\"Organizador\"}")
echo "create organizer -> $status"
[[ "$status" == 2* ]] || { cat "$work/org.json"; exit 1; }
printf 'K6_ORG_EMAIL=%s
K6_ORG_PASSWORD=%s
' "$org_email" "$org_password" >> "$ENV_FILE"

login "$org_jar" "$org_email" "$org_password"
echo "organizer login ok"

event_date="$(date -u -d '+90 days' +%Y-%m-%dT21:00:00Z)"
status=$(curl -s -w '%{http_code}' -b "$org_jar" "${json[@]}" -X POST "$BASE_URL/api/events" -o "$work/event.json" -d "{
  \"name\": \"k6-load-test event\",
  \"description\": \"Synthetic event created by the k6 load tests. Safe to delete.\",
  \"date\": \"$event_date\",
  \"location\": \"k6\",
  \"imageUrl\": \"\",
  \"ticketTypes\": [
    {\"name\": \"k6-oversell\", \"price\": 1000, \"quantity\": 20},
    {\"name\": \"k6-bulk\", \"price\": 1000, \"quantity\": 5000}
  ]
}")
echo "create event -> $status"
[[ "$status" == 2* ]] || { cat "$work/event.json"; exit 1; }
# JSON goes through stdin: a native Windows python cannot open mktemp's /tmp paths.
event_id=$(python -c "import json,sys;print(json.load(sys.stdin)['id'])" < "$work/event.json")
read -r oversell_id bulk_id < <(python -c "
import json, sys
tts = {t['name']: t['id'] for t in json.load(sys.stdin)['ticketTypes']}
print(tts['k6-oversell'], tts['k6-bulk'])" < "$work/event.json")
echo "event $event_id created"

status=$(curl -s -o /dev/null -w '%{http_code}' -b "$admin_jar" "${json[@]}" -X POST "$BASE_URL/api/admin/events/$event_id/approve")
echo "approve -> $status"

cat >> "$ENV_FILE" <<EOF
K6_EVENT_ID=$event_id
K6_TT_OVERSELL=$oversell_id
K6_TT_BULK=$bulk_id
EOF
echo "ids appended to $ENV_FILE"
