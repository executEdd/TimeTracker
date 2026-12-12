-- CreateEnum
CREATE TYPE "AcceptanceSource" AS ENUM ('AGENT', 'WEB');

-- AlterTable
ALTER TABLE "Block" ADD COLUMN     "detailPurgedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PrivacyAcceptance" (
    "userId" UUID NOT NULL,
    "version" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "source" "AcceptanceSource" NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivacyAcceptance_pkey" PRIMARY KEY ("userId","version")
);

-- CreateIndex
CREATE INDEX "Event_startedAt_idx" ON "Event"("startedAt");

-- AddForeignKey
ALTER TABLE "PrivacyAcceptance" ADD CONSTRAINT "PrivacyAcceptance_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Como las demás tablas (20261203230000_enable_rls): la API pública de Supabase no ve filas.
ALTER TABLE "PrivacyAcceptance" ENABLE ROW LEVEL SECURITY;
