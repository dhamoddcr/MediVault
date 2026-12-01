/**
 * Medical Document Storage & Verification Module
 * Supports ECG, EEG, Discharge Summaries, Surgery Reports, Vaccination & General Records.
 */
import Joi from 'joi';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { uploadMedicalFile } from '../../middleware/upload.js';
import { resolvePatient, getVerifiedMember, verifyRecordAccess } from '../../utils/clinicalHelpers.js';
import { BadRequestError, NotFoundError, ForbiddenError, ValidationError } from '../../utils/errors.js';

const uploadDocSchema = Joi.object({
  patientId: Joi.string().uuid().optional(),
  patientHealthId: Joi.string().trim().optional(),
  encounterId: Joi.string().uuid().allow(null, '').optional(),
  category: Joi.string().trim().required(), // e.g. ECG, EEG, Discharge Summary, Vaccination, Other
  title: Joi.string().trim().min(2).max(300).required(),
  description: Joi.string().trim().allow(null, '').optional(),
}).or('patientId', 'patientHealthId');

const uploadDocument = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new BadRequestError('A medical document file (PDF or Image) is required.');
  }

  const { error, value } = uploadDocSchema.validate(req.body, {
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

  const document = await prisma.$transaction(async (tx) => {
    const created = await tx.medicalDocument.create({
      data: {
        patientId: patient.id,
        organizationId: staffMember.organizationId,
        encounterId: value.encounterId || null,
        category: value.category,
        title: value.title,
        description: value.description || null,
        fileName: req.file.originalname,
        filePath: req.file.path,
        fileType: req.file.mimetype,
        fileSize: req.file.size,
        uploadedById: req.user.id,
        isVerified: false,
      },
    });

    await tx.notification.create({
      data: {
        patientId: patient.id,
        title: `New Medical Document: ${value.title}`,
        message: `${staffMember.organization.name} uploaded a ${value.category} document to your MediVault.`,
        type: 'DOCUMENT_UPLOADED',
        metadata: { documentId: created.id, category: value.category },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'DOCUMENT_UPLOADED',
        resource: 'medical_documents',
        resourceId: created.id,
        details: { patientHealthId: patient.healthId, category: value.category, title: value.title },
      },
    });

    return created;
  });

  return ApiResponse.created(res, document, 'Medical document uploaded and stored securely');
});

const downloadDocument = asyncHandler(async (req, res) => {
  const doc = await prisma.medicalDocument.findUnique({
    where: { id: req.params.id },
  });

  if (!doc) {
    throw new NotFoundError('Medical document not found.');
  }

  // Enforce strict ownership / organization / consent check
  await verifyRecordAccess(req.user, doc.patientId, doc.organizationId);

  if (!fs.existsSync(doc.filePath)) {
    throw new NotFoundError('Document file not found on storage server.');
  }

  await prisma.auditEvent.create({
    data: {
      userId: req.user.id,
      action: 'DOCUMENT_DOWNLOADED',
      resource: 'medical_documents',
      resourceId: doc.id,
      details: { fileName: doc.fileName, role: req.user.role },
    },
  });

  return res.download(path.resolve(doc.filePath), doc.fileName);
});

const verifyDocument = asyncHandler(async (req, res) => {
  const staffMember = await getVerifiedMember(req.user.id);
  const doc = await prisma.medicalDocument.findUnique({ where: { id: req.params.id } });

  if (!doc) {
    throw new NotFoundError('Medical document not found.');
  }
  if (doc.organizationId !== staffMember.organizationId) {
    throw new ForbiddenError('Cannot verify a document from another organization.');
  }

  const updated = await prisma.medicalDocument.update({
    where: { id: doc.id },
    data: { isVerified: true },
  });

  return ApiResponse.success(res, updated, 'Medical document verified successfully');
});

const router = Router();
router.post(
  '/',
  authenticateToken,
  authorizeRoles('LAB_PROFESSIONAL', 'RADIOLOGY_PROFESSIONAL', 'OTHER_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  uploadMedicalFile.single('file'),
  uploadDocument
);

router.get('/:id/download', authenticateToken, downloadDocument);

router.patch(
  '/:id/verify',
  authenticateToken,
  authorizeRoles('LAB_PROFESSIONAL', 'RADIOLOGY_PROFESSIONAL', 'HOSPITAL_ADMIN'),
  verifyDocument
);

export default router;
