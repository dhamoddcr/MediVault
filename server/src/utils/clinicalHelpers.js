/**
 * Shared Clinical Helpers
 * Reused across encounter, diagnosis, prescription, laboratory, imaging, and document modules.
 */
import prisma from '../config/database.js';
import { NotFoundError, ForbiddenError, BadRequestError } from './errors.js';

/**
 * Resolve a patient by either internal UUID (patientId) or public Health ID (patientHealthId)
 */
export async function resolvePatient({ patientId, patientHealthId }) {
  if (!patientId && !patientHealthId) {
    throw new BadRequestError('Either patientId or patientHealthId is required.');
  }

  const where = patientHealthId
    ? { healthId: patientHealthId.trim().toUpperCase() }
    : { id: patientId };

  const patient = await prisma.patient.findUnique({
    where,
    include: {
      user: { select: { firstName: true, lastName: true, isActive: true } },
    },
  });

  if (!patient || !patient.user.isActive) {
    throw new NotFoundError('Patient not found or inactive.');
  }

  return patient;
}

/**
 * Get the active verified OrganizationMember profile for the logged-in clinical staff/doctor
 */
export async function getVerifiedMember(userId) {
  const member = await prisma.organizationMember.findFirst({
    where: { userId, isActive: true },
    include: {
      organization: true,
      department: true,
    },
  });

  if (!member) {
    throw new ForbiddenError('You are not an active member of any healthcare organization.');
  }

  if (!member.organization.isVerified) {
    throw new ForbiddenError(
      'Your healthcare organization is pending Super Admin verification. Clinical actions are locked.'
    );
  }

  return member;
}

/**
 * Check if a requesting user has access to a patient's record belonging to sourceOrgId
 */
export async function verifyRecordAccess(requestingUser, patientId, sourceOrgId) {
  if (requestingUser.role === 'SUPER_ADMIN') return true;

  // Patient owns the record
  if (requestingUser.role === 'PATIENT') {
    if (requestingUser.patient?.id === patientId) return true;
    throw new ForbiddenError('Access denied: You can only access your own medical records.');
  }

  // Healthcare staff: check same organization OR approved consent
  const member = requestingUser.organizationMembers?.[0];
  if (!member) {
    throw new ForbiddenError('Access denied: No active organization membership.');
  }

  if (member.organizationId === sourceOrgId) {
    return true;
  }

  // Cross-hospital access requires active approved consent
  const activeConsent = await prisma.consent.findFirst({
    where: {
      patientId,
      grantedTo: member.organizationId,
      status: 'APPROVED',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
  });

  if (!activeConsent) {
    throw new ForbiddenError(
      'Cross-hospital access denied. Patient consent is required to view records from another facility.'
    );
  }

  return true;
}
