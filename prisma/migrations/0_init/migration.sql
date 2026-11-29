-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "name" TEXT,
    "firstName" TEXT,
    "lastName" TEXT,
    "username" TEXT,
    "role" TEXT NOT NULL DEFAULT 'user',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoRecord" (
    "id" TEXT NOT NULL,
    "roNumber" TEXT NOT NULL,
    "roCompletedDate" TIMESTAMP(3) NOT NULL,
    "vehicleYear" INTEGER,
    "vehicleMake" TEXT,
    "vehicleModel" TEXT,
    "vehicleTrim" TEXT,
    "vehicleDescription" TEXT,
    "billedHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "laborSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "partsSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subletSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "customerName" TEXT,
    "customerNumber" TEXT,
    "jobDescriptions" TEXT,
    "totalSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoJobLine" (
    "id" TEXT NOT NULL,
    "roRecordId" TEXT NOT NULL,
    "lineNumber" INTEGER,
    "jobDescription" TEXT,
    "billedHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "laborSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "partsSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "subletSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalSale" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "appliedRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "earnedAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "customerName" TEXT,
    "customerNumber" TEXT,
    "roCompletedDate" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoJobLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HourlyRate" (
    "id" TEXT NOT NULL,
    "rate" DOUBLE PRECISION NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "effectiveTo" TIMESTAMP(3),
    "description" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HourlyRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadHistory" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL DEFAULT 0,
    "newRecords" INTEGER NOT NULL DEFAULT 0,
    "duplicates" INTEGER NOT NULL DEFAULT 0,
    "errors" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'completed',
    "userId" TEXT,
    "uploadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadHistory_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Paycheck" (
    "id" TEXT NOT NULL,
    "weekNumber" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "paycheckDate" TIMESTAMP(3) NOT NULL,
    "grossPay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "netPay" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "hoursReceived" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "notes" TEXT,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Paycheck_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE INDEX "RoRecord_roCompletedDate_idx" ON "RoRecord"("roCompletedDate");

-- CreateIndex
CREATE INDEX "RoRecord_vehicleMake_idx" ON "RoRecord"("vehicleMake");

-- CreateIndex
CREATE INDEX "RoRecord_vehicleModel_idx" ON "RoRecord"("vehicleModel");

-- CreateIndex
CREATE INDEX "RoRecord_userId_idx" ON "RoRecord"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "RoRecord_roNumber_vehicleDescription_roCompletedDate_userId_key" ON "RoRecord"("roNumber", "vehicleDescription", "roCompletedDate", "userId");

-- CreateIndex
CREATE INDEX "RoJobLine_roRecordId_idx" ON "RoJobLine"("roRecordId");

-- CreateIndex
CREATE INDEX "RoJobLine_roCompletedDate_idx" ON "RoJobLine"("roCompletedDate");

-- CreateIndex
CREATE INDEX "HourlyRate_effectiveFrom_idx" ON "HourlyRate"("effectiveFrom");

-- CreateIndex
CREATE INDEX "HourlyRate_userId_idx" ON "HourlyRate"("userId");

-- CreateIndex
CREATE INDEX "UploadHistory_userId_idx" ON "UploadHistory"("userId");

-- CreateIndex
CREATE INDEX "Paycheck_year_idx" ON "Paycheck"("year");

-- CreateIndex
CREATE INDEX "Paycheck_userId_idx" ON "Paycheck"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Paycheck_weekNumber_year_userId_key" ON "Paycheck"("weekNumber", "year", "userId");

-- AddForeignKey
ALTER TABLE "RoRecord" ADD CONSTRAINT "RoRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoJobLine" ADD CONSTRAINT "RoJobLine_roRecordId_fkey" FOREIGN KEY ("roRecordId") REFERENCES "RoRecord"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "HourlyRate" ADD CONSTRAINT "HourlyRate_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadHistory" ADD CONSTRAINT "UploadHistory_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Paycheck" ADD CONSTRAINT "Paycheck_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

