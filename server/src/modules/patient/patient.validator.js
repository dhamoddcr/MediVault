/**
 * Patient Module - Request Validation Schemas
 */
import Joi from 'joi';

export const updateProfileSchema = Joi.object({
  phone: Joi.string().trim().allow(null, '').optional(),
  dateOfBirth: Joi.date().iso().max('now').optional(),
  gender: Joi.string().valid('MALE', 'FEMALE', 'OTHER').optional(),
  bloodGroup: Joi.string()
    .valid('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-')
    .allow(null, '')
    .optional(),
  address: Joi.string().allow(null, '').optional(),
  city: Joi.string().allow(null, '').optional(),
  state: Joi.string().allow(null, '').optional(),
  pincode: Joi.string().allow(null, '').optional(),
  emergencyName: Joi.string().allow(null, '').optional(),
  emergencyPhone: Joi.string().allow(null, '').optional(),
});

export const searchPatientSchema = Joi.object({
  q: Joi.string().trim().min(2).required().messages({
    'string.empty': 'Search query is required',
    'string.min': 'Search query must be at least 2 characters long',
  }),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(50).default(10),
});

export const duplicateCheckSchema = Joi.object({
  firstName: Joi.string().trim().required(),
  lastName: Joi.string().trim().required(),
  dateOfBirth: Joi.date().iso().required(),
  phone: Joi.string().trim().allow(null, '').optional(),
  email: Joi.string().trim().email().allow(null, '').optional(),
});

export const rotateQrSchema = Joi.object({
  expiresInMinutes: Joi.number().integer().min(5).max(43200).default(1440),
});

export const scanQrSchema = Joi.object({
  qrData: Joi.string().trim().min(10).max(2000).required().messages({
    'string.empty': 'Scanned QR payload or token is required',
  }),
});
