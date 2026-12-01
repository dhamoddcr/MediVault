/**
 * Auth Module - Business Logic Service
 */
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import QRCode from 'qrcode';
import prisma from '../../config/database.js';
import config from '../../config/index.js';
import { ConflictError, UnauthorizedError, NotFoundError } from '../../utils/errors.js';
import { generateHealthId } from '../../utils/healthId.js';

class AuthService {
  /**
   * Helper: Generate JWT Tokens
   */
  generateTokens(user) {
    const payload = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    const token = jwt.sign(payload, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    const refreshToken = jwt.sign(payload, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshExpiresIn,
    });

    return { token, refreshToken };
  }

  /**
   * Register a new Patient
   */
  async registerPatient(userData, ipAddress = null, userAgent = null) {
    const existing = await prisma.user.findUnique({
      where: { email: userData.email.toLowerCase() },
    });

    if (existing) {
      throw new ConflictError('An account with this email address already exists.');
    }

    // Hash password with salt 12
    const passwordHash = await bcrypt.hash(userData.password, 12);

    // Generate unique permanent Health ID
    let healthId;
    let isUnique = false;
    let attempts = 0;

    while (!isUnique && attempts < 10) {
      healthId = generateHealthId();
      const existingId = await prisma.patient.findUnique({ where: { healthId } });
      if (!existingId) {
        isUnique = true;
      }
      attempts++;
    }

    if (!isUnique) {
      throw new Error('Unable to generate unique Health ID. Please try again.');
    }

    // Generate QR Code containing public verification identifier (NO private clinical data)
    const qrPayload = JSON.stringify({
      platform: 'MediVault',
      healthId,
      name: `${userData.firstName} ${userData.lastName}`,
      verifyUrl: `${config.qrBaseUrl}/${healthId}`,
    });

    const qrCodeData = await QRCode.toDataURL(qrPayload, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 300,
    });

    // Execute atomic transaction: User + Patient Profile + Audit Event
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: userData.email.toLowerCase(),
          passwordHash,
          firstName: userData.firstName,
          lastName: userData.lastName,
          phone: userData.phone || null,
          role: 'PATIENT',
          isActive: true,
          isVerified: true,
          patient: {
            create: {
              healthId,
              dateOfBirth: new Date(userData.dateOfBirth),
              gender: userData.gender,
              bloodGroup: userData.bloodGroup || null,
              address: userData.address || null,
              city: userData.city || null,
              state: userData.state || null,
              pincode: userData.pincode || null,
              emergencyName: userData.emergencyName || null,
              emergencyPhone: userData.emergencyPhone || null,
              qrCodeData,
            },
          },
        },
        include: {
          patient: true,
        },
      });

      // Audit Log
      await tx.auditEvent.create({
        data: {
          userId: user.id,
          action: 'USER_REGISTERED',
          resource: 'patients',
          resourceId: user.patient?.id,
          details: {
            email: user.email,
            role: user.role,
            healthId,
          },
          ipAddress,
          userAgent,
        },
      });

      return user;
    });

    const tokens = this.generateTokens(result);

    return {
      user: {
        id: result.id,
        email: result.email,
        firstName: result.firstName,
        lastName: result.lastName,
        phone: result.phone,
        role: result.role,
        patient: {
          id: result.patient.id,
          healthId: result.patient.healthId,
          dateOfBirth: result.patient.dateOfBirth,
          gender: result.patient.gender,
          bloodGroup: result.patient.bloodGroup,
          city: result.patient.city,
          state: result.patient.state,
          qrCodeData: result.patient.qrCodeData,
        },
      },
      ...tokens,
    };
  }

  /**
   * User Login (Any role)
   */
  async login(email, password, ipAddress = null, userAgent = null) {
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: {
        patient: true,
        organizationMembers: {
          where: { isActive: true },
          include: {
            organization: true,
            department: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedError('Invalid email or password.');
    }

    if (!user.isActive) {
      throw new UnauthorizedError('Your account has been deactivated. Please contact support.');
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      // Record failed attempt in audit
      await prisma.auditEvent.create({
        data: {
          userId: user.id,
          action: 'LOGIN_FAILED',
          resource: 'users',
          resourceId: user.id,
          details: { email },
          ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedError('Invalid email or password.');
    }

    // Update last login timestamp
    await prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });

    // Record successful login audit
    await prisma.auditEvent.create({
      data: {
        userId: user.id,
        action: 'LOGIN_SUCCESSFUL',
        resource: 'users',
        resourceId: user.id,
        details: { role: user.role },
        ipAddress,
        userAgent,
      },
    });

    const tokens = this.generateTokens(user);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        phone: user.phone,
        role: user.role,
        patient: user.patient
          ? {
              id: user.patient.id,
              healthId: user.patient.healthId,
              dateOfBirth: user.patient.dateOfBirth,
              gender: user.patient.gender,
              bloodGroup: user.patient.bloodGroup,
              city: user.patient.city,
              state: user.patient.state,
              qrCodeData: user.patient.qrCodeData,
            }
          : null,
        organizationMember: user.organizationMembers[0] || null,
      },
      ...tokens,
    };
  }

  /**
   * Get Current Authenticated User Profile
   */
  async getCurrentUser(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        patient: true,
        organizationMembers: {
          where: { isActive: true },
          include: {
            organization: true,
            department: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundError('User profile not found.');
    }

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      isActive: user.isActive,
      patient: user.patient
        ? {
            id: user.patient.id,
            healthId: user.patient.healthId,
            dateOfBirth: user.patient.dateOfBirth,
            gender: user.patient.gender,
            bloodGroup: user.patient.bloodGroup,
            city: user.patient.city,
            state: user.patient.state,
            qrCodeData: user.patient.qrCodeData,
          }
        : null,
      organizationMember: user.organizationMembers[0] || null,
    };
  }
}

export default new AuthService();
