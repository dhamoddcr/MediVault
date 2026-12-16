/**
 * AI Health Guidance Assistant Routes
 * Endpoints for symptom guidance, medical report explanations, medicine/allergy checks, and allergies.
 */
import Joi from 'joi';
import { Router } from 'express';
import assistantService from './assistant.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { validate } from '../../middleware/validate.js';
import { authenticateToken, authorizeRoles } from '../../middleware/auth.js';

const guidanceSchema = Joi.object({
  mode: Joi.string()
    .valid(
      'GENERAL',
      'SYMPTOM_GUIDANCE',
      'REPORT_EXPLANATION',
      'MEDICINE_INFO',
      'DIET_LIFESTYLE',
      'HISTORY_SUMMARY'
    )
    .default('GENERAL'),
  message: Joi.string().trim().max(2000).allow(null, '').optional(),
  symptoms: Joi.string().trim().max(1000).allow(null, '').optional(),
  medicineName: Joi.string().trim().max(300).allow(null, '').optional(),
  reportId: Joi.string().uuid().allow(null, '').optional(),
  patientHealthId: Joi.string().trim().allow(null, '').optional(),
});

const allergySchema = Joi.object({
  allergen: Joi.string().trim().min(2).max(300).required(),
  reaction: Joi.string().trim().max(300).allow(null, '').optional(),
  severity: Joi.string().valid('MILD', 'MODERATE', 'SEVERE', 'CRITICAL').allow(null, '').optional(),
  notes: Joi.string().trim().max(1000).allow(null, '').optional(),
  patientHealthId: Joi.string().trim().allow(null, '').optional(),
});

const askGuidance = asyncHandler(async (req, res) => {
  const result = await assistantService.getHealthGuidance(req.body, req.user);
  return ApiResponse.success(res, result, 'AI health guidance generated');
});

const listAllergies = asyncHandler(async (req, res) => {
  const allergies = await assistantService.getAllergies(req.user, req.query.patientHealthId);
  return ApiResponse.success(res, allergies, 'Allergies retrieved successfully');
});

const createAllergy = asyncHandler(async (req, res) => {
  const allergy = await assistantService.addAllergy(req.body, req.user);
  return ApiResponse.created(res, allergy, 'Allergy recorded successfully');
});

const removeAllergy = asyncHandler(async (req, res) => {
  const deleted = await assistantService.deleteAllergy(req.params.id, req.user);
  return ApiResponse.success(res, deleted, 'Allergy removed successfully');
});

const router = Router();

router.post(
  '/guidance',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR'),
  validate(guidanceSchema),
  askGuidance
);

router.get(
  '/allergies',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR', 'HOSPITAL_ADMIN'),
  listAllergies
);

router.post(
  '/allergies',
  authenticateToken,
  authorizeRoles('PATIENT', 'DOCTOR'),
  validate(allergySchema),
  createAllergy
);

router.delete(
  '/allergies/:id',
  authenticateToken,
  authorizeRoles('PATIENT'),
  removeAllergy
);

export default router;
