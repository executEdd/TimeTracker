// Siembra el catálogo de actividades y clientes de ejemplo.
// Se completa cuando existan los modelos en schema.prisma.
import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main(): Promise<void> {
  // TODO: crear clientes y actividades de ejemplo.
}

main().finally(() => prisma.$disconnect());
