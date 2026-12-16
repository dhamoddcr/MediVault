/**
 * Gemini AI Clinical Summarization Service (Optional External AI)
 * Privacy-First: Never sends PII (names, emails, phones, Health IDs, or addresses) to external AI.
 * Falls back cleanly to a structured clinical summary when GEMINI_API_KEY is not configured.
 */
import config from '../config/index.js';

const AI_DISCLAIMER =
  'IMPORTANT: This AI-assisted summary is for informational and clinician-review support only. It does not constitute a medical diagnosis or prescription and must be reviewed by an authorized healthcare professional.';

class GeminiService {
  /**
   * Call Google Gemini API with anonymized clinical data
   */
  async callGemini(prompt) {
    if (!config.geminiApiKey) {
      return null;
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${config.geminiApiKey}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 700,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.warn('Gemini API returned non-OK status:', response.status, errText);
      return null;
    }

    const data = await response.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || null;
  }

  /**
   * Summarize anonymized patient medical history
   */
  async summarizeMedicalHistory({ stats, timeline, comparisons }) {
    // Strip all PII — only send clinical facts
    const anonymizedEvents = timeline.slice(0, 25).map((item) => ({
      date: new Date(item.date).toISOString().split('T')[0],
      type: item.recordType,
      title: item.title,
      subtitle: item.subtitle,
      details:
        item.recordType === 'LAB_REPORT'
          ? item.details?.observations?.map((o) => `${o.parameter}: ${o.value} ${o.unit || ''} (${o.isAbnormal ? 'ABNORMAL' : 'Normal'})`)
          : item.recordType === 'PRESCRIPTION'
          ? item.details?.items?.map((m) => `${m.medicineName} ${m.dosage} (${m.frequency}, ${m.duration})`)
          : item.recordType === 'IMAGING_REPORT'
          ? { findings: item.details?.findings, impression: item.details?.impression }
          : item.details?.clinicalNotes || item.details?.type || null,
    }));

    const prompt = [
      'You are a clinical documentation assistant. Summarize the following anonymized patient medical history clearly and concisely for a reviewing physician.',
      'Rules: Do NOT diagnose or prescribe new medications. Highlight key visits, confirmed diagnoses, abnormal lab values, value trends, and current medications.',
      `Stats: ${JSON.stringify(stats)}`,
      `Lab Trends: ${JSON.stringify(comparisons || [])}`,
      `Chronological Clinical Events: ${JSON.stringify(anonymizedEvents)}`,
    ].join('\n\n');

    const geminiText = await this.callGemini(prompt);

    if (geminiText) {
      return {
        provider: 'Google Gemini AI',
        isFallback: false,
        disclaimer: AI_DISCLAIMER,
        summary: geminiText,
        generatedAt: new Date().toISOString(),
      };
    }

    // Structured fallback when GEMINI_API_KEY is not configured
    const diagnoses = timeline.filter((t) => t.recordType === 'DIAGNOSIS');
    const prescriptions = timeline.filter((t) => t.recordType === 'PRESCRIPTION');
    const labs = timeline.filter((t) => t.recordType === 'LAB_REPORT');
    const imaging = timeline.filter((t) => t.recordType === 'IMAGING_REPORT');

    const abnormalObs = [];
    for (const lab of labs) {
      for (const obs of lab.details?.observations || []) {
        if (obs.isAbnormal) {
          abnormalObs.push(`${obs.parameter}: ${obs.value} ${obs.unit || ''} (${lab.title})`);
        }
      }
    }

    const trendLines = (comparisons || [])
      .filter((c) => c.trend !== 'SINGLE_RECORD')
      .map((c) => {
        const first = c.history[0]?.value;
        const last = c.history[c.history.length - 1]?.value;
        return `• ${c.parameter}: ${c.trend} (${first} → ${last} ${c.unit || ''})`;
      });

    const lines = [
      `Clinical Overview (${stats.totalRecords} authorized record(s) across ${stats.encounters} visit(s)):`,
      '',
      `• Diagnoses Recorded (${diagnoses.length}): ${
        diagnoses.length
          ? diagnoses.map((d) => `${d.title}${d.subtitle ? ` [${d.subtitle}]` : ''}`).join('; ')
          : 'None recorded'
      }`,
      `• Prescriptions (${prescriptions.length}): ${
        prescriptions.length
          ? prescriptions
              .flatMap((p) => (p.details?.items || []).map((m) => `${m.medicineName} (${m.dosage})`))
              .join(', ')
          : 'None recorded'
      }`,
      `• Abnormal Lab Findings (${abnormalObs.length}): ${
        abnormalObs.length ? abnormalObs.join('; ') : 'No abnormal values flagged'
      }`,
      `• Radiology Studies (${imaging.length}): ${
        imaging.length ? imaging.map((i) => `${i.title} — ${i.subtitle}`).join('; ') : 'None recorded'
      }`,
    ];

    if (trendLines.length > 0) {
      lines.push('', 'Observed Lab Value Trends:', ...trendLines);
    }

    return {
      provider: 'MediVault Structured Clinical Summarizer (Gemini-ready)',
      isFallback: true,
      disclaimer: AI_DISCLAIMER,
      summary: lines.join('\n'),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Summarize a single lab report alongside prior values
   */
  async summarizeLabReport(report, previousReport = null) {
    const obsSummary = (report.observations || []).map(
      (o) => `${o.parameter}: ${o.value} ${o.unit || ''} (Ref: ${o.referenceRange || 'N/A'}) [${o.isAbnormal ? 'ABNORMAL' : 'Normal'}]`
    );

    const prompt = [
      'Summarize this anonymized laboratory report for a reviewing physician. Highlight any abnormal values and changes compared to the previous report if provided. Do not diagnose or prescribe.',
      `Current Test: ${report.testName} (${report.category})`,
      `Observations: ${obsSummary.join('; ')}`,
      previousReport
        ? `Previous Test (${new Date(previousReport.testDate).toISOString().split('T')[0]}): ${(
            previousReport.observations || []
          )
            .map((o) => `${o.parameter}: ${o.value} ${o.unit || ''}`)
            .join('; ')}`
        : 'No prior report available for comparison.',
    ].join('\n');

    const geminiText = await this.callGemini(prompt);

    if (geminiText) {
      return {
        provider: 'Google Gemini AI',
        isFallback: false,
        disclaimer: AI_DISCLAIMER,
        summary: geminiText,
        generatedAt: new Date().toISOString(),
      };
    }

    const abnormals = (report.observations || []).filter((o) => o.isAbnormal);
    const summaryLines = [
      `Report Summary: ${report.testName} (${report.category})`,
      `• Total Parameters Measured: ${report.observations?.length || 0}`,
      `• Abnormal Parameters (${abnormals.length}): ${
        abnormals.length
          ? abnormals.map((a) => `${a.parameter} = ${a.value} ${a.unit || ''} (Ref: ${a.referenceRange || 'N/A'})`).join('; ')
          : 'All measured parameters are within reference range.'
      }`,
    ];

    if (previousReport) {
      summaryLines.push(
        `• Prior Comparison: Compared against ${previousReport.testName} from ${new Date(
          previousReport.testDate
        ).toLocaleDateString()}.`
      );
    }

    return {
      provider: 'MediVault Structured Clinical Summarizer (Gemini-ready)',
      isFallback: true,
      disclaimer: AI_DISCLAIMER,
      summary: summaryLines.join('\n'),
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * AI Health Guidance Assistant (Symptom guidance, report explanation, medicines, diet/lifestyle, specialist & safety triage)
   * Privacy-First: Expects already anonymized clinical context (NO names, emails, phones, Health IDs, or addresses).
   */
  async generateHealthGuidance({
    mode = 'GENERAL',
    question = '',
    symptoms = '',
    medicineName = '',
    demographics = {},
    allergies = [],
    activeMedications = [],
    recentDiagnoses = [],
    abnormalLabs = [],
    targetReport = null,
    emergencyFlags = [],
    interactionFlags = [],
    recommendedSpecialists = [],
  }) {
    const anonymizedContext = {
      mode,
      demographics, // e.g., { ageYears, gender, bloodGroup }
      recordedAllergies: allergies.map((a) => ({
        allergen: a.allergen,
        severity: a.severity || 'UNSPECIFIED',
        reaction: a.reaction || null,
      })),
      activeMedications,
      recentDiagnoses,
      abnormalLabParameters: abnormalLabs,
      selectedReport: targetReport,
      preScreenedEmergencyFlags: emergencyFlags,
      preScreenedInteractionFlags: interactionFlags,
      suggestedSpecialists: recommendedSpecialists,
    };

    const prompt = [
      'You are MediVault AI Health Guidance Assistant. Respond to the patient query safely, empathetically, and in clear, simple language.',
      'STRICT SAFETY RULES:',
      '1. NEVER state a confirmed diagnosis — discuss only possible general causes to review with a physician.',
      '2. NEVER prescribe medications, recommend specific drug dosages, or tell the patient to stop/alter prescribed doses.',
      '3. NEVER guarantee a cure and NEVER claim to replace a licensed doctor.',
      '4. If emergency warning signs are present, tell the user IMMEDIATELY to seek urgent emergency care (dial 108/112 in India or visit the nearest ER).',
      '5. Highlight any recorded allergies and potential medication conflicts explicitly for doctor review.',
      '6. Provide: (a) Plain-language explanation of symptoms/report/medicines, (b) Practical general diet & lifestyle suggestions, (c) Precautions & warning signs to watch for, (d) Appropriate medical specialist(s) to consult, (e) Reliable references (WHO, CDC, ICMR, MedlinePlus/NIH).',
      `Patient Query / Symptoms: ${JSON.stringify({ question, symptoms, medicineName })}`,
      `Anonymized Authorized Clinical Context: ${JSON.stringify(anonymizedContext)}`,
    ].join('\n\n');

    const geminiText = await this.callGemini(prompt);

    const references = [
      { title: 'WHO Health Topics', url: 'https://www.who.int/health-topics' },
      { title: 'MedlinePlus (NIH) Medical Encyclopedia', url: 'https://medlineplus.gov/encyclopedia.html' },
      { title: 'ICMR Health Guidelines (India)', url: 'https://www.icmr.gov.in/' },
    ];

    if (geminiText) {
      return {
        aiLabel: 'AI-Generated Health Guidance (Not a Medical Diagnosis)',
        provider: 'Google Gemini AI',
        isFallback: false,
        disclaimer: AI_DISCLAIMER,
        guidance: geminiText,
        references,
        generatedAt: new Date().toISOString(),
      };
    }

    // Structured deterministic clinical guidance fallback when GEMINI_API_KEY is unset or unavailable
    const sections = [];

    if (emergencyFlags.length > 0) {
      sections.push(
        `URGENT WARNING SIGNS DETECTED: ${emergencyFlags.join(', ')}.`,
        'Please seek immediate emergency medical care (call 108 / 112 in India or go to the nearest Emergency Department right away). Do not wait for an online response.'
      );
    }

    if (symptoms || question) {
      sections.push(
        `1. General Guidance (Non-Diagnostic):`,
        `Based on your input${symptoms ? ` ("${symptoms}")` : ''}${question ? ` — "${question}"` : ''}, several everyday or underlying factors can contribute to these symptoms (such as viral/bacterial infections, inflammation, dehydration, nutritional deficiencies, metabolic changes, or stress). A doctor must examine you before confirming any diagnosis.`
      );
    }

    if (targetReport) {
      if (targetReport.type === 'LAB_REPORT') {
        const abnormals = (targetReport.observations || []).filter((o) => o.isAbnormal);
        sections.push(
          `2. Plain-Language Lab Report Explanation (${targetReport.title}):`,
          `This test checked ${targetReport.observations?.length || 0} parameter(s). ${
            abnormals.length > 0
              ? `Highlighted out-of-range values for doctor review: ${abnormals
                  .map((a) => `${a.parameter} (${a.value} ${a.unit || ''}, ref: ${a.referenceRange || 'N/A'})`)
                  .join('; ')}. Out-of-range values do not automatically confirm a disease on their own—your clinician interprets them alongside symptoms and history.`
              : 'All recorded parameters appear within the lab reference ranges.'
          }`
        );
      } else if (targetReport.type === 'IMAGING_REPORT') {
        sections.push(
          `2. Plain-Language Imaging Explanation (${targetReport.title}):`,
          `Study Impression: ${targetReport.impression || 'Not recorded'}. Findings summary: ${targetReport.findings || 'Review original radiology scan with your specialist.'}`
        );
      }
    }

    if (activeMedications.length > 0 || medicineName) {
      const medsList = medicineName
        ? [medicineName, ...activeMedications.slice(0, 4)]
        : activeMedications.slice(0, 5);
      sections.push(
        `3. Medications & Precautions Overview:`,
        `Recorded/queried medicines: ${medsList.join(', ')}. Take medicines strictly as prescribed by your treating doctor, follow food/timing instructions, avoid self-adjusting dosages, and report new rashes, swelling, dizziness, or stomach pain promptly.`
      );
    }

    if (interactionFlags.length > 0) {
      sections.push(
        `4. Allergy & Medication Interaction Flags (For Doctor Review):`,
        ...interactionFlags.map((flag) => `• ${flag}`)
      );
    } else if (allergies.length > 0) {
      sections.push(
        `4. Recorded Allergies on File:`,
        `Please remind every treating clinician about your recorded allergies: ${allergies.map((a) => a.allergen).join(', ')}.`
      );
    }

    sections.push(
      `5. General Diet & Lifestyle Recommendations:`,
      `• Stay well hydrated with clean water unless restricted by your doctor (e.g., heart/kidney conditions).`,
      `• Prefer balanced home-cooked meals with whole grains, vegetables, adequate protein, and limit excess sugar, salt, and ultra-processed foods.`,
      `• Prioritize 7–8 hours of sleep, avoid tobacco/alcohol, and track symptom timing or vitals to share at your clinic visit.`,
      `6. Recommended Specialist(s) to Consult:`,
      `${recommendedSpecialists.join(', ')}`
    );

    return {
      aiLabel: 'AI-Generated Health Guidance (Not a Medical Diagnosis)',
      provider: 'MediVault Clinical Safety Assistant (Gemini-ready)',
      isFallback: true,
      disclaimer: AI_DISCLAIMER,
      guidance: sections.join('\n\n'),
      references,
      generatedAt: new Date().toISOString(),
    };
  }

  /**
   * Summarize, explain terminology, and translate a verified Health News article
   * Never invents facts; uses only supplied article metadata and adds educational disclaimer.
   */
  async summarizeHealthNews({ title, summary = '', sourceName, publishedAt, url, targetLanguage = 'English' }) {
    const newsDisclaimer =
      'AI-generated educational summary of published reporting. Not personal medical advice — consult a healthcare professional for individual medical decisions.';

    const prompt = [
      `You are a medical communications assistant. Analyze ONLY the provided published health news item without inventing facts.`,
      `Target Language for the entire response: ${targetLanguage}.`,
      `Tasks:`,
      `1. Provide a clear 3-4 bullet summary.`,
      `2. Explain any medical terminology in plain language.`,
      `3. Explain the general public health importance of this update.`,
      `4. Add a short note in ${targetLanguage} stating this is informational only and not personal medical advice.`,
      `Article Title: ${title}`,
      `Source: ${sourceName}`,
      `Published Date: ${publishedAt || 'Not specified'}`,
      `Article Abstract/Excerpt: ${summary || 'No abstract provided — summarize strictly from the headline and source.'}`,
      `Original Link: ${url}`,
    ].join('\n');

    const geminiText = await this.callGemini(prompt);

    if (geminiText) {
      return {
        aiLabel: `AI News Summary & Translation (${targetLanguage})`,
        provider: 'Google Gemini AI',
        isFallback: false,
        targetLanguage,
        disclaimer: newsDisclaimer,
        content: geminiText,
        generatedAt: new Date().toISOString(),
      };
    }

    const fallbackLines = [
      `Summary (${targetLanguage} — Gemini API key not configured for live translation):`,
      `• Headline: ${title}`,
      `• Source: ${sourceName}${publishedAt ? ` (${new Date(publishedAt).toLocaleDateString()})` : ''}`,
      summary ? `• Key Details: ${summary}` : '• Read the full original article using the source link for complete details.',
      `• General Importance: Staying informed on verified updates from ${sourceName} helps patients and clinicians follow current public health advisories, safety notices, and preventive care guidance.`,
    ];

    return {
      aiLabel: `AI News Summary (${targetLanguage})`,
      provider: 'MediVault News Summarizer (Gemini-ready)',
      isFallback: true,
      targetLanguage,
      disclaimer: newsDisclaimer,
      content: fallbackLines.join('\n'),
      generatedAt: new Date().toISOString(),
    };
  }
}

export default new GeminiService();
