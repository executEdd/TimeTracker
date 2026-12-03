-- Supabase publica el esquema public en su API REST. Con RLS activo y sin políticas,
-- la API pública (anon / authenticated) no ve ninguna fila. El backend se conecta como
-- el dueño de las tablas (postgres), que se salta RLS, así que no le afecta.
ALTER TABLE "User" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "UserCost" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Client" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ClientRate" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Process" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Event" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Block" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "Setting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;