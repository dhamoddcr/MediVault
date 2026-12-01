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
}

export default new GeminiService();
