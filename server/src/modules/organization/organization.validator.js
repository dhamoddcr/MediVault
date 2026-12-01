/**
 * Organization Module - Validation Schemas
 */
import Joi from 'joi';

export const registerOrgSchema = Joi.object({
  // Facility details
  name: Joi.string().trim().min(3).max(300).required().messages({
    'string.empty': 'Healthcare facility name is required',
    'string.min': 'Facility name must be at least 3 characters',
  }),
  type: Joi.string()
    .valid(
      'PRIVATE_HOSPITAL',
      'GOVERNMENT_HOSPITAL',
      'CLINIC',
      'MULTISPECIALITY_HOSPITAL',
      'DIAGNOSTIC_LAB',
      'RADIOLOGY_CENTRE',
      'SPECIALIST_CLINIC',
      'OTHER'
    )
    .required()
    .messages({
      'any.only': 'Please select a valid healthcare provider type',
    }),
  registrationNo: Joi.string().trim().min(3).max(100).required().messages({
    'string.empty': 'Clinical establishment / license registration number is required',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Please provide a valid facility email address',
  }),
  phone: Joi.string().trim().required().messages({
    'string.empty': 'Official contact phone number is required',
  }),
  address: Joi.string().trim().required().messages({
    'string.empty': 'Facility address is required',
  }),
  city: Joi.string().trim().required().messages({
    'string.empty': 'City is required',
  }),
  state: Joi.string().trim().required().messages({
    'string.empty': 'State is required',
  }),
  pincode: Joi.string().trim().required().messages({
    'string.empty': 'Postal pincode is required',
  }),
  website: Joi.string().trim().allow(null, '').optional(),

  // Primary Administrator user details
  adminFirstName: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'Administrator first name is required',
  }),
  adminLastName: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Administrator last name is required',
  }),
  adminEmail: Joi.string().trim().email().required().messages({
    'string.email': 'Please provide a valid administrator email address',
  }),
  adminPassword: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Password must be at least 6 characters long',
  }),
  adminPhone: Joi.string().trim().allow(null, '').optional(),
});

export const verifyOrgSchema = Joi.object({
  isVerified: Joi.boolean().required(),
  notes: Joi.string().allow(null, '').optional(),
});

export const departmentSchema = Joi.object({
  name: Joi.string().trim().min(2).max(200).required().messages({
    'string.empty': 'Department name is required',
  }),
  description: Joi.string().allow(null, '').optional(),
});

export const onboardStaffSchema = Joi.object({
  firstName: Joi.string().trim().min(2).max(100).required().messages({
    'string.empty': 'First name is required',
  }),
  lastName: Joi.string().trim().min(1).max(100).required().messages({
    'string.empty': 'Last name is required',
  }),
  email: Joi.string().trim().email().required().messages({
    'string.email': 'Valid email is required',
  }),
  password: Joi.string().min(6).max(100).required().messages({
    'string.min': 'Temporary password must be at least 6 characters long',
  }),
  phone: Joi.string().trim().allow(null, '').optional(),
  role: Joi.string()
    .valid(
      'DOCTOR',
      'LAB_PROFESSIONAL',
      'RADIOLOGY_PROFESSIONAL',
      'OTHER_PROFESSIONAL',
      'HOSPITAL_ADMIN'
    )
    .required()
    .messages({
      'any.only': 'Invalid staff role specified',
    }),
  departmentId: Joi.string().uuid().allow(null, '').optional(),
  designation: Joi.string().trim().required().messages({
    'string.empty': 'Designation / Job Title is required',
  }),
  specialization: Joi.string().trim().allow(null, '').optional(),
  licenseNo: Joi.string().trim().allow(null, '').optional(),
});
