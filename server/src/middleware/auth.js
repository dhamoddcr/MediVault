/**
 * Authentication and Authorization Middleware
 * Verifies JWT tokens and enforces Role-Based Access Control (RBAC).
 */
import jwt from 'jsonwebtoken';
import config from '../config/index.js';
import prisma from '../config/database.js';
import { UnauthorizedError, ForbiddenError } from '../utils/errors.js';
import { asyncHandler } from '../utils/asyncHandler.js';

/**
 * Verify JWT Bearer token and attach authenticated user to req.user
 */
export const authenticateToken = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new UnauthorizedError('Authentication token required. Please sign in.');
  }

  const token = authHeader.split(' ')[1];

  let decoded;
  try {
    decoded = jwt.verify(token, config.jwt.secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      throw new UnauthorizedError('Session has expired. Please sign in again.');
    }
    throw new UnauthorizedError('Invalid authentication token.');
  }

  // Fetch active user from database
  const user = await prisma.user.findUnique({
    where: { id: decoded.userId },
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      isVerified: true,
      patient: {
        select: {
          id: true,
          healthId: true,
          dateOfBirth: true,
          gender: true,
          bloodGroup: true,
          city: true,
          state: true,
        },
      },
      organizationMembers: {
        where: { isActive: true },
        select: {
          id: true,
          organizationId: true,
          departmentId: true,
          designation: true,
          organization: {
            select: {
              id: true,
              name: true,
              type: true,
              isVerified: true,
            },
          },
        },
      },
    },
  });

  if (!user) {
    throw new UnauthorizedError('User account not found.');
  }

  if (!user.isActive) {
    throw new ForbiddenError('Account has been deactivated. Please contact support.');
  }

  // Attach user to request
  req.user = user;
  next();
});

/**
 * Enforce Role-Based Access Control
 * @param  {...string} allowedRoles - Array of allowed roles (e.g. 'SUPER_ADMIN', 'DOCTOR')
 */
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      throw new UnauthorizedError('Authentication required.');
    }

    if (!allowedRoles.includes(req.user.role)) {
      throw new ForbiddenError(
        `Access denied. Role '${req.user.role}' does not have permission to perform this action.`
      );
    }

    next();
  };
};
