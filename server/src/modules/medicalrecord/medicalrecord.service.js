/**
 * Medical Record Module - Business Logic Service
 * Provides chronological lifetime medical history, filtering, and lab result comparison
 * with strict organization and consent-based access enforcement.
 */
import prisma from '../../config/database.js';
import { ForbiddenError } from '../../utils/errors.js';
import { resolvePatient, getVerifiedMember } from '../../utils/clinicalHelpers.js';

class MedicalRecordService {
  /**
   * Determine which organization records the requesting user is authorized to view for a patient.
   * Returns { fullAccess: boolean, allowedOrgIds: string[] | null, ownOrgId: string | null, hasCrossHospitalConsent: boolean }
   */
  async getAuthorizationScope(requestingUser, patientId) {
    if (requestingUser.role === 'SUPER_ADMIN') {
      return { fullAccess: true, allowedOrgIds: null, ownOrgId: null, hasCrossHospitalConsent: true };
    }

    if (requestingUser.role === 'PATIENT') {
      if (requestingUser.patient?.id !== patientId) {
        throw new ForbiddenError('Access denied: You can only view your own medical history.');
      }
      return { fullAccess: true, allowedOrgIds: null, ownOrgId: null, hasCrossHospitalConsent: true };
    }

    const member = await getVerifiedMember(requestingUser.id);
    const ownOrgId = member.organizationId;

    // Check if patient has granted active, non-expired consent to this hospital
    const activeConsent = await prisma.consent.findFirst({
      where: {
        patientId,
        grantedTo: ownOrgId,
        status: 'APPROVED',
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
    });

    return {
      fullAccess: Boolean(activeConsent),
      allowedOrgIds: activeConsent ? null : [ownOrgId],
      ownOrgId,
      hasCrossHospitalConsent: Boolean(activeConsent),
      consentCategories: activeConsent?.categories || [],
    };
  }

  /**
   * Build unified, filterable lifetime medical history timeline
   */
  async getPatientTimeline(patientRef, requestingUser, filters = {}) {
    const patient = await resolvePatient(patientRef);
    const scope = await this.getAuthorizationScope(requestingUser, patient.id);

    const { startDate, endDate, hospitalId, category, doctor } = filters;

    // Build shared date filter helper
    const buildDateFilter = () => {
      if (!startDate && !endDate) return undefined;
      const range = {};
      if (startDate) range.gte = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        range.lte = end;
      }
      return range;
    };

    const dateFilter = buildDateFilter();

    // Organization restriction filter
    const orgFilter = {};
    if (hospitalId) {
      if (scope.allowedOrgIds && !scope.allowedOrgIds.includes(hospitalId)) {
        // Requesting hospital does not have consent to view that other hospital
        return this.emptyTimelineResponse(patient, scope);
      }
      orgFilter.organizationId = hospitalId;
    } else if (scope.allowedOrgIds) {
      orgFilter.organizationId = { in: scope.allowedOrgIds };
    }

    // Fetch all clinical entities in parallel
    const [encounters, diagnoses, prescriptions, labReports, imagingReports, standaloneDocs] =
      await Promise.all([
        !category || category === 'ENCOUNTER'
          ? prisma.encounter.findMany({
              where: {
                patientId: patient.id,
                ...orgFilter,
                ...(dateFilter ? { visitDate: dateFilter } : {}),
              },
              include: {
                organization: { select: { id: true, name: true, city: true, type: true } },
                department: { select: { name: true } },
                doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
              },
              orderBy: { visitDate: 'desc' },
            })
          : [],

        !category || category === 'DIAGNOSIS'
          ? prisma.diagnosis.findMany({
              where: {
                patientId: patient.id,
                ...(orgFilter.organizationId
                  ? { encounter: { organizationId: orgFilter.organizationId } }
                  : {}),
                ...(dateFilter ? { diagnosedAt: dateFilter } : {}),
              },
              include: {
                encounter: {
                  select: {
                    id: true,
                    organization: { select: { id: true, name: true, city: true } },
                  },
                },
                doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
              },
              orderBy: { diagnosedAt: 'desc' },
            })
          : [],

        !category || category === 'PRESCRIPTION'
          ? prisma.prescription.findMany({
              where: {
                patientId: patient.id,
                ...(orgFilter.organizationId
                  ? { encounter: { organizationId: orgFilter.organizationId } }
                  : {}),
                ...(dateFilter ? { createdAt: dateFilter } : {}),
              },
              include: {
                items: true,
                encounter: {
                  select: {
                    id: true,
                    organization: { select: { id: true, name: true, city: true } },
                  },
                },
                doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
              },
              orderBy: { createdAt: 'desc' },
            })
          : [],

        !category || category === 'LAB_REPORT'
          ? prisma.labReport.findMany({
              where: {
                patientId: patient.id,
                ...orgFilter,
                ...(dateFilter ? { testDate: dateFilter } : {}),
              },
              include: {
                observations: true,
                documents: {
                  select: { id: true, fileName: true, fileType: true, fileSize: true, isVerified: true },
                },
                organization: { select: { id: true, name: true, city: true } },
              },
              orderBy: { testDate: 'desc' },
            })
          : [],

        !category || category === 'IMAGING_REPORT'
          ? prisma.imagingReport.findMany({
              where: {
                patientId: patient.id,
                ...orgFilter,
                ...(dateFilter ? { studyDate: dateFilter } : {}),
              },
              include: {
                documents: {
                  select: { id: true, fileName: true, fileType: true, fileSize: true, isVerified: true },
                },
                organization: { select: { id: true, name: true, city: true } },
              },
              orderBy: { studyDate: 'desc' },
            })
          : [],

        !category || category === 'DOCUMENT'
          ? prisma.medicalDocument.findMany({
              where: {
                patientId: patient.id,
                labReportId: null,
                imagingReportId: null,
                ...orgFilter,
                ...(dateFilter ? { createdAt: dateFilter } : {}),
              },
              include: {
                organization: { select: { id: true, name: true, city: true } },
              },
              orderBy: { createdAt: 'desc' },
            })
          : [],
      ]);

    // Merge into a unified chronological timeline
    const timeline = [];

    for (const enc of encounters) {
      const doctorName = `${enc.doctor.user.firstName} ${enc.doctor.user.lastName}`;
      timeline.push({
        id: enc.id,
        recordType: 'ENCOUNTER',
        date: enc.visitDate,
        title: `${enc.type} Consultation`,
        subtitle: enc.chiefComplaint,
        hospital: enc.organization,
        department: enc.department?.name || 'General',
        doctorName,
        details: {
          status: enc.status,
          clinicalNotes: enc.clinicalNotes,
          dischargeDate: enc.dischargeDate,
        },
      });
    }

    for (const diag of diagnoses) {
      const doctorName = `${diag.doctor.user.firstName} ${diag.doctor.user.lastName}`;
      timeline.push({
        id: diag.id,
        recordType: 'DIAGNOSIS',
        date: diag.diagnosedAt,
        title: diag.name,
        subtitle: diag.code ? `ICD-10: ${diag.code}` : diag.type,
        hospital: diag.encounter.organization,
        doctorName,
        details: {
          type: diag.type,
          severity: diag.severity,
          notes: diag.notes,
        },
      });
    }

    for (const rx of prescriptions) {
      const doctorName = `${rx.doctor.user.firstName} ${rx.doctor.user.lastName}`;
      timeline.push({
        id: rx.id,
        recordType: 'PRESCRIPTION',
        date: rx.createdAt,
        title: `Digital Prescription (${rx.items.length} Medicine${rx.items.length > 1 ? 's' : ''})`,
        subtitle: rx.notes || 'Medication plan',
        hospital: rx.encounter.organization,
        doctorName,
        details: {
          items: rx.items,
          validUntil: rx.validUntil,
        },
      });
    }

    for (const lab of labReports) {
      timeline.push({
        id: lab.id,
        recordType: 'LAB_REPORT',
        date: lab.testDate,
        title: lab.testName,
        subtitle: `${lab.category} • ${lab.observations.length} Parameter(s)`,
        hospital: lab.organization,
        doctorName: lab.verifiedBy || lab.performedBy || 'Lab Professional',
        details: {
          status: lab.status,
          performedBy: lab.performedBy,
          verifiedBy: lab.verifiedBy,
          observations: lab.observations,
          documents: lab.documents,
        },
      });
    }

    for (const img of imagingReports) {
      timeline.push({
        id: img.id,
        recordType: 'IMAGING_REPORT',
        date: img.studyDate,
        title: `${img.category}: ${img.studyName}`,
        subtitle: img.impression || img.bodyPart || 'Radiology Study',
        hospital: img.organization,
        doctorName: img.reportedBy || img.performedBy || 'Radiologist',
        details: {
          status: img.status,
          bodyPart: img.bodyPart,
          findings: img.findings,
          impression: img.impression,
          performedBy: img.performedBy,
          reportedBy: img.reportedBy,
          documents: img.documents,
        },
      });
    }

    for (const doc of standaloneDocs) {
      timeline.push({
        id: doc.id,
        recordType: 'DOCUMENT',
        date: doc.createdAt,
        title: doc.title,
        subtitle: doc.category,
        hospital: doc.organization,
        doctorName: 'Uploaded Document',
        details: {
          fileName: doc.fileName,
          fileType: doc.fileType,
          isVerified: doc.isVerified,
          documents: [doc],
        },
      });
    }

    // Enforce category-level consent permissions for cross-hospital records
    const consentFiltered = timeline.filter((item) => {
      if (!scope.ownOrgId || item.hospital?.id === scope.ownOrgId) return true;
      if (!scope.consentCategories || scope.consentCategories.includes('ALL')) return true;
      return scope.consentCategories.includes(item.recordType);
    });

    // Filter by doctor name if requested
    const filteredTimeline = doctor
      ? consentFiltered.filter((item) =>
          item.doctorName?.toLowerCase().includes(doctor.trim().toLowerCase())
        )
      : consentFiltered;

    // Sort descending (newest first)
    filteredTimeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Unique hospitals & doctors for filter dropdowns
    const hospitalMap = new Map();
    const doctorSet = new Set();
    for (const item of timeline) {
      if (item.hospital) hospitalMap.set(item.hospital.id, item.hospital);
      if (item.doctorName) doctorSet.add(item.doctorName);
    }

    // Log access audit
    await prisma.auditEvent.create({
      data: {
        userId: requestingUser.id,
        action: 'MEDICAL_HISTORY_VIEWED',
        resource: 'patients',
        resourceId: patient.id,
        details: {
          healthId: patient.healthId,
          recordsReturned: filteredTimeline.length,
          hasCrossHospitalConsent: scope.hasCrossHospitalConsent,
        },
      },
    });

    return {
      patient: {
        id: patient.id,
        healthId: patient.healthId,
        name: `${patient.user.firstName} ${patient.user.lastName}`,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
      },
      accessScope: {
        fullAccess: scope.fullAccess,
        hasCrossHospitalConsent: scope.hasCrossHospitalConsent,
      },
      stats: {
        totalRecords: filteredTimeline.length,
        encounters: encounters.length,
        diagnoses: diagnoses.length,
        prescriptions: prescriptions.length,
        labReports: labReports.length,
        imagingReports: imagingReports.length,
      },
      filtersAvailable: {
        hospitals: Array.from(hospitalMap.values()),
        doctors: Array.from(doctorSet),
      },
      timeline: filteredTimeline,
    };
  }

  emptyTimelineResponse(patient, scope) {
    return {
      patient: {
        id: patient.id,
        healthId: patient.healthId,
        name: `${patient.user.firstName} ${patient.user.lastName}`,
      },
      accessScope: {
        fullAccess: scope.fullAccess,
        hasCrossHospitalConsent: scope.hasCrossHospitalConsent,
      },
      stats: { totalRecords: 0, encounters: 0, diagnoses: 0, prescriptions: 0, labReports: 0, imagingReports: 0 },
      filtersAvailable: { hospitals: [], doctors: [] },
      timeline: [],
    };
  }

  /**
   * Compare lab test values across dates and hospitals
   */
  async compareLabReports(patientRef, requestingUser, testQuery) {
    const patient = await resolvePatient(patientRef);
    const scope = await this.getAuthorizationScope(requestingUser, patient.id);

    const where = {
      patientId: patient.id,
      ...(scope.allowedOrgIds ? { organizationId: { in: scope.allowedOrgIds } } : {}),
      ...(testQuery
        ? {
            OR: [
              { testName: { contains: testQuery.trim(), mode: 'insensitive' } },
              { category: { contains: testQuery.trim(), mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const reports = await prisma.labReport.findMany({
      where,
      orderBy: { testDate: 'asc' },
      include: {
        observations: true,
        organization: { select: { id: true, name: true, city: true } },
      },
    });

    // Build parameter-by-parameter trend comparison
    const parameterMap = new Map();
    for (const report of reports) {
      for (const obs of report.observations) {
        const key = obs.parameter.trim().toLowerCase();
        if (!parameterMap.has(key)) {
          parameterMap.set(key, {
            parameter: obs.parameter,
            unit: obs.unit,
            referenceRange: obs.referenceRange,
            history: [],
          });
        }
        parameterMap.get(key).history.push({
          reportId: report.id,
          testName: report.testName,
          testDate: report.testDate,
          hospital: report.organization.name,
          value: obs.value,
          isAbnormal: obs.isAbnormal,
        });
      }
    }

    const parameterComparisons = Array.from(parameterMap.values()).map((entry) => {
      const len = entry.history.length;
      let trend = 'SINGLE_RECORD';
      if (len >= 2) {
        const prev = parseFloat(entry.history[len - 2].value);
        const curr = parseFloat(entry.history[len - 1].value);
        if (!isNaN(prev) && !isNaN(curr)) {
          if (curr > prev) trend = 'INCREASED';
          else if (curr < prev) trend = 'DECREASED';
          else trend = 'STABLE';
        } else {
          trend = 'CHANGED';
        }
      }
      return { ...entry, trend };
    });

    return {
      patientHealthId: patient.healthId,
      reportsCount: reports.length,
      reports: reports.map((r) => ({
        id: r.id,
        testName: r.testName,
        category: r.category,
        testDate: r.testDate,
        hospital: r.organization.name,
        observationsCount: r.observations.length,
      })),
      parameterComparisons,
    };
  }
}

export default new MedicalRecordService();
