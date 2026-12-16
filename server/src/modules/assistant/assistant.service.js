/**
 * AI Health Guidance Assistant Service
 * Combines authorized MediVault patient records, recorded allergies, safety red-flag detection,
 * drug/allergy interaction screening, specialist recommendations, and Gemini AI guidance.
 * Never exposes PII to external AI; never diagnoses or prescribes.
 */
import prisma from '../../config/database.js';
import geminiService from '../../services/gemini.service.js';
import medicalRecordService from '../medicalrecord/medicalrecord.service.js';
import { resolvePatient, verifyRecordAccess } from '../../utils/clinicalHelpers.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';

const EMERGENCY_PATTERNS = [
  { label: 'Chest pain, tightness, or pressure', regex: /\b(chest pain|chest tightness|chest pressure|heart attack|pain radiating to arm|jaw pain)\b/i },
  { label: 'Severe difficulty breathing or shortness of breath', regex: /\b(can't breathe|cannot breathe|difficulty breathing|shortness of breath|gasping|blue lips|cyanosis)\b/i },
  { label: 'Possible stroke warning signs (weakness, slurred speech, facial droop)', regex: /\b(slurred speech|face droop|facial droop|one side weakness|sudden numbness|sudden confusion|vision loss)\b/i },
  { label: 'Severe allergic reaction / anaphylaxis signs', regex: /\b(throat swelling|tongue swelling|anaphylaxis|swollen lips and trouble breathing)\b/i },
  { label: 'Uncontrolled bleeding, seizure, or loss of consciousness', regex: /\b(severe bleeding|uncontrolled bleeding|vomiting blood|black tarry stool|fainted|unconscious|seizure|convulsion)\b/i },
  { label: 'High fever with stiff neck or altered mental state', regex: /\b(stiff neck|unresponsive|suicidal|self[- ]harm|kill myself)\b/i },
];

const DRUG_CLASS_ALIASES = [
  { group: 'Penicillin / Beta-lactam antibiotics', terms: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'piperacillin', 'cloxacillin'] },
  { group: 'Sulfa / Sulfonamide drugs', terms: ['sulfa', 'sulfamethoxazole', 'cotrimoxazole', 'bactrim', 'septran', 'sulfasalazine'] },
  { group: 'NSAIDs / Aspirin', terms: ['nsaid', 'aspirin', 'ibuprofen', 'diclofenac', 'naproxen', 'aceclofenac', 'ketorolac', 'piroxicam'] },
  { group: 'Cephalosporins', terms: ['cephalosporin', 'ceftriaxone', 'cefixime', 'cefuroxime', 'cephalexin'] },
  { group: 'Fluoroquinolones', terms: ['ciprofloxacin', 'levofloxacin', 'ofloxacin', 'moxifloxacin'] },
  { group: 'Macrolides', terms: ['azithromycin', 'erythromycin', 'clarithromycin'] },
  { group: 'Iodine / Contrast agents', terms: ['iodine', 'contrast', 'radiocontrast'] },
];

const SPECIALIST_RULES = [
  { specialist: 'Cardiologist', regex: /\b(chest|heart|palpitation|hypertension|bp|blood pressure|cholesterol|lipid|ecg|ekg|cardiac|troponin)\b/i },
  { specialist: 'Endocrinologist', regex: /\b(diabetes|sugar|glucose|hba1c|thyroid|tsh|hormone|insulin|metformin|pcod|pcos)\b/i },
  { specialist: 'Pulmonologist', regex: /\b(cough|asthma|wheezing|lung|breath|copd|bronchitis|pneumonia|sputum|chest x-ray)\b/i },
  { specialist: 'Gastroenterologist / Hepatologist', regex: /\b(stomach|abdomen|liver|lft|sgpt|sgot|bilirubin|acid|reflux|gerd|ulcer|diarrhea|jaundice)\b/i },
  { specialist: 'Nephrologist', regex: /\b(kidney|renal|creatinine|urea|kft|rft|urine|proteinuria|dialysis)\b/i },
  { specialist: 'Neurologist', regex: /\b(migraine|headache|seizure|dizziness|vertigo|numbness|nerve|mri brain|stroke|eeg)\b/i },
  { specialist: 'Hematologist', regex: /\b(anemia|hemoglobin|platelet|wbc|cbc|bleeding|clotting)\b/i },
  { specialist: 'Dermatologist', regex: /\b(rash|skin|itch|eczema|psoriasis|urticaria|hives|acne)\b/i },
  { specialist: 'Orthopedist', regex: /\b(joint|knee|back pain|fracture|spine|bone|arthritis)\b/i },
];

function detectEmergencySigns(combinedText) {
  const hits = [];
  for (const rule of EMERGENCY_PATTERNS) {
    if (rule.regex.test(combinedText)) {
      hits.push(rule.label);
    }
  }
  return hits;
}

function detectAllergyAndInteractions(allergies, medications, queriedMedicine = '') {
  const flags = [];
  const allMeds = [...medications];
  if (queriedMedicine?.trim()) {
    allMeds.push(queriedMedicine.trim());
  }

  for (const allergy of allergies) {
    const allergenLower = allergy.allergen.toLowerCase();
    for (const med of allMeds) {
      const medLower = med.toLowerCase();
      if (medLower.includes(allergenLower) || allergenLower.includes(medLower)) {
        flags.push(
          `Recorded allergy "${allergy.allergen}" (${allergy.severity || 'unspecified severity'}) directly matches "${med}" — flag for immediate doctor review.`
        );
        continue;
      }

      for (const cls of DRUG_CLASS_ALIASES) {
        const allergyInClass = cls.terms.some((t) => allergenLower.includes(t));
        const medInClass = cls.terms.some((t) => medLower.includes(t));
        if (allergyInClass && medInClass) {
          flags.push(
            `Potential ${cls.group} cross-sensitivity: recorded allergy "${allergy.allergen}" and medication "${med}" — review with your doctor before taking.`
          );
        }
      }
    }
  }

  // Duplicate NSAID check across active medications
  const nsaidTerms = DRUG_CLASS_ALIASES.find((c) => c.group.startsWith('NSAIDs'))?.terms || [];
  const activeNsaids = allMeds.filter((m) => nsaidTerms.some((t) => m.toLowerCase().includes(t)));
  if (new Set(activeNsaids.map((m) => m.toLowerCase())).size > 1) {
    flags.push(
      `Multiple NSAID/aspirin-class medications listed (${[...new Set(activeNsaids)].join(', ')}) — ask your doctor/pharmacist to confirm there is no unintended duplication.`
    );
  }

  return [...new Set(flags)];
}

function recommendSpecialists(combinedText) {
  const matched = [];
  for (const rule of SPECIALIST_RULES) {
    if (rule.regex.test(combinedText)) {
      matched.push(rule.specialist);
    }
  }
  if (!matched.includes('General Physician (Internal Medicine)')) {
    matched.push('General Physician (Internal Medicine)');
  }
  return matched;
}

function calculateAgeYears(dateOfBirth) {
  if (!dateOfBirth) return null;
  const diffMs = Date.now() - new Date(dateOfBirth).getTime();
  return Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24 * 365.25)));
}

class AssistantService {
  /**
   * Resolve target patient for Patient self-service or authorized Doctor consultation
   */
  async resolveAuthorizedPatient(requestingUser, patientHealthId = null) {
    if (requestingUser.role === 'PATIENT') {
      if (!requestingUser.patient?.id) {
        throw new NotFoundError('Patient profile not found for this account.');
      }
      return prisma.patient.findUnique({
        where: { id: requestingUser.patient.id },
        include: { allergies: true },
      });
    }

    if (!patientHealthId) {
      throw new ForbiddenError('patientHealthId is required for clinical staff requests.');
    }

    const patient = await resolvePatient({ patientHealthId });
    return prisma.patient.findUnique({
      where: { id: patient.id },
      include: { allergies: true },
    });
  }

  async resolveReportContext(reportId, requestingUser) {
    if (!reportId) return null;

    const lab = await prisma.labReport.findUnique({
      where: { id: reportId },
      include: { observations: true },
    });
    if (lab) {
      await verifyRecordAccess(requestingUser, lab.patientId, lab.organizationId);
      return {
        type: 'LAB_REPORT',
        id: lab.id,
        title: lab.testName,
        category: lab.category,
        date: lab.testDate,
        observations: lab.observations.map((o) => ({
          parameter: o.parameter,
          value: o.value,
          unit: o.unit,
          referenceRange: o.referenceRange,
          isAbnormal: o.isAbnormal,
        })),
      };
    }

    const img = await prisma.imagingReport.findUnique({ where: { id: reportId } });
    if (img) {
      await verifyRecordAccess(requestingUser, img.patientId, img.organizationId);
      return {
        type: 'IMAGING_REPORT',
        id: img.id,
        title: `${img.category}: ${img.studyName}`,
        bodyPart: img.bodyPart,
        date: img.studyDate,
        findings: img.findings,
        impression: img.impression,
      };
    }

    throw new NotFoundError('Selected lab or imaging report was not found.');
  }

  async getHealthGuidance(payload, requestingUser) {
    const patient = await this.resolveAuthorizedPatient(requestingUser, payload.patientHealthId);
    const patientRef = { patientId: patient.id };

    const [historyData, compareData, targetReport] = await Promise.all([
      medicalRecordService.getPatientTimeline(patientRef, requestingUser, {}),
      medicalRecordService.compareLabReports(patientRef, requestingUser, ''),
      this.resolveReportContext(payload.reportId, requestingUser),
    ]);

    if (payload.mode === 'HISTORY_SUMMARY') {
      const summary = await geminiService.summarizeMedicalHistory({
        stats: historyData.stats,
        timeline: historyData.timeline,
        comparisons: compareData.parameterComparisons,
      });

      const activeMeds = historyData.timeline
        .filter((t) => t.recordType === 'PRESCRIPTION')
        .flatMap((rx) => (rx.details?.items || []).map((m) => `${m.medicineName} (${m.dosage})`));
      const interactionFlags = detectAllergyAndInteractions(patient.allergies, activeMeds);

      await prisma.auditEvent.create({
        data: {
          userId: requestingUser.id,
          action: 'AI_HEALTH_GUIDANCE_USED',
          resource: 'patients',
          resourceId: patient.id,
          details: { mode: payload.mode, provider: summary.provider },
        },
      });

      return {
        mode: payload.mode,
        aiLabel: 'AI-Generated Medical History Summary (Non-Diagnostic)',
        isEmergency: false,
        emergencyAlerts: [],
        allergyInteractionAlerts: interactionFlags,
        recommendedSpecialists: recommendSpecialists(
          historyData.timeline.map((t) => `${t.title} ${t.subtitle || ''}`).join(' ')
        ),
        guidance: summary.summary,
        provider: summary.provider,
        isFallback: summary.isFallback,
        disclaimer: summary.disclaimer,
        references: [
          { title: 'WHO Health Topics', url: 'https://www.who.int/health-topics' },
          { title: 'MedlinePlus (NIH)', url: 'https://medlineplus.gov/' },
        ],
        authorizedRecordsUsed: historyData.stats.totalRecords,
        allergiesOnFile: patient.allergies,
        generatedAt: summary.generatedAt,
      };
    }

    const activeMedications = historyData.timeline
      .filter((t) => t.recordType === 'PRESCRIPTION')
      .flatMap((rx) =>
        (rx.details?.items || []).map(
          (m) => `${m.medicineName} ${m.dosage} (${m.frequency}, ${m.duration})`
        )
      )
      .slice(0, 12);

    const medNamesOnly = historyData.timeline
      .filter((t) => t.recordType === 'PRESCRIPTION')
      .flatMap((rx) => (rx.details?.items || []).map((m) => m.medicineName));

    const recentDiagnoses = historyData.timeline
      .filter((t) => t.recordType === 'DIAGNOSIS')
      .map((d) => `${d.title}${d.subtitle ? ` (${d.subtitle})` : ''}`)
      .slice(0, 10);

    const abnormalLabs = historyData.timeline
      .filter((t) => t.recordType === 'LAB_REPORT')
      .flatMap((lab) =>
        (lab.details?.observations || [])
          .filter((o) => o.isAbnormal)
          .map((o) => `${o.parameter}: ${o.value} ${o.unit || ''} [${lab.title}]`)
      )
      .slice(0, 15);

    const combinedText = [
      payload.symptoms,
      payload.message,
      payload.medicineName,
      targetReport?.title,
      targetReport?.findings,
      targetReport?.impression,
      ...recentDiagnoses,
      ...abnormalLabs,
    ]
      .filter(Boolean)
      .join(' ');

    const emergencyFlags = detectEmergencySigns(
      `${payload.symptoms || ''} ${payload.message || ''}`
    );
    const interactionFlags = detectAllergyAndInteractions(
      patient.allergies,
      medNamesOnly,
      payload.medicineName
    );
    const recommendedSpecialists = recommendSpecialists(combinedText);

    const aiResponse = await geminiService.generateHealthGuidance({
      mode: payload.mode,
      question: payload.message,
      symptoms: payload.symptoms,
      medicineName: payload.medicineName,
      demographics: {
        ageYears: calculateAgeYears(patient.dateOfBirth),
        gender: patient.gender,
        bloodGroup: patient.bloodGroup || 'Unknown',
      },
      allergies: patient.allergies,
      activeMedications,
      recentDiagnoses,
      abnormalLabs,
      targetReport,
      emergencyFlags,
      interactionFlags,
      recommendedSpecialists,
    });

    await prisma.auditEvent.create({
      data: {
        userId: requestingUser.id,
        action: 'AI_HEALTH_GUIDANCE_USED',
        resource: 'patients',
        resourceId: patient.id,
        details: {
          mode: payload.mode,
          provider: aiResponse.provider,
          emergencyFlagged: emergencyFlags.length > 0,
          interactionAlerts: interactionFlags.length,
        },
      },
    });

    return {
      mode: payload.mode,
      ...aiResponse,
      isEmergency: emergencyFlags.length > 0,
      emergencyAlerts: emergencyFlags,
      allergyInteractionAlerts: interactionFlags,
      recommendedSpecialists,
      authorizedRecordsUsed: historyData.stats.totalRecords,
      allergiesOnFile: patient.allergies,
    };
  }

  async getAllergies(requestingUser, patientHealthId = null) {
    const patient = await this.resolveAuthorizedPatient(requestingUser, patientHealthId);
    if (requestingUser.role !== 'PATIENT') {
      await medicalRecordService.getAuthorizationScope(requestingUser, patient.id);
    }
    return prisma.allergy.findMany({
      where: { patientId: patient.id },
      orderBy: { recordedAt: 'desc' },
    });
  }

  async addAllergy(data, requestingUser) {
    const patient = await this.resolveAuthorizedPatient(requestingUser, data.patientHealthId);
    const allergy = await prisma.allergy.create({
      data: {
        patientId: patient.id,
        allergen: data.allergen.trim(),
        reaction: data.reaction?.trim() || null,
        severity: data.severity || null,
        notes: data.notes?.trim() || null,
      },
    });

    await prisma.auditEvent.create({
      data: {
        userId: requestingUser.id,
        action: 'ALLERGY_RECORDED',
        resource: 'allergies',
        resourceId: allergy.id,
        details: { allergen: allergy.allergen, severity: allergy.severity },
      },
    });

    return allergy;
  }

  async deleteAllergy(allergyId, requestingUser) {
    const allergy = await prisma.allergy.findUnique({ where: { id: allergyId } });
    if (!allergy) {
      throw new NotFoundError('Allergy record not found.');
    }
    if (requestingUser.role !== 'PATIENT' || requestingUser.patient?.id !== allergy.patientId) {
      throw new ForbiddenError('You can only delete your own recorded allergies.');
    }
    await prisma.allergy.delete({ where: { id: allergyId } });
    return { id: allergyId };
  }
}

export default new AssistantService();
