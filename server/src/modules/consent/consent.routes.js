/**
 * Consent Module - Consent Management, Revocation & Patient Access Audit Logs
 */
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../utils/errors.js';

/**
 * GET /api/v1/consents/my-consents (Patient views all consents)
 */
const getMyConsents = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const consents = await prisma.consent.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    include: {
      organization: { select: { id: true, name: true, city: true, state: true, type: true } },
    },
  });

  const now = new Date();
  const formatted = consents.map((c) => ({
    ...c,
    effectiveStatus:
      c.status === 'APPROVED' && c.expiresAt && c.expiresAt < now ? 'EXPIRED' : c.status,
  }));

  return ApiResponse.success(res, formatted, 'Consents retrieved successfully');
});

/**
 * PATCH /api/v1/consents/:id/revoke (Patient revokes future access)
 */
const revokeConsent = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const consent = await prisma.consent.findUnique({
    where: { id: req.params.id },
    include: { organization: { select: { name: true } } },
  });

  if (!consent) {
    throw new NotFoundError('Consent record not found.');
  }
  if (consent.patientId !== patientId) {
    throw new ForbiddenError('You can only revoke your own consent permissions.');
  }
  if (consent.status === 'REVOKED') {
    throw new BadRequestError('This consent is already revoked.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rev = await tx.consent.update({
      where: { id: consent.id },
      data: {
        status: 'REVOKED',
        revokedAt: new Date(),
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'CONSENT_REVOKED',
        resource: 'consents',
        resourceId: consent.id,
        details: { organizationName: consent.organization.name },
      },
    });

    return rev;
  });

  return ApiResponse.success(
    res,
    updated,
    `Access revoked for ${consent.organization.name}. They can no longer view your cross-hospital records.`
  );
});

/**
 * GET /api/v1/consents/access-history (Patient views who accessed their records)
 */
const getAccessHistory = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;

  const events = await prisma.auditEvent.findMany({
    where: {
      OR: [
        { resource: 'patients', resourceId: patientId },
        { resource: 'consents' },
      ],
      action: {
        in: [
          'MEDICAL_HISTORY_VIEWED',
          'CONSENT_APPROVED',
          'CONSENT_REJECTED',
          'CONSENT_REVOKED',
          'EMERGENCY_ACCESS_GRANTED',
        ],
      },
    },
    orderBy: { createdAt: 'desc' },
    take: 50,
    include: {
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          role: true,
          organizationMembers: {
            select: { organization: { select: { name: true, city: true } } },
          },
        },
      },
    },
  });

  return ApiResponse.success(res, events, 'Access history retrieved successfully');
});

const router = Router();

router.get('/my-consents', authenticateToken, authorizeRoles('PATIENT'), getMyConsents);
router.patch('/:id/revoke', authenticateToken, authorizeRoles('PATIENT'), revokeConsent);
router.get('/access-history', authenticateToken, authorizeRoles('PATIENT'), getAccessHistory);

export default router;
