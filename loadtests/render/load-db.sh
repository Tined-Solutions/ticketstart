#!/bin/sh
# Copies the `public` schema (tables + data) from SOURCE_URL to TARGET_URL once.
# Skips the copy when the target already has the Users table (restart-safe).
# Never prints connection strings.
set -u

if psql "$TARGET_URL" -tAc "select to_regclass('public.\"Users\"') is not null" | grep -q t; then
  echo "k6-loader: target already loaded, skipping copy"
else
  echo "k6-loader: dumping source public schema"
  if pg_dump "$SOURCE_URL" --schema=public --no-owner --no-privileges -f /tmp/dump.sql; then
    echo "k6-loader: dump ok ($(wc -c < /tmp/dump.sql) bytes), restoring"
    psql "$TARGET_URL" -q -f /tmp/dump.sql 2>&1 | grep -i "error" | head -30
    rm -f /tmp/dump.sql
  else
    echo "k6-loader: pg_dump FAILED"
  fi
fi

psql "$TARGET_URL" -tA <<'SQL' | sed 's/^/k6-loader: counts /'
select (select count(*) from "Users") || ' users, '
    || (select count(*) from "Events") || ' events, '
    || (select count(*) from "TicketTypes") || ' ticket types, '
    || (select count(*) from "Reservations") || ' reservations';
SQL
echo "k6-loader: LOAD_DONE"

# Minimal HTTP responder so Render's port scan sees an open port.
while true; do
  printf 'HTTP/1.1 200 OK\r\nContent-Length: 2\r\nConnection: close\r\n\r\nok' \
    | nc -l -p "${PORT:-10000}" > /dev/null 2>&1
done
