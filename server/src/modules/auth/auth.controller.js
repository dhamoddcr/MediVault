/**
 * Auth Module - HTTP Controller
 */
import authService from './auth.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export class AuthController {
  /**
   * POST /api/v1/auth/register
   */
  register = asyncHandler(async (req, res) => {
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const result = await authService.registerPatient(req.body, ipAddress, userAgent);

    return ApiResponse.created(
      res,
      result,
      'Registration successful. Permanent MediVault Health ID generated.'
    );
  });

  /**
   * POST /api/v1/auth/login
   */
  login = asyncHandler(async (req, res) => {
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const { email, password } = req.body;
    const result = await authService.login(email, password, ipAddress, userAgent);

    return ApiResponse.success(res, result, 'Login successful');
  });

  /**
   * GET /api/v1/auth/me
   */
  getMe = asyncHandler(async (req, res) => {
    const user = await authService.getCurrentUser(req.user.id);
    return ApiResponse.success(res, { user }, 'User profile retrieved successfully');
  });

  /**
   * POST /api/v1/auth/logout
   */
  logout = asyncHandler(async (req, res) => {
    return ApiResponse.success(res, null, 'Logged out successfully');
  });
}

export default new AuthController();
