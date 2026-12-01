/**
 * Super Admin Module - Platform Metrics & User Management
 */
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { NotFoundError, BadRequestError } from '../../utils/errors.js';

/**
 * GET /api/v1/admin/stats
 */
const getPlatformStats = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalPatients,
    totalOrganizations,
    verifiedOrganizations,
    totalEncounters,
    totalLabReports,
    totalImagingReports,
    activeConsents,
    emergencyAccessCount,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.patient.count(),
    prisma.organization.count(),
    prisma.organization.count({ where: { isVerified: true } }),
    prisma.encounter.count(),
    prisma.labReport.count(),
    prisma.imagingReport.count(),
    prisma.consent.count({ where: { status: 'APPROVED' } }),
    prisma.auditEvent.count({ where: { action: 'EMERGENCY_ACCESS_GRANTED' } }),
  ]);

  return ApiResponse.success(
    res,
    {
      totalUsers,
      totalPatients,
      totalOrganizations,
      verifiedOrganizations,
      pendingOrganizations: totalOrganizations - verifiedOrganizations,
      totalEncounters,
      totalLabReports,
      totalImagingReports,
      activeConsents,
      emergencyAccessCount,
    },
    'Platform statistics retrieved'
  );
});

/**
 * GET /api/v1/admin/users
 */
const getUsers = asyncHandler(async (req, res) => {
  const { role, q } = req.query;
  const where = {};
  if (role) where.role = role;
  if (q) {
    where.OR = [
      { firstName: { contains: q, mode: 'insensitive' } },
      { lastName: { contains: q, mode: 'insensitive' } },
      { email: { contains: q, mode: 'insensitive' } },
    ];
  }

  const users = await prisma.user.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      patient: { select: { healthId: true } },
      organizationMembers: {
        select: { organization: { select: { name: true } } },
      },
    },
  });

  return ApiResponse.success(res, users, 'Users retrieved successfully');
});

/**
 * PATCH /api/v1/admin/users/:id/toggle-status
 */
const toggleUserStatus = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user) {
    throw new NotFoundError('User not found.');
  }
  if (user.id === req.user.id) {
    throw new BadRequestError('Super Admin cannot deactivate their own account.');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { isActive: !user.isActive },
    select: { id: true, email: true, firstName: true, lastName: true, role: true, isActive: true },
  });

  await prisma.auditEvent.create({
    data: {
      userId: req.user.id,
      action: updated.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
      resource: 'users',
      resourceId: updated.id,
      details: { targetEmail: updated.email, role: updated.role },
    },
  });

  return ApiResponse.success(
    res,
    updated,
    `User ${updated.isActive ? 'activated' : 'deactivated'} successfully`
  );
});

const router = Router();
router.use(authenticateToken, authorizeRoles('SUPER_ADMIN'));

router.get('/stats', getPlatformStats);
router.get('/users', getUsers);
router.patch('/users/:id/toggle-status', toggleUserStatus);

export default router;
