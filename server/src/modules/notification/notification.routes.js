/**
 * Notification Module - Patient Notifications & Read Tracking
 */
import { Router } from 'express';
import prisma from '../../config/database.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';
import { NotFoundError, ForbiddenError } from '../../utils/errors.js';

/**
 * GET /api/v1/notifications
 */
const getMyNotifications = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { patientId },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.notification.count({
      where: { patientId, isRead: false },
    }),
  ]);

  return ApiResponse.success(
    res,
    { notifications, unreadCount },
    'Notifications retrieved successfully'
  );
});

/**
 * PATCH /api/v1/notifications/:id/read
 */
const markAsRead = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  const notif = await prisma.notification.findUnique({ where: { id: req.params.id } });

  if (!notif) {
    throw new NotFoundError('Notification not found.');
  }
  if (notif.patientId !== patientId) {
    throw new ForbiddenError('Cannot update another patient’s notification.');
  }

  const updated = await prisma.notification.update({
    where: { id: notif.id },
    data: { isRead: true },
  });

  return ApiResponse.success(res, updated, 'Notification marked as read');
});

/**
 * PATCH /api/v1/notifications/read-all
 */
const markAllAsRead = asyncHandler(async (req, res) => {
  const patientId = req.user.patient?.id;
  await prisma.notification.updateMany({
    where: { patientId, isRead: false },
    data: { isRead: true },
  });

  return ApiResponse.success(res, null, 'All notifications marked as read');
});

const router = Router();
router.get('/', authenticateToken, authorizeRoles('PATIENT'), getMyNotifications);
router.patch('/read-all', authenticateToken, authorizeRoles('PATIENT'), markAllAsRead);
router.patch('/:id/read', authenticateToken, authorizeRoles('PATIENT'), markAsRead);

export default router;
