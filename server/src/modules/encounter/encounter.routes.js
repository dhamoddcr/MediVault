/**
 * Encounter Module - HTTP Controller & Routes
 */
import { Router } from 'express';
import encounterService from './encounter.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { createEncounterSchema, updateEncounterSchema } from './encounter.validator.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

const create = asyncHandler(async (req, res) => {
  const encounter = await encounterService.createEncounter(req.user, req.body);
  return ApiResponse.created(res, encounter, 'Hospital encounter recorded successfully');
});

const getById = asyncHandler(async (req, res) => {
  const encounter = await encounterService.getEncounterById(req.params.id, req.user);
  return ApiResponse.success(res, encounter, 'Encounter details retrieved');
});

const update = asyncHandler(async (req, res) => {
  const updated = await encounterService.updateEncounter(req.params.id, req.user, req.body);
  return ApiResponse.success(res, updated, 'Encounter updated successfully');
});

const getHospitalEncounters = asyncHandler(async (req, res) => {
  const encounters = await encounterService.getHospitalEncounters(
    req.user,
    req.query.patientHealthId
  );
  return ApiResponse.success(res, encounters, 'Hospital encounters retrieved');
});

const router = Router();

router.post(
  '/',
  authenticateToken,
  authorizeRoles('DOCTOR'),
  validate(createEncounterSchema),
  create
);

router.get(
  '/hospital',
  authenticateToken,
  authorizeRoles(
    'DOCTOR',
    'HOSPITAL_ADMIN',
    'LAB_PROFESSIONAL',
    'RADIOLOGY_PROFESSIONAL',
    'OTHER_PROFESSIONAL'
  ),
  getHospitalEncounters
);

router.get('/:id', authenticateToken, getById);

router.patch(
  '/:id',
  authenticateToken,
  authorizeRoles('DOCTOR'),
  validate(updateEncounterSchema),
  update
);

export default router;
