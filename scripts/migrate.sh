#!/bin/sh
# Apply database migrations. Databases created by the old `prisma db push` startup have no
# migration history: mark the first migration (identical to that schema) as already applied.
NEEDS_BASELINE=$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const r = await p.\$queryRawUnsafe(\"select to_regclass('public.\\\"User\\\"') is not null as has_user, to_regclass('public._prisma_migrations') is not null as has_hist\");
  console.log(r[0].has_user && !r[0].has_hist ? 'yes' : 'no');
})().catch(() => console.log('no')).finally(() => p.\$disconnect());
")
if [ "$NEEDS_BASELINE" = "yes" ]; then
  echo "Existing database without migration history: marking 0_init as applied..."
  npx prisma migrate resolve --applied 0_init
fi
# A migration that failed part-way on an earlier start: every step in our migrations can be
# re-run safely, so mark it rolled back and let deploy apply it again (in one transaction).
FAILED=$(node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
(async () => {
  const has = await p.\$queryRawUnsafe(\"select to_regclass('public._prisma_migrations') is not null as ok\");
  if (!has[0].ok) return;
  const r = await p.\$queryRawUnsafe('select migration_name, logs from _prisma_migrations where finished_at is null and rolled_back_at is null');
  for (const m of r) { console.error('Earlier failed migration ' + m.migration_name + ':\\n' + (m.logs || '')); console.log(m.migration_name); }
})().catch(() => {}).finally(() => p.\$disconnect());
")
for m in $FAILED; do
  echo "Retrying migration $m that failed on an earlier start..."
  npx prisma migrate resolve --rolled-back "$m" || exit 1
done

npx prisma migrate deploy
