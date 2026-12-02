/**
 * Database Seed Script
 * Delegates to the shared idempotent seeder in src/config/seed.js.
 */
import { PrismaClient } from '@prisma/client';
import { seedDatabase } from '../src/config/seed.js';

const prisma = new PrismaClient();

seedDatabase(prisma)
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
