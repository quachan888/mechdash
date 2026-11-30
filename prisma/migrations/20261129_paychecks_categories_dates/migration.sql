-- Mech Dash upgrade: real pay periods on paychecks, job categories, and calendar-day dates.
-- Runs in one transaction and every step can be re-run, so a failed attempt leaves nothing half done.
BEGIN;

-- 1. Job category from the Tekmetric "Category Name" column.
ALTER TABLE "RoJobLine" ADD COLUMN IF NOT EXISTS "category" TEXT;

-- 2. Paychecks: check number, pay period, deductions and withholdings.
DROP INDEX IF EXISTS "Paycheck_year_idx";
DROP INDEX IF EXISTS "Paycheck_userId_idx";
DROP INDEX IF EXISTS "Paycheck_weekNumber_year_userId_key";

ALTER TABLE "Paycheck"
  ADD COLUMN IF NOT EXISTS "checkNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "deductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "withholdings" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "periodStart" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "periodEnd" TIMESTAMP(3),
  ALTER COLUMN "weekNumber" DROP NOT NULL,
  ALTER COLUMN "year" DROP NOT NULL;

-- Old rows were keyed by ISO week (Mon–Sun). The matching Sun–Sat pay period starts the Sunday
-- before that Monday. Review these in Paychecks after upgrading.
UPDATE "Paycheck"
SET "periodStart" = (to_date("year"::text || '-' || lpad("weekNumber"::text, 2, '0'), 'IYYY-IW') - 1) + interval '12 hours',
    "periodEnd"   = (to_date("year"::text || '-' || lpad("weekNumber"::text, 2, '0'), 'IYYY-IW') + 5) + interval '12 hours'
WHERE "periodStart" IS NULL AND "year" BETWEEN 1990 AND 2100 AND "weekNumber" BETWEEN 1 AND 53;

-- Anything left without a week: use the 7 days ending the Saturday before the check date.
UPDATE "Paycheck"
SET "periodEnd"   = date_trunc('day', "paycheckDate") - ((extract(dow from "paycheckDate")::int + 1) % 7) * interval '1 day' + interval '12 hours',
    "periodStart" = date_trunc('day', "paycheckDate") - ((extract(dow from "paycheckDate")::int + 1) % 7 + 6) * interval '1 day' + interval '12 hours'
WHERE "periodStart" IS NULL;

ALTER TABLE "Paycheck" ALTER COLUMN "periodStart" SET NOT NULL, ALTER COLUMN "periodEnd" SET NOT NULL;

CREATE INDEX IF NOT EXISTS "Paycheck_userId_periodStart_idx" ON "Paycheck"("userId", "periodStart");
CREATE INDEX IF NOT EXISTS "Paycheck_userId_paycheckDate_idx" ON "Paycheck"("userId", "paycheckDate");

-- 3. Store every calendar day as 12:00 UTC so it reads as the same day in any time zone.
-- The old upload saved the time of day, so the same RO uploaded twice could be stored twice on one
-- day (e.g. 05:00 and 17:00). Those become the same row at noon: keep the most recently updated
-- copy (with its job lines) and drop the older duplicates, so hours are not counted twice.
DELETE FROM "RoRecord" r
USING (
  SELECT id, row_number() OVER (
           PARTITION BY "roNumber", "vehicleDescription", date_trunc('day', "roCompletedDate"), "userId"
           ORDER BY "updatedAt" DESC, "createdAt" DESC, id DESC
         ) AS n
  FROM "RoRecord"
) d
WHERE r.id = d.id AND d.n > 1;

UPDATE "RoRecord"     SET "roCompletedDate" = date_trunc('day', "roCompletedDate") + interval '12 hours';
UPDATE "RoJobLine"    SET "roCompletedDate" = date_trunc('day', "roCompletedDate") + interval '12 hours';
UPDATE "HourlyRate"   SET "effectiveFrom"   = date_trunc('day', "effectiveFrom") + interval '12 hours';
UPDATE "Paycheck"     SET "paycheckDate"    = date_trunc('day', "paycheckDate") + interval '12 hours';

COMMIT;
