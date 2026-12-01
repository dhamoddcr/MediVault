/**
 * Organization Module - Routes
 */
import { Router } from 'express';
import organizationController from './organization.controller.js';
import { validate } from '../../middleware/validate.js';
import {
  registerOrgSchema,
  verifyOrgSchema,
  departmentSchema,
  onboardStaffSchema,
} from './organization.validator.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

const router = Router();

// 1. Public route: Register any healthcare organization in India
router.post('/register', validate(registerOrgSchema), organizationController.register);

// 2. Organization directory / filtering
router.get('/', organizationController.getAll);
router.get('/:id', organizationController.getById);

// 3. Super Admin verification
router.patch(
  '/:id/verify',
  authenticateToken,
  authorizeRoles('SUPER_ADMIN'),
  validate(verifyOrgSchema),
  organizationController.verify
);

// 4. Department management
router.get('/:id/departments', organizationController.getDepartments);
router.post(
  '/:id/departments',
  authenticateToken,
  authorizeRoles('HOSPITAL_ADMIN', 'SUPER_ADMIN'),
  validate(departmentSchema),
  organizationController.createDepartment
);

// 5. Staff management (Doctors, Lab Technicians, Radiologists)
router.get(
  '/:id/staff',
  authenticateToken,
  authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR', 'SUPER_ADMIN'),
  organizationController.getStaff
);
router.post(
  '/:id/staff',
  authenticateToken,
  authorizeRoles('HOSPITAL_ADMIN', 'SUPER_ADMIN'),
  validate(onboardStaffSchema),
  organizationController.onboardStaff
);

export default router;
