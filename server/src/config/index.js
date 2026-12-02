
import dotenv from 'dotenv';
dotenv.config();

const config = {
  // Application
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT, 10) || 5000,
  apiVersion: process.env.API_VERSION || 'v1',

  // Database
  databaseUrl: process.env.DATABASE_URL,

  // JWT
  jwt: {
    secret: process.env.JWT_SECRET,
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
    refreshSecret: process.env.JWT_REFRESH_SECRET,
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  },

  // CORS
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  // File Upload
  maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024,
  uploadDir: process.env.UPLOAD_DIR || 'uploads',

  // Gemini API
  geminiApiKey: process.env.GEMINI_API_KEY || '',

  // QR Code
  qrBaseUrl: process.env.QR_BASE_URL ||
    'http://localhost:5000/api/v1/patients/verify',
};

// Validate critical config
const requiredVars = [
  'JWT_SECRET',
  'JWT_REFRESH_SECRET',
  'DATABASE_URL',
];

for (const varName of requiredVars) {
  if (!process.env[varName]) {
    console.error(`FATAL: Missing required environment variable: ${varName}`);
    process.exit(1);
  }
}

export default config;
