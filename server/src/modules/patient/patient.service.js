/**
 * Patient Module - Business Logic Service
 */
import prisma from '../../config/database.js';
import { NotFoundError, BadRequestError } from '../../utils/errors.js';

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
}

export default new PatientService();
