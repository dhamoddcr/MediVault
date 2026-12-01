/**
 * Patient Module - Route Definitions
 */
import { Router } from 'express';
import patientController from './patient.controller.js';
import { validate } from '../../middleware/validate.js';
import {
  updateProfileSchema,
  searchPatientSchema,
  duplicateCheckSchema,
} from './patient.validator.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

const router = Router();

// 1. Public route: QR code scan & Health ID verification
router.get('/verify/:healthId', patientController.verifyHealthId);

// 2. Patient-specific routes
router.get('/profile', authenticateToken, authorizeRoles('PATIENT'), patientController.getProfile);
router.put(
  '/profile',
  authenticateToken,
  authorizeRoles('PATIENT'),
  validate(updateProfileSchema),
  patientController.updateProfile
);

// 3. Clinical & Administrative Staff routes
router.get(
  '/search',
  authenticateToken,
  authorizeRoles(
    'DOCTOR',
    'HOSPITAL_ADMIN',
    'SUPER_ADMIN',
    'LAB_PROFESSIONAL',
    'RADIOLOGY_PROFESSIONAL',
    'OTHER_PROFESSIONAL'
  ),
  validate(searchPatientSchema, 'query'),
  patientController.searchPatients
);

router.post(
  '/detect-duplicate',
  authenticateToken,
  authorizeRoles('DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'),
  validate(duplicateCheckSchema),
  patientController.detectDuplicate
);

export default router;
