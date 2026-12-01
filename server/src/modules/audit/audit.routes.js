/**
 * Audit Module - Security & Platform Activity Monitoring (Super Admin)
 */
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

/**
 * GET /api/v1/audit
 */
const getAuditEvents = asyncHandler(async (req, res) => {
  const { action, limit = 50 } = req.query;
  const where = {};
  if (action) where.action = action;

  const events = await prisma.auditEvent.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: Math.min(parseInt(limit, 10) || 50, 200),
    include: {
      user: {
        select: { id: true, firstName: true, lastName: true, email: true, role: true },
      },
    },
  });

  return ApiResponse.success(res, events, 'Audit events retrieved successfully');
});

const router = Router();
router.get('/', authenticateToken, authorizeRoles('SUPER_ADMIN'), getAuditEvents);

export default router;
