/**
 * Patient Module - HTTP Controller
 */
import patientService from './patient.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export class PatientController {
  /**
   * GET /api/v1/patients/verify/:healthId (Public endpoint for QR code check)
   */
  verifyHealthId = asyncHandler(async (req, res) => {
    const { healthId } = req.params;
    const result = await patientService.verifyHealthId(healthId);
    return ApiResponse.success(res, result, 'Health ID verified successfully');
  });

  /**
   * GET /api/v1/patients/profile (Authenticated patient profile)
   */
  getProfile = asyncHandler(async (req, res) => {
    const profile = await patientService.getPatientProfile(req.user.id);
    return ApiResponse.success(res, profile, 'Patient profile retrieved');
  });

  /**
   * PUT /api/v1/patients/profile (Update patient profile)
   */
  updateProfile = asyncHandler(async (req, res) => {
    const updated = await patientService.updatePatientProfile(req.user.id, req.body);
    return ApiResponse.success(res, updated, 'Patient profile updated successfully');
  });

  /**
   * GET /api/v1/patients/search (Doctor/Hospital/Staff search)
   */
  searchPatients = asyncHandler(async (req, res) => {
    const { q, page = 1, limit = 10 } = req.query;
    const result = await patientService.searchPatients(q, parseInt(page, 10), parseInt(limit, 10));
    return ApiResponse.paginated(
      res,
      result.patients,
      result.pagination,
      'Patients search completed'
    );
  });

  /**
   * POST /api/v1/patients/detect-duplicate
   */
  detectDuplicate = asyncHandler(async (req, res) => {
    const result = await patientService.detectDuplicates(req.body);
    return ApiResponse.success(res, result, 'Duplicate identity analysis completed');
  });
}

export default new PatientController();
