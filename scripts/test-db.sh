#!/usr/bin/env bash
# Roda as migrations e os testes de banco (RLS) num Postgres descartável.
# Uso local: scripts/test-db.sh   (precisa de postgres/initdb no PATH)
# No CI: defina DATABASE_URL apontando para um Postgres vazio.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PSQL_OPTS=(-v ON_ERROR_STOP=1 -q -X)

cleanup() { :; }
if [[ -z "${DATABASE_URL:-}" ]]; then
  PGBIN="${PGBIN:-$(dirname "$(command -v initdb || ls /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
  TMP="$(mktemp -d)"
  "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust >/dev/null
  PORT="${PGPORT_TEST:-54329}"
  "$PGBIN/pg_ctl" -D "$TMP/data" -o "-p $PORT -k $TMP -c listen_addresses=''" -l "$TMP/log" -w start >/dev/null
  cleanup() { "$PGBIN/pg_ctl" -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"; }
  DATABASE_URL="postgresql://postgres@/postgres?host=$TMP&port=$PORT"
fi
trap cleanup EXIT

run() { psql "$DATABASE_URL" "${PSQL_OPTS[@]}" -f "$1"; }

echo "==> Simulação do Supabase"
run "$ROOT/tests/db/00_supabase_shim.sql"
echo "==> Migrations"
for f in "$ROOT"/supabase/migrations/*.sql; do echo "   $(basename "$f")"; run "$f"; done
run "$ROOT/tests/db/helpers.sql"
echo "==> Testes"
for f in "$ROOT"/tests/db/*.test.sql; do echo "   $(basename "$f")"; run "$f" 2>&1 | sed 's/^/      /'; done
echo "==> Todos os testes de banco passaram"
