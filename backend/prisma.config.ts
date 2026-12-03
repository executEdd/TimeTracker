import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    // Las migraciones van por conexión directa; la app usa DATABASE_URL (pooler 6543).
    url: process.env.DIRECT_URL ?? '',
  },
});
