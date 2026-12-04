-- AlterTable
ALTER TABLE "User" ADD COLUMN     "tokenVersion" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "AgentSession" (
    "userId" UUID NOT NULL,
    "agentId" UUID NOT NULL,
    "machine" TEXT NOT NULL,
    "windowsUser" TEXT NOT NULL,
    "since" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgentSession_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "WebLoginCode" (
    "codeHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebLoginCode_pkey" PRIMARY KEY ("codeHash")
);

-- CreateIndex
CREATE INDEX "WebLoginCode_userId_idx" ON "WebLoginCode"("userId");

-- AddForeignKey
ALTER TABLE "AgentSession" ADD CONSTRAINT "AgentSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebLoginCode" ADD CONSTRAINT "WebLoginCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Como las demás tablas (20261203230000_enable_rls): la API pública de Supabase no ve filas.
ALTER TABLE "AgentSession" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "WebLoginCode" ENABLE ROW LEVEL SECURITY;
