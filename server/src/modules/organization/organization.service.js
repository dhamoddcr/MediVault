/**
 * Organization Module - Business Logic Service
 */
import bcrypt from 'bcryptjs';
import prisma from '../../config/database.js';
import { ConflictError, NotFoundError, ForbiddenError, BadRequestError } from '../../utils/errors.js';

class OrganizationService {
  /**
   * 1. Register a New Healthcare Organization (Public Intake for any Hospital/Lab/Clinic across India)
   */
  async registerOrganization(data, ipAddress = null, userAgent = null) {
    // Check registration number uniqueness
    const existingReg = await prisma.organization.findUnique({
      where: { registrationNo: data.registrationNo.trim().toUpperCase() },
    });
    if (existingReg) {
      throw new ConflictError(
        `A healthcare facility with registration number '${data.registrationNo}' is already registered.`
      );
    }

    // Check facility email
    const existingOrgEmail = await prisma.organization.findUnique({
      where: { email: data.email.trim().toLowerCase() },
    });
    if (existingOrgEmail) {
      throw new ConflictError('A facility with this contact email already exists.');
    }

    // Check admin email
    const existingAdminUser = await prisma.user.findUnique({
      where: { email: data.adminEmail.trim().toLowerCase() },
    });
    if (existingAdminUser) {
      throw new ConflictError('An account with the administrator email already exists.');
    }

    const adminPasswordHash = await bcrypt.hash(data.adminPassword, 12);

    // Atomic transaction: Facility + Administrator User + Member record + Default Departments + Audit Log
    return await prisma.$transaction(async (tx) => {
      // 1. Create Organization (Starts as unverified: isVerified = false)
      const organization = await tx.organization.create({
        data: {
          name: data.name.trim(),
          type: data.type,
          registrationNo: data.registrationNo.trim().toUpperCase(),
          email: data.email.trim().toLowerCase(),
          phone: data.phone.trim(),
          address: data.address.trim(),
          city: data.city.trim(),
          state: data.state.trim(),
          pincode: data.pincode.trim(),
          website: data.website ? data.website.trim() : null,
          isVerified: false, // Must be verified by Super Admin
          isActive: true,
        },
      });

      // 2. Create Administrator User
      const adminUser = await tx.user.create({
        data: {
          email: data.adminEmail.trim().toLowerCase(),
          passwordHash: adminPasswordHash,
          firstName: data.adminFirstName.trim(),
          lastName: data.adminLastName.trim(),
          phone: data.adminPhone ? data.adminPhone.trim() : null,
          role: 'HOSPITAL_ADMIN',
          isActive: true,
          isVerified: true,
        },
      });

      // 3. Link Admin as Organization Member
      await tx.organizationMember.create({
        data: {
          userId: adminUser.id,
          organizationId: organization.id,
          designation: 'Primary Organization Administrator',
          isActive: true,
        },
      });

      // 4. Create standard initial departments
      const defaultDepartments = [
        { name: 'General Medicine', description: 'Outpatient primary care and general consultations' },
        { name: 'Diagnostic Laboratory', description: 'Clinical biochemistry, hematology, and pathology' },
        { name: 'Emergency & Triage', description: '24/7 urgent care and casualty intake' },
      ];

      for (const dept of defaultDepartments) {
        await tx.department.create({
          data: {
            organizationId: organization.id,
            name: dept.name,
            description: dept.description,
            isActive: true,
          },
        });
      }

      // 5. Audit Log
      await tx.auditEvent.create({
        data: {
          userId: adminUser.id,
          action: 'ORGANIZATION_REGISTERED',
          resource: 'organizations',
          resourceId: organization.id,
          details: {
            organizationName: organization.name,
            type: organization.type,
            registrationNo: organization.registrationNo,
            city: organization.city,
            state: organization.state,
          },
          ipAddress,
          userAgent,
        },
      });

      return {
        organization,
        adminUser: {
          id: adminUser.id,
          email: adminUser.email,
          firstName: adminUser.firstName,
          lastName: adminUser.lastName,
          role: adminUser.role,
        },
      };
    });
  }

  /**
   * 2. List All Organizations (Filterable by type, state, verification status)
   */
  async getAllOrganizations(filters = {}) {
    const { type, state, city, isVerified, q } = filters;

    const where = {};

    if (type) where.type = type;
    if (state) where.state = { contains: state, mode: 'insensitive' };
    if (city) where.city = { contains: city, mode: 'insensitive' };
    if (isVerified !== undefined) {
      where.isVerified = isVerified === 'true' || isVerified === true;
    }
    if (q) {
      where.OR = [
        { name: { contains: q, mode: 'insensitive' } },
        { city: { contains: q, mode: 'insensitive' } },
        { registrationNo: { contains: q, mode: 'insensitive' } },
      ];
    }

    const organizations = await prisma.organization.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            members: true,
            departments: true,
          },
        },
      },
    });

    return organizations;
  }

  /**
   * 3. Get Organization Details by ID
   */
  async getOrganizationById(id) {
    const org = await prisma.organization.findUnique({
      where: { id },
      include: {
        departments: {
          where: { isActive: true },
        },
        members: {
          where: { isActive: true },
          include: {
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
                role: true,
              },
            },
            department: {
              select: { id: true, name: true },
            },
          },
        },
      },
    });

    if (!org) {
      throw new NotFoundError('Healthcare organization not found.');
    }

    return org;
  }

  /**
   * 4. Super Admin: Verify / Approve a Healthcare Organization
   */
  async verifyOrganization(orgId, superAdminId, isVerified) {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundError('Healthcare organization not found.');
    }

    const updated = await prisma.organization.update({
      where: { id: orgId },
      data: {
        isVerified,
        verifiedAt: isVerified ? new Date() : null,
        verifiedBy: isVerified ? superAdminId : null,
      },
    });

    // Record audit event
    await prisma.auditEvent.create({
      data: {
        userId: superAdminId,
        action: isVerified ? 'ORGANIZATION_VERIFIED' : 'ORGANIZATION_UNVERIFIED',
        resource: 'organizations',
        resourceId: orgId,
        details: {
          organizationName: org.name,
          registrationNo: org.registrationNo,
          verified: isVerified,
        },
      },
    });

    return updated;
  }

  /**
   * 5. Add Department
   */
  async createDepartment(orgId, { name, description }) {
    const existing = await prisma.department.findUnique({
      where: {
        organizationId_name: {
          organizationId: orgId,
          name: name.trim(),
        },
      },
    });

    if (existing) {
      throw new ConflictError(`Department '${name}' already exists in this hospital.`);
    }

    return await prisma.department.create({
      data: {
        organizationId: orgId,
        name: name.trim(),
        description: description ? description.trim() : null,
        isActive: true,
      },
    });
  }

  /**
   * 6. List Departments
   */
  async getDepartments(orgId) {
    return await prisma.department.findMany({
      where: { organizationId: orgId, isActive: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * 7. Onboard Staff Member (Doctors, Lab Technicians, Radiologists)
   */
  async onboardStaff(orgId, staffData, creatorUserId) {
    const org = await prisma.organization.findUnique({ where: { id: orgId } });
    if (!org) {
      throw new NotFoundError('Healthcare organization not found.');
    }

    if (!org.isVerified) {
      throw new ForbiddenError(
        'This organization is pending Super Admin verification. Staff onboarding is locked until verified.'
      );
    }

    // Check email uniqueness
    const existingUser = await prisma.user.findUnique({
      where: { email: staffData.email.trim().toLowerCase() },
    });
    if (existingUser) {
      throw new ConflictError('A user with this email address already exists.');
    }

    const passwordHash = await bcrypt.hash(staffData.password, 12);

    return await prisma.$transaction(async (tx) => {
      // 1. Create User
      const user = await tx.user.create({
        data: {
          email: staffData.email.trim().toLowerCase(),
          passwordHash,
          firstName: staffData.firstName.trim(),
          lastName: staffData.lastName.trim(),
          phone: staffData.phone ? staffData.phone.trim() : null,
          role: staffData.role,
          isActive: true,
          isVerified: true,
        },
      });

      // 2. Create OrganizationMember
      const member = await tx.organizationMember.create({
        data: {
          userId: user.id,
          organizationId: orgId,
          departmentId: staffData.departmentId || null,
          designation: staffData.designation.trim(),
          specialization: staffData.specialization ? staffData.specialization.trim() : null,
          licenseNo: staffData.licenseNo ? staffData.licenseNo.trim() : null,
          isActive: true,
        },
        include: {
          department: true,
        },
      });

      // 3. Audit Log
      await tx.auditEvent.create({
        data: {
          userId: creatorUserId,
          action: 'STAFF_ONBOARDED',
          resource: 'organization_members',
          resourceId: member.id,
          details: {
            staffEmail: user.email,
            role: user.role,
            designation: member.designation,
            organizationId: orgId,
          },
        },
      });

      return {
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          email: user.email,
          role: user.role,
        },
        member,
      };
    });
  }

  /**
   * 8. Get Staff Members of an Organization
   */
  async getStaffMembers(orgId, roleFilter = null) {
    const where = {
      organizationId: orgId,
      isActive: true,
    };

    if (roleFilter) {
      where.user = { role: roleFilter };
    }

    return await prisma.organizationMember.findMany({
      where,
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            role: true,
          },
        },
        department: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

export default new OrganizationService();
