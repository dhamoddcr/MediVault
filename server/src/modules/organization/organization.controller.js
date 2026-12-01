/**
 * Organization Module - HTTP Controller
 */
import organizationService from './organization.service.js';
import { ApiResponse } from '../../utils/apiResponse.js';
import { asyncHandler } from '../../utils/asyncHandler.js';

export class OrganizationController {
  /**
   * POST /api/v1/organizations/register (Public - any facility across India)
   */
  register = asyncHandler(async (req, res) => {
    const ipAddress = req.ip || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'];

    const result = await organizationService.registerOrganization(
      req.body,
      ipAddress,
      userAgent
    );

    return ApiResponse.created(
      res,
      result,
      'Healthcare organization registered successfully. Pending Super Admin verification.'
    );
  });

  /**
   * GET /api/v1/organizations (List all / filter by state, type, verification)
   */
  getAll = asyncHandler(async (req, res) => {
    const orgs = await organizationService.getAllOrganizations(req.query);
    return ApiResponse.success(res, orgs, 'Healthcare organizations retrieved successfully');
  });

  /**
   * GET /api/v1/organizations/:id
   */
  getById = asyncHandler(async (req, res) => {
    const org = await organizationService.getOrganizationById(req.params.id);
    return ApiResponse.success(res, org, 'Organization details retrieved');
  });

  /**
   * PATCH /api/v1/organizations/:id/verify (Super Admin only)
   */
  verify = asyncHandler(async (req, res) => {
    const { isVerified } = req.body;
    const updated = await organizationService.verifyOrganization(
      req.params.id,
      req.user.id,
      isVerified
    );
    return ApiResponse.success(
      res,
      updated,
      isVerified
        ? 'Healthcare organization verified and granted trusted platform access.'
        : 'Healthcare organization verification revoked.'
    );
  });

  /**
   * GET /api/v1/organizations/:id/departments
   */
  getDepartments = asyncHandler(async (req, res) => {
    const departments = await organizationService.getDepartments(req.params.id);
    return ApiResponse.success(res, departments, 'Departments retrieved');
  });

  /**
   * POST /api/v1/organizations/:id/departments
   */
  createDepartment = asyncHandler(async (req, res) => {
    const department = await organizationService.createDepartment(req.params.id, req.body);
    return ApiResponse.created(res, department, 'Department created successfully');
  });

  /**
   * GET /api/v1/organizations/:id/staff
   */
  getStaff = asyncHandler(async (req, res) => {
    const staff = await organizationService.getStaffMembers(req.params.id, req.query.role);
    return ApiResponse.success(res, staff, 'Staff members retrieved');
  });

  /**
   * POST /api/v1/organizations/:id/staff
   */
  onboardStaff = asyncHandler(async (req, res) => {
    const staff = await organizationService.onboardStaff(req.params.id, req.body, req.user.id);
    return ApiResponse.created(res, staff, 'Healthcare professional onboarded successfully');
  });
}

export default new OrganizationController();
