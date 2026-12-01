/**
 * Diagnosis Module - Validation, Service & Routes
 */
import Joi from 'joi';
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { getVerifiedMember } from '../../utils/clinicalHelpers.js';
import { NotFoundError, ForbiddenError } from '../../utils/errors.js';

export const createDiagnosisSchema = Joi.object({
  encounterId: Joi.string().uuid().required(),
  code: Joi.string().trim().max(20).allow(null, '').optional(),
  name: Joi.string().trim().min(2).max(500).required(),
  description: Joi.string().trim().allow(null, '').optional(),
  type: Joi.string()
    .valid('PRELIMINARY', 'CONFIRMED', 'DIFFERENTIAL', 'CHRONIC', 'RESOLVED')
    .default('PRELIMINARY'),
  severity: Joi.string().valid('MILD', 'MODERATE', 'SEVERE', 'CRITICAL').allow(null).optional(),
  notes: Joi.string().trim().allow(null, '').optional(),
});

const addDiagnosis = asyncHandler(async (req, res) => {
  const doctorMember = await getVerifiedMember(req.user.id);
  const encounter = await prisma.encounter.findUnique({
    where: { id: req.body.encounterId },
  });

  if (!encounter) {
    throw new NotFoundError('Encounter not found.');
  }
  if (encounter.organizationId !== doctorMember.organizationId) {
    throw new ForbiddenError('Cannot add diagnosis to an encounter from another organization.');
  }

  const diagnosis = await prisma.$transaction(async (tx) => {
    const created = await tx.diagnosis.create({
      data: {
        patientId: encounter.patientId,
        encounterId: encounter.id,
        doctorId: doctorMember.id,
        code: req.body.code || null,
        name: req.body.name,
        description: req.body.description || null,
        type: req.body.type || 'PRELIMINARY',
        severity: req.body.severity || null,
        notes: req.body.notes || null,
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'DIAGNOSIS_ADDED',
        resource: 'diagnoses',
        resourceId: created.id,
        details: { encounterId: encounter.id, diagnosisName: created.name, code: created.code },
      },
    });

    return created;
  });

  return ApiResponse.created(res, diagnosis, 'Diagnosis recorded successfully');
});

const router = Router();
router.post(
  '/',
  authenticateToken,
  authorizeRoles('DOCTOR'),
  validate(createDiagnosisSchema),
  addDiagnosis
);

export default router;
