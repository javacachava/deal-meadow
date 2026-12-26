#!/usr/bin/env bash
# Isolated throwaway database; never writes to the workspace's existing database.
set -euo pipefail
cd "$(dirname "$0")/.."
audit_db_name="deal_audit_$(date +%s)_$$"
audit_port="$(python3 -c 'import socket;s=socket.socket();s.bind(("127.0.0.1",0));print(s.getsockname()[1]);s.close()')"
audit_log="$(mktemp /tmp/deal-audit-api-XXXXXX)"
audit_created=0
audit_api_pid=''
cleanup(){
  if [[ -n "$audit_api_pid" ]]; then kill -- "-$audit_api_pid" 2>/dev/null || true; wait "$audit_api_pid" 2>/dev/null || true; fi
  if [[ "$audit_created" = 1 ]]; then docker compose exec -T db dropdb -U deal_meadow "$audit_db_name" || printf 'Temporary database cleanup failed: %s\n' "$audit_db_name" >&2; fi
  rm -f -- "$audit_log"
}
trap cleanup EXIT
if docker compose exec -T db createdb -U deal_meadow "$audit_db_name"; then audit_created=1; else printf 'Could not create isolated database\n' >&2; exit 1; fi
export DATABASE_URL="postgresql://deal_meadow:deal_meadow_local@127.0.0.1:55432/$audit_db_name?schema=public"
npx prisma migrate deploy
npx tsx prisma/seed.ts
setsid env DEAL_API_PORT="$audit_port" ./node_modules/.bin/tsx --tsconfig tsconfig.server.json server/main.ts >"$audit_log" 2>&1 &
audit_api_pid=$!
for ((attempt=0;attempt<60;attempt++)); do
  if [[ "$(curl --max-time 1 -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$audit_port/deals")" = 401 ]]; then break; fi
  if ! kill -0 "$audit_api_pid" 2>/dev/null; then cat "$audit_log" >&2; exit 1; fi
  sleep .5
done
if [[ "$(curl --max-time 1 -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:$audit_port/deals")" != 401 ]]; then cat "$audit_log" >&2; exit 1; fi
export DEAL_TEST_API_URL="http://127.0.0.1:$audit_port"
npm test
npx tsx tests/integral-integration.ts
