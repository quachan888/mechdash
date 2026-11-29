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
npx prisma migrate deploy
