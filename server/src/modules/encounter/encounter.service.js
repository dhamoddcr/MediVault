/**
 * Encounter Module - Business Logic Service
 */
import prisma from '../../config/database.js';
import { NotFoundError, ForbiddenError } from '../../utils/errors.js';
import { resolvePatient, getVerifiedMember, verifyRecordAccess } from '../../utils/clinicalHelpers.js';

class EncounterService {
  /**
   * Create a new hospital encounter / consultation (Doctor only)
   */
  async createEncounter(doctorUser, data) {
    const patient = await resolvePatient(data);
    const doctorMember = await getVerifiedMember(doctorUser.id);

    const encounter = await prisma.$transaction(async (tx) => {
      const created = await tx.encounter.create({
        data: {
          patientId: patient.id,
          organizationId: doctorMember.organizationId,
          doctorId: doctorMember.id,
          departmentId: doctorMember.departmentId || null,
          type: data.type || 'OUTPATIENT',
          status: 'IN_PROGRESS',
          chiefComplaint: data.chiefComplaint,
          clinicalNotes: data.clinicalNotes || null,
          visitDate: data.visitDate ? new Date(data.visitDate) : new Date(),
        },
        include: {
          patient: {
            select: {
              healthId: true,
              user: { select: { firstName: true, lastName: true } },
            },
          },
          organization: { select: { name: true, city: true } },
          department: { select: { name: true } },
          doctor: {
            include: {
              user: { select: { firstName: true, lastName: true } },
            },
          },
        },
      });

      await tx.notification.create({
        data: {
          patientId: patient.id,
          title: 'New Hospital Consultation Recorded',
          message: `Dr. ${doctorUser.firstName} ${doctorUser.lastName} at ${doctorMember.organization.name} recorded a new ${created.type} consultation.`,
          type: 'ENCOUNTER_CREATED',
          metadata: { encounterId: created.id, organizationId: doctorMember.organizationId },
        },
      });

      await tx.auditEvent.create({
        data: {
          userId: doctorUser.id,
          action: 'ENCOUNTER_CREATED',
          resource: 'encounters',
          resourceId: created.id,
          details: { patientHealthId: patient.healthId, type: created.type },
        },
      });

      return created;
    });

    return encounter;
  }

  /**
   * Get single encounter with diagnoses, prescriptions, and reports
   */
  async getEncounterById(encounterId, requestingUser) {
    const encounter = await prisma.encounter.findUnique({
      where: { id: encounterId },
      include: {
        patient: {
          select: {
            id: true,
            healthId: true,
            gender: true,
            bloodGroup: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        organization: { select: { id: true, name: true, city: true, type: true } },
        department: { select: { name: true } },
        doctor: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        diagnoses: true,
        prescriptions: { include: { items: true } },
        labReports: { include: { observations: true, documents: true } },
        imagingReports: { include: { documents: true } },
        medicalDocuments: true,
      },
    });

    if (!encounter) {
      throw new NotFoundError('Encounter not found.');
    }

    await verifyRecordAccess(requestingUser, encounter.patientId, encounter.organizationId);
    return encounter;
  }

  /**
   * Update consultation notes / status
   */
  async updateEncounter(encounterId, doctorUser, data) {
    const doctorMember = await getVerifiedMember(doctorUser.id);
    const encounter = await prisma.encounter.findUnique({ where: { id: encounterId } });

    if (!encounter) {
      throw new NotFoundError('Encounter not found.');
    }

    if (encounter.organizationId !== doctorMember.organizationId) {
      throw new ForbiddenError('You can only update encounters created at your hospital.');
    }

    return await prisma.encounter.update({
      where: { id: encounterId },
      data: {
        ...data,
        dischargeDate: data.dischargeDate ? new Date(data.dischargeDate) : encounter.dischargeDate,
      },
    });
  }

  /**
   * List encounters for the logged-in hospital staff's organization
   */
  async getHospitalEncounters(staffUser, patientHealthId = null) {
    const member = await getVerifiedMember(staffUser.id);

    const where = {
      organizationId: member.organizationId,
    };

    if (patientHealthId) {
      where.patient = { healthId: patientHealthId.trim().toUpperCase() };
    }

    return await prisma.encounter.findMany({
      where,
      orderBy: { visitDate: 'desc' },
      take: 50,
      include: {
        patient: {
          select: {
            healthId: true,
            user: { select: { firstName: true, lastName: true } },
          },
        },
        doctor: {
          include: { user: { select: { firstName: true, lastName: true } } },
        },
        department: { select: { name: true } },
        _count: {
          select: { diagnoses: true, prescriptions: true, labReports: true, imagingReports: true },
        },
      },
    });
  }
}

export default new EncounterService();
