/**
 * Access Request Module - Cross-Hospital Access Requests, Approval/Rejection & Emergency Access
 */
import Joi from 'joi';
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { resolvePatient, getVerifiedMember } from '../../utils/clinicalHelpers.js';
import { NotFoundError, ForbiddenError, BadRequestError } from '../../utils/errors.js';

const VALID_CATEGORIES = [
  'ALL',
  'ENCOUNTER',
  'DIAGNOSIS',
  'PRESCRIPTION',
  'LAB_REPORT',
  'IMAGING_REPORT',
  'DOCUMENT',
];

const createRequestSchema = Joi.object({
  patientHealthId: Joi.string().trim().required(),
  purpose: Joi.string().trim().min(5).max(500).required(),
  categories: Joi.array()
    .items(Joi.string().valid(...VALID_CATEGORIES))
    .min(1)
    .default(['ALL']),
  expiresInDays: Joi.number().integer().min(1).max(365).default(30),
});

const respondSchema = Joi.object({
  action: Joi.string().valid('APPROVE', 'REJECT').required(),
  categories: Joi.array()
    .items(Joi.string().valid(...VALID_CATEGORIES))
    .min(1)
    .optional(),
  expiresInDays: Joi.number().integer().min(1).max(365).optional(),
});

const emergencySchema = Joi.object({
  patientHealthId: Joi.string().trim().required(),
  emergencyReason: Joi.string().trim().min(10).max(500).required().messages({
    'string.min': 'Emergency justification must be at least 10 characters for audit compliance',
  }),
});

/**
 * POST /api/v1/access-requests (Doctor / Hospital Admin requests patient's cross-hospital records)
 */
const createAccessRequest = asyncHandler(async (req, res) => {
  const patient = await resolvePatient({ patientHealthId: req.body.patientHealthId });
  const staffMember = await getVerifiedMember(req.user.id);

  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + (req.body.expiresInDays || 30));

  const request = await prisma.$transaction(async (tx) => {
    const created = await tx.accessRequest.create({
      data: {
        patientId: patient.id,
        requestingOrgId: staffMember.organizationId,
        requestedById: req.user.id,
        status: 'PENDING',
        purpose: req.body.purpose,
        categories: req.body.categories || ['ALL'],
        expiresAt,
      },
      include: {
        requestingOrg: { select: { id: true, name: true, city: true, type: true } },
      },
    });

    await tx.notification.create({
      data: {
        patientId: patient.id,
        title: `Access Request from ${staffMember.organization.name}`,
        message: `Dr./Staff ${req.user.firstName} ${req.user.lastName} at ${staffMember.organization.name} requested access to your medical history (${created.categories.join(', ')}). Purpose: ${created.purpose}`,
        type: 'ACCESS_REQUEST',
        metadata: { accessRequestId: created.id, organizationId: staffMember.organizationId },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'ACCESS_REQUEST_CREATED',
        resource: 'access_requests',
        resourceId: created.id,
        details: {
          patientHealthId: patient.healthId,
          organizationName: staffMember.organization.name,
          categories: created.categories,
        },
      },
    });

    return created;
  });

  return ApiResponse.created(res, request, 'Access request sent to patient for approval');
});

/**
 * GET /api/v1/access-requests/my-requests (Patient views incoming requests)
 */
const getMyRequests = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const requests = await prisma.accessRequest.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
    include: {
      requestingOrg: { select: { id: true, name: true, city: true, state: true, type: true } },
    },
  });

  // Enrich with requesting user name
  const requesterIds = [...new Set(requests.map((r) => r.requestedById))];
  const requesters = await prisma.user.findMany({
    where: { id: { in: requesterIds } },
    select: { id: true, firstName: true, lastName: true, role: true },
  });
  const requesterMap = new Map(requesters.map((u) => [u.id, u]));

  const enriched = requests.map((r) => ({
    ...r,
    requestedBy: requesterMap.get(r.requestedById) || null,
  }));

  return ApiResponse.success(res, enriched, 'Access requests retrieved');
});

/**
 * GET /api/v1/access-requests/hospital (Hospital staff views outgoing requests)
 */
const getHospitalRequests = asyncHandler(async (req, res) => {
  const staffMember = await getVerifiedMember(req.user.id);
  const requests = await prisma.accessRequest.findMany({
    where: { requestingOrgId: staffMember.organizationId },
    orderBy: { createdAt: 'desc' },
    include: {
      patient: {
        select: {
          healthId: true,
          user: { select: { firstName: true, lastName: true } },
        },
      },
    },
  });
  return ApiResponse.success(res, requests, 'Hospital access requests retrieved');
});

/**
 * POST /api/v1/access-requests/:id/respond (Patient approves or rejects request)
 */
const respondToRequest = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const accessRequest = await prisma.accessRequest.findUnique({
    where: { id: req.params.id },
    include: { requestingOrg: { select: { id: true, name: true } } },
  });

  if (!accessRequest) {
    throw new NotFoundError('Access request not found.');
  }
  if (accessRequest.patientId !== patientId) {
    throw new ForbiddenError('You can only respond to your own access requests.');
  }
  if (accessRequest.status !== 'PENDING') {
    throw new BadRequestError(`This access request has already been ${accessRequest.status.toLowerCase()}.`);
  }

  const { action, categories, expiresInDays } = req.body;
  const approvedCategories = categories || accessRequest.categories;
  let expiresAt = accessRequest.expiresAt;
  if (expiresInDays) {
    expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + expiresInDays);
  }

  const result = await prisma.$transaction(async (tx) => {
    const updatedRequest = await tx.accessRequest.update({
      where: { id: accessRequest.id },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        respondedAt: new Date(),
      },
    });

    let consent = null;
    if (action === 'APPROVE') {
      consent = await tx.consent.create({
        data: {
          patientId,
          organizationId: accessRequest.requestingOrgId,
          grantedTo: accessRequest.requestingOrgId,
          status: 'APPROVED',
          purpose: accessRequest.purpose,
          categories: approvedCategories,
          expiresAt,
          grantedAt: new Date(),
        },
      });
    }

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: action === 'APPROVE' ? 'CONSENT_APPROVED' : 'CONSENT_REJECTED',
        resource: 'consents',
        resourceId: consent?.id || accessRequest.id,
        details: {
          organizationName: accessRequest.requestingOrg.name,
          categories: approvedCategories,
          expiresAt,
        },
      },
    });

    return { accessRequest: updatedRequest, consent };
  });

  return ApiResponse.success(
    res,
    result,
    action === 'APPROVE'
      ? `Access approved for ${accessRequest.requestingOrg.name}.`
      : `Access request from ${accessRequest.requestingOrg.name} rejected.`
  );
});

/**
 * POST /api/v1/access-requests/emergency (Break-glass 24-hour emergency access with strict audit)
 */
const grantEmergencyAccess = asyncHandler(async (req, res) => {
  const patient = await resolvePatient({ patientHealthId: req.body.patientHealthId });
  const doctorMember = await getVerifiedMember(req.user.id);

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 24); // Strict 24-hour expiration

  const consent = await prisma.$transaction(async (tx) => {
    const created = await tx.consent.create({
      data: {
        patientId: patient.id,
        organizationId: doctorMember.organizationId,
        grantedTo: doctorMember.organizationId,
        status: 'APPROVED',
        purpose: `EMERGENCY_BREAK_GLASS: ${req.body.emergencyReason}`,
        categories: ['ALL'],
        expiresAt,
        grantedAt: new Date(),
      },
    });

    await tx.notification.create({
      data: {
        patientId: patient.id,
        title: 'URGENT: Emergency Break-Glass Access Used',
        message: `Dr. ${req.user.firstName} ${req.user.lastName} at ${doctorMember.organization.name} invoked 24-hour emergency access. Reason: ${req.body.emergencyReason}`,
        type: 'EMERGENCY_ACCESS',
        metadata: { consentId: created.id, organizationId: doctorMember.organizationId },
      },
    });

    await tx.auditEvent.create({
      data: {
        userId: req.user.id,
        action: 'EMERGENCY_ACCESS_GRANTED',
        resource: 'patients',
        resourceId: patient.id,
        details: {
          patientHealthId: patient.healthId,
          organizationName: doctorMember.organization.name,
          reason: req.body.emergencyReason,
          expiresAt,
        },
        ipAddress: req.ip,
      },
    });

    return created;
  });

  return ApiResponse.created(
    res,
    consent,
    'Emergency 24-hour access granted and logged for compliance review.'
  );
});

const router = Router();

router.post(
  '/',
  authenticateToken,
  authorizeRoles('DOCTOR', 'HOSPITAL_ADMIN'),
  validate(createRequestSchema),
  createAccessRequest
);

router.get(
  '/my-requests',
  authenticateToken,
  authorizeRoles('PATIENT'),
  getMyRequests
);

router.get(
  '/hospital',
  authenticateToken,
  authorizeRoles('DOCTOR', 'HOSPITAL_ADMIN'),
  getHospitalRequests
);

router.post(
  '/:id/respond',
  authenticateToken,
  authorizeRoles('PATIENT'),
  validate(respondSchema),
  respondToRequest
);

router.post(
  '/emergency',
  authenticateToken,
  authorizeRoles('DOCTOR'),
  validate(emergencySchema),
  grantEmergencyAccess
);

export default router;
