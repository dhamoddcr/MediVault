/**
 * Prescription Module - Validation, Service & Routes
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

export const createPrescriptionSchema = Joi.object({
  encounterId: Joi.string().uuid().required(),
  notes: Joi.string().trim().allow(null, '').optional(),
  validUntil: Joi.date().iso().allow(null).optional(),
  items: Joi.array()
    .items(
      Joi.object({
        medicineName: Joi.string().trim().min(2).max(300).required(),
        dosage: Joi.string().trim().required(),
        frequency: Joi.string().trim().required(),
        duration: Joi.string().trim().required(),
        route: Joi.string().trim().allow(null, '').optional(),
        instructions: Joi.string().trim().allow(null, '').optional(),
      })
    )
    .min(1)
    .required()
    .messages({
      'array.min': 'At least one medicine item is required in a prescription',
    }),
});

const createPrescription = asyncHandler(async (req, res) => {
  const doctorMember = await getVerifiedMember(req.user.id);
  const encounter = await prisma.encounter.findUnique({
    where: { id: req.body.encounterId },
  });

  if (!encounter) {
    throw new NotFoundError('Encounter not found.');
  }
  if (encounter.organizationId !== doctorMember.organizationId) {
    throw new ForbiddenError('Cannot issue prescription for an encounter from another organization.');
  }

  const prescription = await prisma.$transaction(async (tx) => {
    const created = await tx.prescription.create({
      data: {
        patientId: encounter.patientId,
        encounterId: encounter.id,
        doctorId: doctorMember.id,
        notes: req.body.notes || null,
        validUntil: req.body.validUntil ? new Date(req.body.validUntil) : null,
        items: {
          create: req.body.items.map((item) => ({
            medicineName: item.medicineName,
            dosage: item.dosage,
            frequency: item.frequency,
            duration: item.duration,
            route: item.route || 'Oral',
            instructions: item.instructions || null,
          })),
        },
      },
      include: { items: true },
    });

    await tx.notification.create({
      data: {
        patientId: encounter.patientId,
        title: 'New Digital Prescription Issued',
        message: `Dr. ${req.user.firstName} ${req.user.lastName} issued a digital prescription with ${created.items.length} medicine(s).`,
        type: 'PRESCRIPTION_ISSUED',
        metadata: { prescriptionId: created.id, encounterId: encounter.id },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'PRESCRIPTION_CREATED',
        resource: 'prescriptions',
        resourceId: created.id,
        details: { encounterId: encounter.id, itemCount: created.items.length },
      },
    });

    return created;
  });

  return ApiResponse.created(res, prescription, 'Digital prescription issued successfully');
});

const router = Router();
router.post(
  '/',
  authenticateToken,
  authorizeRoles('DOCTOR'),
  validate(createPrescriptionSchema),
  createPrescription
);

export default router;
