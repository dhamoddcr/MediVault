/**
 * Clinical Intelligence Service
 * Feature 2: Rule-Based Intelligent Duplicate Test Detection
 * Prevents redundant medical tests across hospitals without blocking medically necessary orders.
 */
import prisma from '../../config/database.js';
import { resolvePatient } from '../../utils/clinicalHelpers.js';
import medicalRecordService from './medicalrecord.service.js';

// Standardized clinical test aliases to avoid false negatives/positives
const TEST_ALIAS_GROUPS = [
  ['cbc', 'complete blood count', 'hemogram', 'cbp', 'full blood count'],
  ['blood sugar', 'fbs', 'ppbs', 'rbs', 'fasting glucose', 'blood glucose'],
  ['hba1c', 'glycated hemoglobin', 'a1c'],
  ['lft', 'liver function test', 'hepatic panel'],
  ['kft', 'rft', 'kidney function test', 'renal function test'],
  ['lipid profile', 'cholesterol', 'lipid panel'],
  ['thyroid profile', 'tft', 'tsh', 'thyroid function'],
  ['ecg', 'ekg', 'electrocardiogram'],
  ['eeg', 'electroencephalogram'],
  ['chest x-ray', 'chest pa', 'cxr', 'x-ray chest'],
  ['mri brain', 'brain mri'],
  ['ct brain', 'ct head', 'brain ct'],
  ['urine routine', 'urine analysis', 'urinalysis', 'urine test'],
];

function normalizeTestTokens(name) {
  const lower = name.toLowerCase().trim();
  for (const group of TEST_ALIAS_GROUPS) {
    if (group.some((alias) => lower.includes(alias))) {
      return { groupKey: group[0], raw: lower };
    }
  }
  // Fallback: meaningful words (>= 3 chars)
  const words = lower
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !['test', 'scan', 'view', 'report', 'profile'].includes(w));
  return { groupKey: null, words, raw: lower };
}

function isTestMatch(orderedName, existingName) {
  const a = normalizeTestTokens(orderedName);
  const b = normalizeTestTokens(existingName);

  if (a.groupKey && b.groupKey) {
    return a.groupKey === b.groupKey;
  }

  if (a.raw === b.raw || a.raw.includes(b.raw) || b.raw.includes(a.raw)) {
    return true;
  }

  if (a.words?.length && b.words?.length) {
    const overlap = a.words.filter((w) => b.words.includes(w));
    return overlap.length > 0 && overlap.length >= Math.min(a.words.length, b.words.length);
  }

  return false;
}

class IntelligenceService {
  /**
   * Check for potentially duplicated lab or imaging tests in authorized patient records
   */
  async checkDuplicateTest({ patientHealthId, testName, category = null, lookbackDays = 30 }, requestingUser) {
    const patient = await resolvePatient({ patientHealthId });
    const scope = await medicalRecordService.getAuthorizationScope(requestingUser, patient.id);

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - lookbackDays);

    const orgWhere = scope.allowedOrgIds ? { organizationId: { in: scope.allowedOrgIds } } : {};

    const [labReports, imagingReports] = await Promise.all([
      prisma.labReport.findMany({
        where: {
          patientId: patient.id,
          testDate: { gte: cutoffDate },
          ...orgWhere,
        },
        include: {
          observations: true,
          organization: { select: { id: true, name: true, city: true } },
        },
        orderBy: { testDate: 'desc' },
      }),
      prisma.imagingReport.findMany({
        where: {
          patientId: patient.id,
          studyDate: { gte: cutoffDate },
          ...orgWhere,
        },
        include: {
          organization: { select: { id: true, name: true, city: true } },
        },
        orderBy: { studyDate: 'desc' },
      }),
    ]);

    const matches = [];

    for (const lab of labReports) {
      // Respect category-level consent for cross-hospital records
      if (
        scope.ownOrgId &&
        lab.organizationId !== scope.ownOrgId &&
        scope.consentCategories?.length &&
        !scope.consentCategories.includes('ALL') &&
        !scope.consentCategories.includes('LAB_REPORT')
      ) {
        continue;
      }

      if (isTestMatch(testName, lab.testName)) {
        const daysAgo = Math.floor((Date.now() - new Date(lab.testDate).getTime()) / (1000 * 60 * 60 * 24));
        matches.push({
          reportId: lab.id,
          recordType: 'LAB_REPORT',
          testName: lab.testName,
          category: lab.category,
          testDate: lab.testDate,
          daysAgo,
          hospital: lab.organization,
          status: lab.status,
          observations: lab.observations,
        });
      }
    }

    for (const img of imagingReports) {
      if (
        scope.ownOrgId &&
        img.organizationId !== scope.ownOrgId &&
        scope.consentCategories?.length &&
        !scope.consentCategories.includes('ALL') &&
        !scope.consentCategories.includes('IMAGING_REPORT')
      ) {
        continue;
      }

      if (isTestMatch(testName, `${img.category} ${img.studyName}`)) {
        const daysAgo = Math.floor((Date.now() - new Date(img.studyDate).getTime()) / (1000 * 60 * 60 * 24));
        matches.push({
          reportId: img.id,
          recordType: 'IMAGING_REPORT',
          testName: `${img.category}: ${img.studyName}`,
          category: img.category,
          testDate: img.studyDate,
          daysAgo,
          hospital: img.organization,
          status: img.status,
          findings: img.findings,
          impression: img.impression,
        });
      }
    }

    const duplicateFound = matches.length > 0;
    let alertMessage = null;
    if (duplicateFound) {
      const latest = matches[0];
      const dateStr = new Date(latest.testDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      alertMessage = `A similar ${latest.testName} report was uploaded on ${dateStr} at ${latest.hospital.name} (${latest.daysAgo} day(s) ago). Please review the previous report before ordering another test.`;
    }

    return {
      duplicateFound,
      checkedTestName: testName,
      lookbackDays,
      hasCrossHospitalConsent: scope.hasCrossHospitalConsent,
      alertMessage,
      advisoryNote:
        'This is an intelligent advisory alert only. Physicians may proceed with ordering a new test if clinically necessary.',
      previousTests: matches,
    };
  }
}

export default new IntelligenceService();
