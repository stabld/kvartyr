#!/bin/sh
# Spustí migrace a testy pravidel v čisté databázi. Připojení se bere z proměnných PGHOST, PGUSER...
set -e
cd "$(dirname "$0")"
db=kvartyr_test
dropdb --if-exists "$db"
createdb "$db"
psql -qX -v ON_ERROR_STOP=1 -d "$db" -f stub.sql
for m in ../migrations/*.sql; do psql -qX -v ON_ERROR_STOP=1 -d "$db" -f "$m"; done
psql -qXt -d "$db" -f rls.sql
echo "Všechny testy databáze prošly."
