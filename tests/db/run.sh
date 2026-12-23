#!/usr/bin/env bash
# Runs the database security tests against a scratch Postgres database.
#
#   TEST_DATABASE_URL=postgresql://user:pass@localhost:5432/zuriora_test ./tests/db/run.sh
#
# The database must be EMPTY and its name must contain "test". The script
# creates roles named anon and authenticated if they do not exist, and creates
# schemas (public tables, auth, t). Never point it at a real project database.
set -euo pipefail

if [ -z "${TEST_DATABASE_URL:-}" ]; then
  echo "Set TEST_DATABASE_URL to an empty scratch database (name must contain 'test')." >&2
  exit 2
fi
if ! command -v psql >/dev/null 2>&1; then
  echo "psql is required." >&2
  exit 2
fi

db_name="$(psql "$TEST_DATABASE_URL" -X -A -t -c 'select current_database()')"
case "$db_name" in
  *test*) ;;
  *) echo "Refusing to run: database name '$db_name' does not contain 'test'." >&2; exit 2 ;;
esac

existing="$(psql "$TEST_DATABASE_URL" -X -A -t -c "select count(*) from information_schema.tables where table_schema in ('public','auth','t','storage')")"
if [ "$existing" != "0" ]; then
  echo "Refusing to run: '$db_name' is not empty (found $existing tables). Use a fresh database." >&2
  exit 2
fi

cd "$(dirname "$0")"
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase1_rls.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase2_library.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase3_learning.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase4_community.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase5_ai.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase6_premium.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase7_pilot.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase8_privacy.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase10_roles.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase13_trust.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase14_ksef.sql
psql "$TEST_DATABASE_URL" -X -v ON_ERROR_STOP=1 -f phase15_streams.sql
