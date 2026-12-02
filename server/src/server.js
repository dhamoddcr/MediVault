/**
 * MediVault Server Entry Point
 * Starts the Express server and connects to PostgreSQL via Prisma.
 */
import app from './app.js';
import config from './config/index.js';
import prisma from './config/database.js';
import { seedDatabase } from './config/seed.js';

const startServer = async () => {
  try {
    // Test database connection
    await prisma.$connect();
    console.log('✅ PostgreSQL connected successfully via Prisma');

    // Auto-seed initial Super Admin & demo facility on fresh databases (e.g. Render Free Tier)
    const existingSuperAdmin = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      select: { id: true },
    });
    if (!existingSuperAdmin) {
      console.log('🌱 No Super Admin found — running initial database seed...');
      await seedDatabase(prisma);
    }

    // Start Express server on 0.0.0.0 for both local and cloud hosting (Render/Docker)
    app.listen(config.port, '0.0.0.0', () => {
      console.log('═══════════════════════════════════════════════');
      console.log('   🏥 MediVault Server is Running');
      console.log('═══════════════════════════════════════════════');
      console.log(`   Environment : ${config.nodeEnv}`);
      console.log(`   Port        : ${config.port}`);
      console.log(`   API         : http://localhost:${config.port}/api/${config.apiVersion}`);
      console.log(`   Health      : http://localhost:${config.port}/api/${config.apiVersion}/health`);
      console.log('═══════════════════════════════════════════════');
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    await prisma.$disconnect();
    process.exit(1);
  }
};

// Handle unhandled rejections
process.on('unhandledRejection', (reason) => {
  console.error('UNHANDLED REJECTION:', reason);
  process.exit(1);
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  console.error('UNCAUGHT EXCEPTION:', error);
  process.exit(1);
});

startServer();
