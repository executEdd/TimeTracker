-- CreateTable
CREATE TABLE "UserAvatar" (
    "userId" UUID NOT NULL,
    "image" TEXT NOT NULL,

    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("userId")
);

-- AddForeignKey
ALTER TABLE "UserAvatar" ADD CONSTRAINT "UserAvatar_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Como las demás tablas (20261203230000_enable_rls): la API pública de Supabase no ve filas.
ALTER TABLE "UserAvatar" ENABLE ROW LEVEL SECURITY;
