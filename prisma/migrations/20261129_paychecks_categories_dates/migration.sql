-- Mech Dash upgrade: real pay periods on paychecks, job categories, and calendar-day dates.

-- 1. Job category from the Tekmetric "Category Name" column.
ALTER TABLE "RoJobLine" ADD COLUMN "category" TEXT;

-- 2. Paychecks: check number, pay period, deductions and withholdings.
DROP INDEX IF EXISTS "Paycheck_year_idx";
DROP INDEX IF EXISTS "Paycheck_userId_idx";
DROP INDEX IF EXISTS "Paycheck_weekNumber_year_userId_key";

ALTER TABLE "Paycheck"
  ADD COLUMN "checkNumber" TEXT,
  ADD COLUMN "deductions" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "withholdings" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "periodStart" TIMESTAMP(3),
  ADD COLUMN "periodEnd" TIMESTAMP(3),
  ALTER COLUMN "weekNumber" DROP NOT NULL,
  ALTER COLUMN "year" DROP NOT NULL;

-- Old rows were keyed by ISO week (Mon–Sun). The matching Sun–Sat pay period starts the Sunday
-- before that Monday. Review these in Paychecks after upgrading.
UPDATE "Paycheck"
SET "periodStart" = (to_date("year"::text || '-' || lpad("weekNumber"::text, 2, '0'), 'IYYY-IW') - 1) + interval '12 hours',
    "periodEnd"   = (to_date("year"::text || '-' || lpad("weekNumber"::text, 2, '0'), 'IYYY-IW') + 5) + interval '12 hours'
WHERE "periodStart" IS NULL AND "year" IS NOT NULL AND "weekNumber" IS NOT NULL;

-- Anything left without a week: use the 7 days ending the Saturday before the check date.
UPDATE "Paycheck"
SET "periodEnd"   = date_trunc('day', "paycheckDate") - ((extract(dow from "paycheckDate")::int + 1) % 7) * interval '1 day' + interval '12 hours',
    "periodStart" = date_trunc('day', "paycheckDate") - ((extract(dow from "paycheckDate")::int + 1) % 7 + 6) * interval '1 day' + interval '12 hours'
WHERE "periodStart" IS NULL;

ALTER TABLE "Paycheck" ALTER COLUMN "periodStart" SET NOT NULL, ALTER COLUMN "periodEnd" SET NOT NULL;

CREATE INDEX "Paycheck_userId_periodStart_idx" ON "Paycheck"("userId", "periodStart");
CREATE INDEX "Paycheck_userId_paycheckDate_idx" ON "Paycheck"("userId", "paycheckDate");

-- 3. Store every calendar day as 12:00 UTC so it reads as the same day in any time zone.
UPDATE "RoRecord"     SET "roCompletedDate" = date_trunc('day', "roCompletedDate") + interval '12 hours';
UPDATE "RoJobLine"    SET "roCompletedDate" = date_trunc('day', "roCompletedDate") + interval '12 hours';
UPDATE "HourlyRate"   SET "effectiveFrom"   = date_trunc('day', "effectiveFrom") + interval '12 hours';
UPDATE "Paycheck"     SET "paycheckDate"    = date_trunc('day', "paycheckDate") + interval '12 hours';
