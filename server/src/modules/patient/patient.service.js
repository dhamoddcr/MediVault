/**
 * Patient Module - Business Logic Service
 */
import crypto from 'node:crypto';
import QRCode from 'qrcode';
import prisma from '../../config/database.js';
import { getVerifiedMember } from '../../utils/clinicalHelpers.js';
import { NotFoundError, BadRequestError, UnauthorizedError } from '../../utils/errors.js';

class PatientService {
  /**
   * 1. Public Verification of Health ID (Used by QR code scan or hospital intake)
   * Returns non-sensitive verification data only. NEVER leaks private clinical data.
   */
  async verifyHealthId(healthId) {
    const formattedHealthId = healthId.trim().toUpperCase();

    const patient = await prisma.patient.findUnique({
      where: { healthId: formattedHealthId },
      include: {
        user: {
          select: {
            firstName: true,
            lastName: true,
            isActive: true,
            createdAt: true,
          },
        },
      },
    });

    if (!patient || !patient.user.isActive) {
      throw new NotFoundError(`Health ID '${formattedHealthId}' not found or inactive.`);
    }

    return {
      verified: true,
      healthId: patient.healthId,
      patientName: `${patient.user.firstName} ${patient.user.lastName}`,
      gender: patient.gender,
      bloodGroup: patient.bloodGroup || 'Not Specified',
      city: patient.city || 'Registered',
      state: patient.state || 'India',
      registeredSince: patient.user.createdAt,
      message: 'Valid MediVault Health ID. Hospital can now initiate consent-based access request.',
    };
  }

  /**
   * 2. Get Full Patient Profile (for authenticated patient)
   */
  async getPatientProfile(userId) {
    const patient = await prisma.patient.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            role: true,
            createdAt: true,
          },
        },
        allergies: true,
        immunizations: true,
      },
    });

    if (!patient) {
      throw new NotFoundError('Patient record not found.');
    }

    return patient;
  }

  /**
   * 3. Update Patient Profile
   */
  async updatePatientProfile(userId, updateData) {
    const patient = await prisma.patient.findUnique({
      where: { userId },
    });

    if (!patient) {
      throw new NotFoundError('Patient record not found.');
    }

    // Split user fields vs patient fields
    const { phone, ...patientFields } = updateData;

    return await prisma.$transaction(async (tx) => {
      if (phone !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: { phone },
        });
      }

      if (patientFields.dateOfBirth) {
        patientFields.dateOfBirth = new Date(patientFields.dateOfBirth);
      }

      const updatedPatient = await tx.patient.update({
        where: { id: patient.id },
        data: patientFields,
        include: {
          user: {
            select: {
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
            },
          },
        },
      });

      return updatedPatient;
    });
  }

  /**
   * 4. Search Patients (For authorized Doctors, Hospital Admins, and Testing Professionals)
   * Supports search by:
   * - Exact Health ID (e.g., MV-XXXX-XXXX)
   * - Phone number
   * - Email address
   * - Name (first or last)
   */
  async searchPatients(query, page = 1, limit = 10) {
    const q = query.trim();
    const skip = (page - 1) * limit;

    const whereClause = {
      user: {
        isActive: true,
      },
      OR: [
        { healthId: { equals: q.toUpperCase() } },
        { user: { email: { contains: q, mode: 'insensitive' } } },
        { user: { phone: { contains: q } } },
        { user: { firstName: { contains: q, mode: 'insensitive' } } },
        { user: { lastName: { contains: q, mode: 'insensitive' } } },
      ],
    };

    const [total, patients] = await Promise.all([
      prisma.patient.count({ where: whereClause }),
      prisma.patient.findMany({
        where: whereClause,
        skip,
        take: limit,
        select: {
          id: true,
          healthId: true,
          gender: true,
          dateOfBirth: true,
          bloodGroup: true,
          city: true,
          state: true,
          user: {
            select: {
              firstName: true,
              lastName: true,
              phone: true,
              email: true,
            },
          },
        },
      }),
    ]);

    return {
      patients,
      pagination: {
        page,
        limit,
        total,
      },
    };
  }

  /**
   * 5. Intelligent Duplicate Identity Detection
   * Evaluates registration/intake details against existing database records.
   * Identifies potential duplicate patients before assigning redundant Health IDs.
   */
  async detectDuplicates({ firstName, lastName, dateOfBirth, phone, email }) {
    const dob = new Date(dateOfBirth);
    const matches = [];

    // Rule 1: Exact Phone + Date of Birth Match (HIGH CONFIDENCE)
    if (phone) {
      const phoneDobMatch = await prisma.patient.findMany({
        where: {
          dateOfBirth: dob,
          user: { phone },
        },
        include: {
          user: { select: { firstName: true, lastName: true, email: true, phone: true } },
        },
      });

      for (const p of phoneDobMatch) {
        matches.push({
          matchType: 'PHONE_AND_DOB',
          confidence: 'HIGH',
          reason: 'Identical phone number and date of birth match an existing patient.',
          existingPatient: {
            healthId: p.healthId,
            name: `${p.user.firstName} ${p.user.lastName}`,
            dateOfBirth: p.dateOfBirth,
            phone: p.user.phone,
          },
        });
      }
    }

    // Rule 2: Exact Name + Date of Birth Match (HIGH CONFIDENCE)
    const nameDobMatch = await prisma.patient.findMany({
      where: {
        dateOfBirth: dob,
        user: {
          firstName: { equals: firstName.trim(), mode: 'insensitive' },
          lastName: { equals: lastName.trim(), mode: 'insensitive' },
        },
      },
      include: {
        user: { select: { firstName: true, lastName: true, email: true, phone: true } },
      },
    });

    for (const p of nameDobMatch) {
      if (!matches.some((m) => m.existingPatient.healthId === p.healthId)) {
        matches.push({
          matchType: 'NAME_AND_DOB',
          confidence: 'HIGH',
          reason: 'Identical full name and date of birth match an existing patient.',
          existingPatient: {
            healthId: p.healthId,
            name: `${p.user.firstName} ${p.user.lastName}`,
            dateOfBirth: p.dateOfBirth,
            phone: p.user.phone,
          },
        });
      }
    }

    // Rule 3: Exact Email Match
    if (email) {
      const emailMatch = await prisma.patient.findFirst({
        where: {
          user: { email: email.trim().toLowerCase() },
        },
        include: {
          user: { select: { firstName: true, lastName: true, email: true, phone: true } },
        },
      });

      if (emailMatch && !matches.some((m) => m.existingPatient.healthId === emailMatch.healthId)) {
        matches.push({
          matchType: 'EMAIL_MATCH',
          confidence: 'MEDIUM',
          reason: 'Email address matches an existing account.',
          existingPatient: {
            healthId: emailMatch.healthId,
            name: `${emailMatch.user.firstName} ${emailMatch.user.lastName}`,
            dateOfBirth: emailMatch.dateOfBirth,
            phone: emailMatch.user.phone,
          },
        });
      }
    }

    const hasDuplicate = matches.length > 0;
    const highestConfidence = matches.some((m) => m.confidence === 'HIGH')
      ? 'HIGH'
      : hasDuplicate
      ? 'MEDIUM'
      : 'NONE';

    return {
      duplicateDetected: hasDuplicate,
      riskLevel: highestConfidence,
      matchesFound: matches.length,
      matches,
      recommendation: hasDuplicate
        ? 'A registered Health ID may already exist for this patient. Please verify before creating a new identity.'
        : 'No duplicate patient record detected. Safe to register new Health ID.',
    };
  }

  /**
   * 6. Build QR image containing ONLY an opaque, non-guessable token (ZERO private medical info or PII)
   */
  async buildSecureQrImage(token) {
    const payload = JSON.stringify({
      platform: 'MediVault',
      type: 'MV_IDENTITY_QR',
      qrToken: token,
    });
    const qrCodeData = await QRCode.toDataURL(payload, {
      errorCorrectionLevel: 'H',
      margin: 2,
      width: 300,
    });
    return { payload, qrCodeData };
  }

  /**
   * 7. Get active secure QR identity token for logged-in patient (or create one automatically)
   */
  async getOrCreateQrToken(userId) {
    const patient = await prisma.patient.findUnique({ where: { userId } });
    if (!patient) {
      throw new NotFoundError('Patient record not found.');
    }

    const active = await prisma.qrIdentityToken.findFirst({
      where: {
        patientId: patient.id,
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (active) {
      const { payload, qrCodeData } = await this.buildSecureQrImage(active.token);
      return {
        status: 'ACTIVE',
        tokenId: active.id,
        qrToken: active.token,
        expiresAt: active.expiresAt,
        lastScannedAt: active.lastScannedAt,
        qrPayload: payload,
        qrCodeData,
      };
    }

    return this.rotateQrToken(userId, 1440);
  }

  /**
   * 8. Generate / rotate a fresh non-guessable QR identity token (revoking prior active tokens)
   */
  async rotateQrToken(userId, expiresInMinutes = 1440, ipAddress = null, userAgent = null) {
    const patient = await prisma.patient.findUnique({ where: { userId } });
    if (!patient) {
      throw new NotFoundError('Patient record not found.');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + expiresInMinutes * 60 * 1000);

    const created = await prisma.$transaction(async (tx) => {
      await tx.qrIdentityToken.updateMany({
        where: { patientId: patient.id, isRevoked: false },
        data: { isRevoked: true, revokedAt: new Date() },
      });

      const record = await tx.qrIdentityToken.create({
        data: {
          patientId: patient.id,
          token,
          expiresAt,
        },
      });

      await tx.auditEvent.create({
        data: {
          userId,
          action: 'QR_TOKEN_GENERATED',
          resource: 'qr_identity_tokens',
          resourceId: record.id,
          details: { expiresAt, expiresInMinutes },
          ipAddress,
          userAgent,
        },
      });

      return record;
    });

    const { payload, qrCodeData } = await this.buildSecureQrImage(created.token);
    return {
      status: 'ACTIVE',
      tokenId: created.id,
      qrToken: created.token,
      expiresAt: created.expiresAt,
      lastScannedAt: null,
      qrPayload: payload,
      qrCodeData,
    };
  }

  /**
   * 9. Revoke all active QR identity tokens for the patient
   */
  async revokeQrTokens(userId, ipAddress = null, userAgent = null) {
    const patient = await prisma.patient.findUnique({ where: { userId } });
    if (!patient) {
      throw new NotFoundError('Patient record not found.');
    }

    const result = await prisma.$transaction(async (tx) => {
      const updated = await tx.qrIdentityToken.updateMany({
        where: { patientId: patient.id, isRevoked: false },
        data: { isRevoked: true, revokedAt: new Date() },
      });

      await tx.auditEvent.create({
        data: {
          userId,
          action: 'QR_TOKEN_REVOKED',
          resource: 'patients',
          resourceId: patient.id,
          details: { revokedCount: updated.count },
          ipAddress,
          userAgent,
        },
      });

      return updated;
    });

    return {
      status: 'REVOKED',
      revokedCount: result.count,
      message: 'All active QR tokens have been revoked. Generate a new QR code when needed.',
    };
  }

  /**
   * 10. Doctor / Verified Staff scans patient's secure QR token
   * Strictly identifies the patient ONLY — NEVER grants access to medical records.
   */
  async scanQrIdentity(qrData, requestingUser, ipAddress = null, userAgent = null) {
    const member = await getVerifiedMember(requestingUser.id);

    let extractedToken = qrData.trim();
    let scannedHealthId = null;

    if (extractedToken.startsWith('{')) {
      try {
        const parsed = JSON.parse(extractedToken);
        if (parsed.qrToken) {
          extractedToken = String(parsed.qrToken).trim();
        } else if (parsed.healthId) {
          scannedHealthId = String(parsed.healthId).trim().toUpperCase();
        }
      } catch (err) {
        if (err instanceof BadRequestError) throw err;
        throw new BadRequestError('Invalid MediVault QR code format.');
      }
    } else if (/^MV-[23456789A-HJ-NP-Z]{4}-[23456789A-HJ-NP-Z]{4}$/i.test(extractedToken)) {
      scannedHealthId = extractedToken.toUpperCase();
    }

    // Support scanning the patient's permanent Health ID QR code (zero medical data inside, never grants access by itself)
    if (scannedHealthId) {
      const patient = await prisma.patient.findUnique({
        where: { healthId: scannedHealthId },
        include: {
          user: {
            select: {
              firstName: true,
              lastName: true,
              isActive: true,
            },
          },
        },
      });

      if (!patient || !patient.user.isActive) {
        await prisma.auditEvent.create({
          data: {
            userId: requestingUser.id,
            action: 'QR_SCAN_FAILED',
            resource: 'patients',
            details: { reason: 'HEALTH_ID_NOT_FOUND', healthId: scannedHealthId, organizationId: member.organizationId },
            ipAddress,
            userAgent,
          },
        });
        throw new NotFoundError(`Health ID '${scannedHealthId}' not found or inactive.`);
      }

      const activeConsent = await prisma.consent.findFirst({
        where: {
          patientId: patient.id,
          grantedTo: member.organizationId,
          status: 'APPROVED',
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { id: true, categories: true, expiresAt: true },
      });

      await prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'QR_IDENTITY_SCANNED',
          resource: 'patients',
          resourceId: patient.id,
          details: {
            healthId: patient.healthId,
            scanType: 'PERMANENT_HEALTH_ID_QR',
            organizationId: member.organizationId,
            organizationName: member.organization.name,
            accessGrantedByScan: false,
          },
          ipAddress,
          userAgent,
        },
      });

      return {
        verified: true,
        accessGrantedByScan: false,
        hasCrossHospitalConsent: Boolean(activeConsent),
        activeConsent,
        patient: {
          id: patient.id,
          healthId: patient.healthId,
          gender: patient.gender,
          bloodGroup: patient.bloodGroup,
          city: patient.city,
          state: patient.state,
          user: {
            firstName: patient.user.firstName,
            lastName: patient.user.lastName,
          },
        },
        message: activeConsent
          ? 'Patient verified via permanent Health ID QR. Your hospital already has active patient consent.'
          : 'Patient identified via permanent Health ID QR. Scanning does not grant medical record access — submit a consent request below.',
      };
    }

    const tokenRecord = await prisma.qrIdentityToken.findUnique({
      where: { token: extractedToken },
      include: {
        patient: {
          include: {
            user: {
              select: {
                firstName: true,
                lastName: true,
                isActive: true,
              },
            },
          },
        },
      },
    });

    if (!tokenRecord) {
      await prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'QR_SCAN_FAILED',
          resource: 'qr_identity_tokens',
          details: { reason: 'TOKEN_NOT_FOUND', organizationId: member.organizationId },
          ipAddress,
          userAgent,
        },
      });
      throw new NotFoundError('Unrecognized or invalid MediVault QR token.');
    }

    if (tokenRecord.isRevoked) {
      await prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'QR_SCAN_FAILED',
          resource: 'qr_identity_tokens',
          resourceId: tokenRecord.id,
          details: { reason: 'TOKEN_REVOKED', patientId: tokenRecord.patientId },
          ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedError('This QR code has been revoked by the patient.');
    }

    if (tokenRecord.expiresAt <= new Date()) {
      await prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'QR_SCAN_FAILED',
          resource: 'qr_identity_tokens',
          resourceId: tokenRecord.id,
          details: { reason: 'TOKEN_EXPIRED', patientId: tokenRecord.patientId },
          ipAddress,
          userAgent,
        },
      });
      throw new UnauthorizedError('This QR code has expired. Ask the patient to generate a fresh QR code.');
    }

    const patient = tokenRecord.patient;
    if (!patient || !patient.user.isActive) {
      throw new NotFoundError('Patient account is inactive or unavailable.');
    }

    // Check existing consent status without returning ANY clinical data
    const activeConsent = await prisma.consent.findFirst({
      where: {
        patientId: patient.id,
        grantedTo: member.organizationId,
        status: 'APPROVED',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      select: { id: true, categories: true, expiresAt: true },
    });

    await prisma.$transaction([
      prisma.qrIdentityToken.update({
        where: { id: tokenRecord.id },
        data: { lastScannedAt: new Date() },
      }),
      prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'QR_IDENTITY_SCANNED',
          resource: 'patients',
          resourceId: patient.id,
          details: {
            healthId: patient.healthId,
            tokenId: tokenRecord.id,
            organizationId: member.organizationId,
            organizationName: member.organization.name,
            accessGrantedByScan: false,
          },
          ipAddress,
          userAgent,
        },
      }),
    ]);

    return {
      verified: true,
      accessGrantedByScan: false,
      hasCrossHospitalConsent: Boolean(activeConsent),
      activeConsent,
      tokenExpiresAt: tokenRecord.expiresAt,
      patient: {
        id: patient.id,
        healthId: patient.healthId,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        city: patient.city,
        state: patient.state,
        user: {
          firstName: patient.user.firstName,
          lastName: patient.user.lastName,
        },
      },
      message: activeConsent
        ? 'Patient verified via secure QR. Your hospital already has active patient consent.'
        : 'Patient identified via secure QR. Scanning does not grant medical record access — submit a consent request below.',
    };
  }
}

export default new PatientService();
