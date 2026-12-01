/**
 * Medical Record Module - HTTP Controller & Routes
 * Includes Timeline, Comparison, Duplicate Test Detection, and AI Summarization.
 */
import Joi from 'joi';
import { Router } from 'express';
import prisma from '../../config/database.js';
import medicalRecordService from './medicalrecord.service.js';
import intelligenceService from './intelligence.service.js';
import geminiService from '../../services/gemini.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { verifyRecordAccess } from '../../utils/clinicalHelpers.js';
import { NotFoundError } from '../../utils/errors.js';

const duplicateTestSchema = Joi.object({
  patientHealthId: Joi.string().trim().required(),
  testName: Joi.string().trim().min(2).max(300).required(),
  category: Joi.string().trim().allow(null, '').optional(),
  lookbackDays: Joi.number().integer().min(1).max(365).default(30),
});

/**
 * GET /api/v1/medical-records/my-history
 */
const getMyHistory = asyncHandler(async (req, res) => {
  const data = await medicalRecordService.getPatientTimeline(
    { patientId: req.user.patient?.id },
    req.user,
    req.query
  );
  return ApiResponse.success(res, data, 'Lifetime medical history retrieved successfully');
});

/**
 * GET /api/v1/medical-records/patient/:healthId
 */
const getPatientHistory = asyncHandler(async (req, res) => {
  const data = await medicalRecordService.getPatientTimeline(
    { patientHealthId: req.params.healthId },
    req.user,
    req.query
  );
  return ApiResponse.success(res, data, 'Authorized patient medical history retrieved');
});

/**
 * GET /api/v1/medical-records/patient/:healthId/compare?test=...
 */
const compareLabReports = asyncHandler(async (req, res) => {
  const data = await medicalRecordService.compareLabReports(
    { patientHealthId: req.params.healthId },
    req.user,
    req.query.test
  );
  return ApiResponse.success(res, data, 'Lab report comparison completed');
});

/**
 * POST /api/v1/medical-records/check-duplicate-test
 */
const checkDuplicateTest = asyncHandler(async (req, res) => {
  const result = await intelligenceService.checkDuplicateTest(req.body, req.user);
  return ApiResponse.success(res, result, 'Duplicate test check completed');
});

/**
 * POST /api/v1/medical-records/patient/:healthId/ai-summary
 */
const generateHistorySummary = asyncHandler(async (req, res) => {
  const [historyData, compareData] = await Promise.all([
    medicalRecordService.getPatientTimeline({ patientHealthId: req.params.healthId }, req.user, {}),
    medicalRecordService.compareLabReports({ patientHealthId: req.params.healthId }, req.user, ''),
  ]);

  const aiResult = await geminiService.summarizeMedicalHistory({
    stats: historyData.stats,
    timeline: historyData.timeline,
    comparisons: compareData.parameterComparisons,
  });

  await prisma.auditEvent.create({
    data: {
      userId: req.user.id,
      action: 'AI_HISTORY_SUMMARY_GENERATED',
      resource: 'patients',
      resourceId: historyData.patient.id,
      details: { provider: aiResult.provider, recordsCount: historyData.stats.totalRecords },
    },
  });

  return ApiResponse.success(
    res,
    {
      ...aiResult,
      sourceStats: historyData.stats,
    },
    'AI-assisted medical history summary generated'
  );
});

/**
 * POST /api/v1/medical-records/lab-reports/:id/ai-summary
 */
const summarizeLabReport = asyncHandler(async (req, res) => {
  const report = await prisma.labReport.findUnique({
    where: { id: req.params.id },
    include: {
      observations: true,
      organization: { select: { name: true, city: true } },
    },
  });

  if (!report) {
    throw new NotFoundError('Laboratory report not found.');
  }

  await verifyRecordAccess(req.user, report.patientId, report.organizationId);

  // Look up an earlier report of the same test if available
  const previousReport = await prisma.labReport.findFirst({
    where: {
      patientId: report.patientId,
      testName: report.testName,
      testDate: { lt: report.testDate },
    },
    include: { observations: true },
    orderBy: { testDate: 'desc' },
  });

  const aiResult = await geminiService.summarizeLabReport(report, previousReport);

  return ApiResponse.success(
    res,
    {
      ...aiResult,
      sourceReport: report,
      previousReport,
    },
    'AI-assisted lab report summary generated'
  );
});

const router = Router();

router.get('/my-history', authenticateToken, authorizeRoles('PATIENT'), getMyHistory);

router.get(
  '/patient/:healthId',
  authenticateToken,
  authorizeRoles(
    'DOCTOR',
    'HOSPITAL_ADMIN',
    'SUPER_ADMIN',
    'LAB_PROFESSIONAL',
    'RADIOLOGY_PROFESSIONAL',
    'OTHER_PROFESSIONAL'
  ),
  getPatientHistory
);

router.get(
  '/patient/:healthId/compare',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'),
  compareLabReports
);

router.post(
  '/check-duplicate-test',
  authenticateToken,
  authorizeRoles('DOCTOR', 'LAB_PROFESSIONAL', 'RADIOLOGY_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  validate(duplicateTestSchema),
  checkDuplicateTest
);

router.post(
  '/patient/:healthId/ai-summary',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'),
  generateHistorySummary
);

router.post(
  '/lab-reports/:id/ai-summary',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR', 'LAB_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  summarizeLabReport
);

export default router;
