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

  /**
   * GET /api/v1/patients/qr-token (Patient gets active secure QR identity token)
   */
  getQrToken = asyncHandler(async (req, res) => {
    const result = await patientService.getOrCreateQrToken(req.user.id);
    return ApiResponse.success(res, result, 'Secure QR identity token retrieved');
  });

  /**
   * POST /api/v1/patients/qr-token/rotate (Patient rotates QR identity token)
   */
  rotateQrToken = asyncHandler(async (req, res) => {
    const result = await patientService.rotateQrToken(
      req.user.id,
      req.body.expiresInMinutes,
      req.ip,
      req.headers['user-agent']
    );
    return ApiResponse.created(res, result, 'New secure QR identity token generated');
  });

  /**
   * PATCH /api/v1/patients/qr-token/revoke (Patient revokes active QR tokens)
   */
  revokeQrToken = asyncHandler(async (req, res) => {
    const result = await patientService.revokeQrTokens(
      req.user.id,
      req.ip,
      req.headers['user-agent']
    );
    return ApiResponse.success(res, result, 'QR identity token revoked');
  });

  /**
   * POST /api/v1/patients/qr-scan (Doctor scans patient's secure QR token)
   */
  scanQrIdentity = asyncHandler(async (req, res) => {
    const result = await patientService.scanQrIdentity(
      req.body.qrData,
      req.user,
      req.ip,
      req.headers['user-agent']
    );
    return ApiResponse.success(res, result, result.message);
  });
}

export default new PatientController();
