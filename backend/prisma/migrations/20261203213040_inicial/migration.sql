-- CreateEnum
CREATE TYPE "Role" AS ENUM ('OPERATOR', 'SUPERVISOR', 'ADMIN', 'SUPERUSER');

-- CreateEnum
CREATE TYPE "ClientType" AS ENUM ('FISICA', 'MORAL');

-- CreateEnum
CREATE TYPE "ClientStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "EventKind" AS ENUM ('window', 'idle', 'external', 'manual');

-- CreateEnum
CREATE TYPE "ExternalType" AS ENUM ('call', 'meeting', 'authority', 'out_of_office');

-- CreateEnum
CREATE TYPE "IdleResolution" AS ENUM ('discard', 'keep', 'reassign');

-- CreateEnum
CREATE TYPE "ClassifiedBy" AS ENUM ('FOLDER', 'HEADER', 'ALIAS', 'TEMPORAL', 'USER', 'AI', 'NONE');

-- CreateEnum
CREATE TYPE "BlockOrigin" AS ENUM ('AUTO', 'ADJUSTED', 'MANUAL');

-- CreateEnum
CREATE TYPE "BlockStatus" AS ENUM ('PENDING', 'CONFIRMED', 'DISCARDED');

-- CreateEnum
CREATE TYPE "ReworkCause" AS ENUM ('CLIENT', 'FIRM');

-- CreateTable
CREATE TABLE "User" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'OPERATOR',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserCost" (
    "userId" UUID NOT NULL,
    "hourlyCost" DECIMAL(10,2) NOT NULL,

    CONSTRAINT "UserCost_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Client" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "rfc" TEXT,
    "type" "ClientType" NOT NULL,
    "status" "ClientStatus" NOT NULL DEFAULT 'ACTIVE',
    "responsibleUserId" UUID,
    "aliases" TEXT[],
    "folderPaths" TEXT[],
    "aspelCompanies" TEXT[],

    CONSTRAINT "Client_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientRate" (
    "id" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "hourlyRate" DECIMAL(10,2) NOT NULL,
    "validFrom" DATE NOT NULL,
    "validTo" DATE,

    CONSTRAINT "ClientRate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Process" (
    "id" UUID NOT NULL,
    "code" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "executables" TEXT[],
    "keywords" TEXT[],
    "urlPatterns" TEXT[],
    "isExternal" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Process_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Event" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "EventKind" NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "endedAt" TIMESTAMP(3) NOT NULL,
    "processName" TEXT,
    "windowTitle" TEXT,
    "filePath" TEXT,
    "url" TEXT,
    "tabTitle" TEXT,
    "externalType" "ExternalType",
    "idleResolution" "IdleResolution",
    "note" TEXT,
    "clientId" UUID,
    "processId" UUID,
    "classifiedBy" "ClassifiedBy" NOT NULL DEFAULT 'NONE',
    "blockId" UUID,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Event_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Block" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "clientId" UUID,
    "processId" UUID,
    "measuredSeconds" INTEGER NOT NULL DEFAULT 0,
    "adjustedSeconds" INTEGER,
    "adjustReason" TEXT,
    "origin" "BlockOrigin" NOT NULL DEFAULT 'AUTO',
    "status" "BlockStatus" NOT NULL DEFAULT 'PENDING',
    "tools" TEXT[],
    "notes" TEXT,
    "isRework" BOOLEAN NOT NULL DEFAULT false,
    "reworkCause" "ReworkCause",
    "confirmedAt" TIMESTAMP(3),

    CONSTRAINT "Block_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "ClientRate_clientId_validFrom_idx" ON "ClientRate"("clientId", "validFrom");

-- CreateIndex
CREATE UNIQUE INDEX "Process_code_key" ON "Process"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Process_name_key" ON "Process"("name");

-- CreateIndex
CREATE INDEX "Event_userId_startedAt_idx" ON "Event"("userId", "startedAt");

-- CreateIndex
CREATE INDEX "Event_blockId_idx" ON "Event"("blockId");

-- CreateIndex
CREATE INDEX "Block_userId_date_idx" ON "Block"("userId", "date");

-- AddForeignKey
ALTER TABLE "UserCost" ADD CONSTRAINT "UserCost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Client" ADD CONSTRAINT "Client_responsibleUserId_fkey" FOREIGN KEY ("responsibleUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientRate" ADD CONSTRAINT "ClientRate_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Event" ADD CONSTRAINT "Event_blockId_fkey" FOREIGN KEY ("blockId") REFERENCES "Block"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Block" ADD CONSTRAINT "Block_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Block" ADD CONSTRAINT "Block_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Block" ADD CONSTRAINT "Block_processId_fkey" FOREIGN KEY ("processId") REFERENCES "Process"("id") ON DELETE SET NULL ON UPDATE CASCADE;
