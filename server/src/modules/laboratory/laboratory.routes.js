/**
 * Laboratory Module - Validation, Service & Routes
 * Handles structured lab test results (CBC, Blood Sugar, HbA1c, LFT, KFT, etc.) and original PDF/image uploads.
 * Strict RBAC: Doctors cannot upload lab reports in place of laboratory professionals.
 */
import Joi from 'joi';
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { uploadMedicalFile } from '../../middleware/upload.js';
import { resolvePatient, getVerifiedMember } from '../../utils/clinicalHelpers.js';
import { NotFoundError, ForbiddenError, ValidationError } from '../../utils/errors.js';

const labSchema = Joi.object({
  patientId: Joi.string().uuid().optional(),
  patientHealthId: Joi.string().trim().optional(),
  encounterId: Joi.string().uuid().allow(null, '').optional(),
  category: Joi.string().trim().required(),
  testName: Joi.string().trim().min(2).max(300).required(),
  testDate: Joi.date().iso().required(),
  performedBy: Joi.string().trim().required(),
  verifiedBy: Joi.string().trim().allow(null, '').optional(),
  notes: Joi.string().trim().allow(null, '').optional(),
  observations: Joi.array()
    .items(
      Joi.object({
        parameter: Joi.string().trim().required(),
        value: Joi.string().trim().required(),
        unit: Joi.string().trim().allow(null, '').optional(),
        referenceRange: Joi.string().trim().allow(null, '').optional(),
        isAbnormal: Joi.boolean().default(false),
        notes: Joi.string().trim().allow(null, '').optional(),
      })
    )
    .optional(),
}).or('patientId', 'patientHealthId');

const uploadLabReport = asyncHandler(async (req, res) => {
  // Parse observations if sent via multipart/form-data as JSON string
  const body = { ...req.body };
  if (typeof body.observations === 'string') {
    try {
      body.observations = JSON.parse(body.observations);
    } catch {
      throw new ValidationError('Invalid JSON format for observations');
    }
  }

  const { error, value } = labSchema.validate(body, { abortEarly: false, stripUnknown: true });
  if (error) {
    throw new ValidationError(
      'Validation failed',
      error.details.map((d) => d.message)
    );
  }

  const patient = await resolvePatient(value);
  const staffMember = await getVerifiedMember(req.user.id);

  const report = await prisma.$transaction(async (tx) => {
    const created = await tx.labReport.create({
      data: {
        patientId: patient.id,
        organizationId: staffMember.organizationId,
        encounterId: value.encounterId || null,
        uploadedById: staffMember.id,
        category: value.category,
        testName: value.testName,
        testDate: new Date(value.testDate),
        status: value.verifiedBy ? 'VERIFIED' : 'COMPLETED',
        performedBy: value.performedBy,
        verifiedBy: value.verifiedBy || null,
        notes: value.notes || null,
        observations: value.observations?.length
          ? {
              create: value.observations.map((obs) => ({
                parameter: obs.parameter,
                value: obs.value,
                unit: obs.unit || null,
                referenceRange: obs.referenceRange || null,
                isAbnormal: Boolean(obs.isAbnormal),
                notes: obs.notes || null,
              })),
            }
          : undefined,
      },
      include: { observations: true },
    });

    let documentRecord = null;
    if (req.file) {
      documentRecord = await tx.medicalDocument.create({
        data: {
          patientId: patient.id,
          organizationId: staffMember.organizationId,
          encounterId: value.encounterId || null,
          labReportId: created.id,
          category: value.category,
          title: `${value.testName} - Lab Report`,
          fileName: req.file.originalname,
          filePath: req.file.path,
          fileType: req.file.mimetype,
          fileSize: req.file.size,
          uploadedById: req.user.id,
          isVerified: Boolean(value.verifiedBy),
        },
      });
    }

    await tx.notification.create({
      data: {
        patientId: patient.id,
        title: `New Lab Report: ${value.testName}`,
        message: `${staffMember.organization.name} uploaded your ${value.testName} report.`,
        type: 'LAB_REPORT_UPLOADED',
        metadata: { labReportId: created.id, category: value.category },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'LAB_REPORT_UPLOADED',
        resource: 'lab_reports',
        resourceId: created.id,
        details: {
          patientHealthId: patient.healthId,
          testName: value.testName,
          hasFile: Boolean(req.file),
        },
      },
    });

    return { ...created, documents: documentRecord ? [documentRecord] : [] };
  });

  return ApiResponse.created(res, report, 'Laboratory report uploaded successfully');
});

const verifyLabReport = asyncHandler(async (req, res) => {
  const staffMember = await getVerifiedMember(req.user.id);
  const report = await prisma.labReport.findUnique({ where: { id: req.params.id } });

  if (!report) {
    throw new NotFoundError('Laboratory report not found.');
  }
  if (report.organizationId !== staffMember.organizationId) {
    throw new ForbiddenError('Cannot verify a report from another organization.');
  }

  const updated = await prisma.labReport.update({
    where: { id: report.id },
    data: {
      status: 'VERIFIED',
      verifiedBy: req.body.verifiedBy || `${req.user.firstName} ${req.user.lastName}`,
    },
  });

  return ApiResponse.success(res, updated, 'Laboratory report verified successfully');
});

const router = Router();
router.post(
  '/',
  authenticateToken,
  authorizeRoles('LAB_PROFESSIONAL', 'OTHER_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  uploadMedicalFile.single('file'),
  uploadLabReport
);

router.patch(
  '/:id/verify',
  authenticateToken,
  authorizeRoles('LAB_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  verifyLabReport
);

export default router;
