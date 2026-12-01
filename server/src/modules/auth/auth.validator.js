/**
 * Auth Module - Request Validation Schemas
 */
import Joi from 'joi';

export const registerSchema = Joi.object({
  firstName: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'First name is required',
    'string.min': 'First name must be at least 2 characters',
  }),
  lastName: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Last name is required',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'string.empty': 'Email is required',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Password must be at least 6 characters long',
    'string.empty': 'Password is required',
  }),
  phone: Joi.string().trim().allow(null, '').optional(),
  dateOfBirth: Joi.date().iso().max('now').required().messages({
    'date.base': 'Valid date of birth is required',
    'date.max': 'Date of birth cannot be in the future',
    'any.required': 'Date of birth is required',
  }),
  gender: Joi.string().valid('MALE', 'FEMALE', 'OTHER').required().messages({
    'any.only': 'Gender must be MALE, FEMALE, or OTHER',
    'any.required': 'Gender is required',
  }),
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

export const loginSchema = Joi.object({
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Please provide a valid email address',
    'string.empty': 'Email is required',
  }),
  password: Joi.string().required().messages({
    'string.empty': 'Password is required',
  }),
});
