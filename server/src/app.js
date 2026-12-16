/**
 * MediVault Express Application
 * Main application setup with middleware, routes, and error handling.
 */
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import config from './config/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { ApiResponse } from './utils/apiResponse.js';

// Route Imports
import authRoutes from './modules/auth/auth.routes.js';
import patientRoutes from './modules/patient/patient.routes.js';
import organizationRoutes from './modules/organization/organization.routes.js';
import encounterRoutes from './modules/encounter/encounter.routes.js';
import diagnosisRoutes from './modules/diagnosis/diagnosis.routes.js';
import prescriptionRoutes from './modules/prescription/prescription.routes.js';
import laboratoryRoutes from './modules/laboratory/laboratory.routes.js';
import imagingRoutes from './modules/imaging/imaging.routes.js';
import documentRoutes from './modules/document/document.routes.js';
import medicalRecordRoutes from './modules/medicalrecord/medicalrecord.routes.js';
import accessRoutes from './modules/access/access.routes.js';
import consentRoutes from './modules/consent/consent.routes.js';
import notificationRoutes from './modules/notification/notification.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import auditRoutes from './modules/audit/audit.routes.js';
import assistantRoutes from './modules/assistant/assistant.routes.js';
import newsRoutes from './modules/news/news.routes.js';

const app = express();

// Trust reverse proxy (Render, Nginx, etc.) so express-rate-limit & req.ip work correctly
app.set('trust proxy', 1);

// ─── Security Middleware ───────────────────────────────────────
app.use(helmet());

// ─── CORS Configuration ───────────────────────────────────────
const allowedOrigins = (config.clientUrl || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked origin: ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// ─── Rate Limiting ─────────────────────────────────────────────
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  message: {
    success: false,
    message: 'Too many requests. Please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// ─── Body Parsing ──────────────────────────────────────────────
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// ─── HTTP Logging ──────────────────────────────────────────────
if (config.nodeEnv === 'development') {
  app.use(morgan('dev'));
}

// ─── Health Check ──────────────────────────────────────────────
app.get('/api/v1/health', (req, res) => {
  return ApiResponse.success(
    res,
    {
      service: 'MediVault API',
      version: '1.0.0',
      status: 'running',
      environment: config.nodeEnv,
      timestamp: new Date().toISOString(),
    },
    'MediVault API is healthy'
  );
});

// ─── Mount Module Routes ───────────────────────────────────────
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/patients', patientRoutes);
app.use('/api/v1/organizations', organizationRoutes);
app.use('/api/v1/encounters', encounterRoutes);
app.use('/api/v1/diagnoses', diagnosisRoutes);
app.use('/api/v1/prescriptions', prescriptionRoutes);
app.use('/api/v1/laboratory', laboratoryRoutes);
app.use('/api/v1/imaging', imagingRoutes);
app.use('/api/v1/documents', documentRoutes);
app.use('/api/v1/medical-records', medicalRecordRoutes);
app.use('/api/v1/access-requests', accessRoutes);
app.use('/api/v1/consents', consentRoutes);
app.use('/api/v1/notifications', notificationRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/audit', auditRoutes);
app.use('/api/v1/assistant', assistantRoutes);
app.use('/api/v1/news', newsRoutes);

// ─── 404 Handler ───────────────────────────────────────────────
app.use(notFoundHandler);

// ─── Global Error Handler ──────────────────────────────────────
app.use(errorHandler);

export default app;
