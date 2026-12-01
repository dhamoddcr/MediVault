/**
 * Imaging & Radiology Module - Validation, Service & Routes
 * Handles MRI, CT Scan, X-Ray, Ultrasound, PET Scan reports and image attachments.
 * Strict RBAC: Doctors cannot upload radiology reports in place of radiology professionals.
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

const imagingSchema = Joi.object({
  patientId: Joi.string().uuid().optional(),
  patientHealthId: Joi.string().trim().optional(),
  encounterId: Joi.string().uuid().allow(null, '').optional(),
  category: Joi.string().trim().required(), // e.g., MRI, CT Scan, X-ray, Ultrasound
  studyName: Joi.string().trim().min(2).max(300).required(),
  bodyPart: Joi.string().trim().allow(null, '').optional(),
  studyDate: Joi.date().iso().required(),
  findings: Joi.string().trim().allow(null, '').optional(),
  impression: Joi.string().trim().allow(null, '').optional(),
  performedBy: Joi.string().trim().required(),
  reportedBy: Joi.string().trim().allow(null, '').optional(),
}).or('patientId', 'patientHealthId');

const uploadImagingReport = asyncHandler(async (req, res) => {
  const { error, value } = imagingSchema.validate(req.body, {
    abortEarly: false,
    stripUnknown: true,
  });
  if (error) {
    throw new ValidationError(
      'Validation failed',
      error.details.map((d) => d.message)
    );
  }

  const patient = await resolvePatient(value);
  const staffMember = await getVerifiedMember(req.user.id);

  const report = await prisma.$transaction(async (tx) => {
    const created = await tx.imagingReport.create({
      data: {
        patientId: patient.id,
        organizationId: staffMember.organizationId,
        encounterId: value.encounterId || null,
        uploadedById: staffMember.id,
        category: value.category,
        studyName: value.studyName,
        bodyPart: value.bodyPart || null,
        studyDate: new Date(value.studyDate),
        findings: value.findings || null,
        impression: value.impression || null,
        status: value.reportedBy ? 'VERIFIED' : 'COMPLETED',
        performedBy: value.performedBy,
        reportedBy: value.reportedBy || null,
      },
    });

    let documentRecord = null;
    if (req.file) {
      documentRecord = await tx.medicalDocument.create({
        data: {
          patientId: patient.id,
          organizationId: staffMember.organizationId,
          encounterId: value.encounterId || null,
          imagingReportId: created.id,
          category: value.category,
          title: `${value.studyName} - Radiology Image/Report`,
          fileName: req.file.originalname,
          filePath: req.file.path,
          fileType: req.file.mimetype,
          fileSize: req.file.size,
          uploadedById: req.user.id,
          isVerified: Boolean(value.reportedBy),
        },
      });
    }

    await tx.notification.create({
      data: {
        patientId: patient.id,
        title: `New Radiology Report: ${value.studyName}`,
        message: `${staffMember.organization.name} uploaded your ${value.category} (${value.studyName}) report.`,
        type: 'IMAGING_REPORT_UPLOADED',
        metadata: { imagingReportId: created.id, category: value.category },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'IMAGING_REPORT_UPLOADED',
        resource: 'imaging_reports',
        resourceId: created.id,
        details: {
          patientHealthId: patient.healthId,
          studyName: value.studyName,
          hasFile: Boolean(req.file),
        },
      },
    });

    return { ...created, documents: documentRecord ? [documentRecord] : [] };
  });

  return ApiResponse.created(res, report, 'Radiology report uploaded successfully');
});

const verifyImagingReport = asyncHandler(async (req, res) => {
  const staffMember = await getVerifiedMember(req.user.id);
  const report = await prisma.imagingReport.findUnique({ where: { id: req.params.id } });

  if (!report) {
    throw new NotFoundError('Radiology report not found.');
  }
  if (report.organizationId !== staffMember.organizationId) {
    throw new ForbiddenError('Cannot verify a report from another organization.');
  }

  const updated = await prisma.imagingReport.update({
    where: { id: report.id },
    data: {
      status: 'VERIFIED',
      reportedBy: req.body.reportedBy || `${req.user.firstName} ${req.user.lastName}`,
    },
  });

  return ApiResponse.success(res, updated, 'Radiology report verified successfully');
});

const router = Router();
router.post(
  '/',
  authenticateToken,
  authorizeRoles('RADIOLOGY_PROFESSIONAL', 'OTHER_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  uploadMedicalFile.single('file'),
  uploadImagingReport
);

router.patch(
  '/:id/verify',
  authenticateToken,
  authorizeRoles('RADIOLOGY_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  verifyImagingReport
);

export default router;
