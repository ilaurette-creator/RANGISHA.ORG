#!/usr/bin/env bash
# Builds a THROWAWAY database from scratch and runs the lifecycle test.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres ./tests/run_tests.sh
# Never point this at a real database: it drops and recreates TEST_DB.
set -euo pipefail
cd "$(dirname "$0")/.."
TEST_DB="${TEST_DB:-rangisha_test}"
PSQL=(psql -v ON_ERROR_STOP=1 -q -X)

"${PSQL[@]}" -d postgres -c "DROP DATABASE IF EXISTS ${TEST_DB}" -c "CREATE DATABASE ${TEST_DB}"
"${PSQL[@]}" -d "$TEST_DB" -f 00_roles.sql
"${PSQL[@]}" -d "$TEST_DB" -U rangisha_owner -f 01_schema.sql
"${PSQL[@]}" -d "$TEST_DB" -U rangisha_owner -f 02_seed.sql
"${PSQL[@]}" -d "$TEST_DB" -U rangisha_owner -f 03_security.sql
"${PSQL[@]}" -d "$TEST_DB" -U rangisha_owner -f 04_images_and_matching.sql
"${PSQL[@]}" -d "$TEST_DB" -f tests/lifecycle_test.sql 2>&1 \
  | grep -E 'NOTICE:  (pass|blocked)|ERROR|ALL TESTS PASSED|^--- ' \
  | sed -E 's/^psql:[^ ]+ //; s/NOTICE:  //'
