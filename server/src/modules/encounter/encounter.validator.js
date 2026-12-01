/**
 * Encounter Module - Validation Schemas
 */
import Joi from 'joi';

export const createEncounterSchema = Joi.object({
  patientId: Joi.string().uuid().optional(),
  patientHealthId: Joi.string().trim().optional(),
  type: Joi.string()
    .valid('OUTPATIENT', 'INPATIENT', 'EMERGENCY', 'TELEMEDICINE', 'DAY_CARE')
    .default('OUTPATIENT'),
  chiefComplaint: Joi.string().trim().required().messages({
    'string.empty': 'Chief complaint is required',
  }),
  clinicalNotes: Joi.string().trim().allow(null, '').optional(),
  visitDate: Joi.date().iso().optional(),
}).or('patientId', 'patientHealthId');

export const updateEncounterSchema = Joi.object({
  status: Joi.string().valid('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED').optional(),
  clinicalNotes: Joi.string().trim().allow(null, '').optional(),
  chiefComplaint: Joi.string().trim().optional(),
  dischargeDate: Joi.date().iso().allow(null).optional(),
});
