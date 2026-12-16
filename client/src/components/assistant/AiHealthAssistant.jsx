import { useState, useEffect } from 'react';
import api, { getApiErrorMessage } from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaRobot,
  FaShieldAlt,
  FaExclamationTriangle,
  FaUserMd,
  FaPills,
  FaFlask,
  FaAppleAlt,
  FaPlus,
  FaTrash,
  FaExternalLinkAlt,
  FaHistory,
  FaNotesMedical,
} from 'react-icons/fa';

const GUIDANCE_MODES = [
  { id: 'SYMPTOM_GUIDANCE', label: 'Symptom Guidance', icon: <FaNotesMedical /> },
  { id: 'REPORT_EXPLANATION', label: 'Explain Report', icon: <FaFlask /> },
  { id: 'MEDICINE_INFO', label: 'Medicines & Precautions', icon: <FaPills /> },
  { id: 'DIET_LIFESTYLE', label: 'Diet & Lifestyle', icon: <FaAppleAlt /> },
  { id: 'HISTORY_SUMMARY', label: 'AI History Summary', icon: <FaHistory /> },
];

function AiHealthAssistant({ reports = [] }) {
  const [mode, setMode] = useState('SYMPTOM_GUIDANCE');
  const [symptoms, setSymptoms] = useState('');
  const [medicineName, setMedicineName] = useState('');
  const [reportId, setReportId] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState(null);

  // Allergy management
  const [allergies, setAllergies] = useState([]);
  const [newAllergy, setNewAllergy] = useState({ allergen: '', reaction: '', severity: 'MODERATE' });
  const [addingAllergy, setAddingAllergy] = useState(false);

  const fetchAllergies = async () => {
    try {
      const res = await api.get('/assistant/allergies');
      setAllergies(res.data?.data || []);
    } catch {
      // ignore if initial load fails
    }
  };

  useEffect(() => {
    fetchAllergies();
  }, []);

  const handleAddAllergy = async (e) => {
    e.preventDefault();
    if (!newAllergy.allergen.trim()) return;
    try {
      setAddingAllergy(true);
      await api.post('/assistant/allergies', newAllergy);
      toast.success(`Allergy '${newAllergy.allergen}' recorded for safety checks.`);
      setNewAllergy({ allergen: '', reaction: '', severity: 'MODERATE' });
      fetchAllergies();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to record allergy.'));
    } finally {
      setAddingAllergy(false);
    }
  };

  const handleDeleteAllergy = async (id) => {
    try {
      await api.delete(`/assistant/allergies/${id}`);
      toast.info('Allergy removed.');
      fetchAllergies();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to remove allergy.'));
    }
  };

  const handleAskAssistant = async (e) => {
    e.preventDefault();
    if (mode === 'REPORT_EXPLANATION' && !reportId && !message.trim()) {
      toast.warn('Please select a medical report or describe the report details.');
      return;
    }

    try {
      setLoading(true);
      const res = await api.post('/assistant/guidance', {
        mode,
        symptoms: symptoms.trim(),
        medicineName: medicineName.trim(),
        reportId: reportId || null,
        message: message.trim(),
      });
      setResponse(res.data?.data);
      if (res.data?.data?.isEmergency) {
        toast.error('URGENT WARNING SIGNS DETECTED — Please seek immediate emergency medical care!');
      } else {
        toast.success('AI health guidance ready.');
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to generate AI health guidance.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card" style={{ marginTop: '28px', borderTop: '4px solid var(--primary)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
        <div>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
            <FaRobot /> AI Health Guidance Assistant (Gemini-Powered)
          </h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
            Get plain-language guidance using your authorized MediVault records, allergies, and prescriptions.
          </p>
        </div>
        <span className="badge badge-info">Non-Diagnostic • Privacy Protected</span>
      </div>

      {/* Clinical Safety Guardrail Banner */}
      <div
        style={{
          padding: '12px 14px',
          background: '#eff6ff',
          border: '1px solid #bfdbfe',
          borderRadius: 'var(--radius-sm)',
          fontSize: '0.83rem',
          color: '#1e3a8a',
          marginBottom: '18px',
          display: 'flex',
          gap: '10px',
          alignItems: 'flex-start',
        }}
      >
        <FaShieldAlt style={{ flexShrink: 0, marginTop: '3px' }} />
        <div>
          <strong>Medical Safety Notice:</strong> This AI assistant provides general educational health guidance only.
          It <strong>does not diagnose diseases</strong>, <strong>does not prescribe or change medication dosages</strong>,
          <strong>does not guarantee cures</strong>, and <strong>never replaces a qualified doctor</strong>. Personal identifiers (name, phone, Health ID) are stripped before AI processing.
        </div>
      </div>

      {/* Mode Tabs */}
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
        {GUIDANCE_MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            className={`btn btn-sm ${mode === m.id ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setMode(m.id)}
          >
            {m.icon} {m.label}
          </button>
        ))}
      </div>

      {/* Main Assistant Form */}
      <form onSubmit={handleAskAssistant} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        {mode === 'SYMPTOM_GUIDANCE' && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Describe Your Symptoms</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Mild fever, dry cough and fatigue since 2 days..."
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
            />
          </div>
        )}

        {mode === 'REPORT_EXPLANATION' && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Select Your Lab or Radiology Report (Optional)</label>
            <select
              className="form-control"
              value={reportId}
              onChange={(e) => setReportId(e.target.value)}
            >
              <option value="">-- Use latest authorized reports or describe below --</option>
              {reports.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.recordType === 'LAB_REPORT' ? 'Lab' : 'Radiology'}] {r.title} ({new Date(r.date).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}

        {mode === 'MEDICINE_INFO' && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Medicine Name (checks recorded allergies & active prescriptions)</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Amoxicillin 500mg, Ibuprofen, Metformin..."
              value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)}
            />
          </div>
        )}

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>
            {mode === 'HISTORY_SUMMARY'
              ? 'Optional Focus Area for History Summary'
              : 'Your Question / Context for the Assistant'}
          </label>
          <textarea
            className="form-control"
            rows={2}
            placeholder={
              mode === 'DIET_LIFESTYLE'
                ? 'e.g. Diet and daily lifestyle suggestions considering my recent blood sugar / cholesterol reports...'
                : mode === 'HISTORY_SUMMARY'
                ? 'Optional: e.g. Summarize key diagnoses, lab trends, and medications for my upcoming doctor visit'
                : 'Ask a health question in simple language...'
            }
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>

        <div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <FaRobot /> {loading ? 'Analyzing Authorized Records...' : 'Get AI Health Guidance'}
          </button>
        </div>
      </form>

      {/* Recorded Allergies Mini-Panel */}
      <div style={{ marginTop: '20px', paddingTop: '16px', borderTop: '1px solid var(--border)' }}>
        <h4 style={{ fontSize: '0.95rem', marginBottom: '10px' }}>
          Recorded Allergies ({allergies.length}) — Automatically Checked for Interactions
        </h4>
        {allergies.length > 0 && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            {allergies.map((a) => (
              <span
                key={a.id}
                className="badge badge-warning"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '5px 10px' }}
              >
                {a.allergen} {a.severity ? `(${a.severity})` : ''}
                <button
                  type="button"
                  onClick={() => handleDeleteAllergy(a.id)}
                  style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'inherit', padding: 0 }}
                  title="Remove allergy"
                >
                  <FaTrash size={10} />
                </button>
              </span>
            ))}
          </div>
        )}
        <form onSubmit={handleAddAllergy} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="form-control"
            style={{ flex: 2, minWidth: '170px' }}
            placeholder="Allergen (e.g. Penicillin, Sulfa, Peanuts)"
            value={newAllergy.allergen}
            onChange={(e) => setNewAllergy({ ...newAllergy, allergen: e.target.value })}
            required
          />
          <input
            type="text"
            className="form-control"
            style={{ flex: 2, minWidth: '150px' }}
            placeholder="Reaction (e.g. Rash, Swelling)"
            value={newAllergy.reaction}
            onChange={(e) => setNewAllergy({ ...newAllergy, reaction: e.target.value })}
          />
          <select
            className="form-control"
            style={{ flex: 1, minWidth: '120px' }}
            value={newAllergy.severity}
            onChange={(e) => setNewAllergy({ ...newAllergy, severity: e.target.value })}
          >
            <option value="MILD">Mild</option>
            <option value="MODERATE">Moderate</option>
            <option value="SEVERE">Severe</option>
            <option value="CRITICAL">Critical</option>
          </select>
          <button type="submit" className="btn btn-sm btn-outline" disabled={addingAllergy}>
            <FaPlus /> Add Allergy
          </button>
        </form>
      </div>

      {/* AI Response Display */}
      {response && (
        <div
          style={{
            marginTop: '22px',
            padding: '18px',
            borderRadius: 'var(--radius-sm)',
            background: '#f8fafc',
            border: '1.5px solid #cbd5e1',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
            <strong style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FaRobot /> {response.aiLabel}
            </strong>
            <span className="badge badge-info">
              {response.provider} • {response.authorizedRecordsUsed} authorized record(s)
            </span>
          </div>

          {response.isEmergency && response.emergencyAlerts?.length > 0 && (
            <div
              style={{
                padding: '14px',
                background: '#fef2f2',
                border: '2px solid #dc2626',
                borderRadius: 'var(--radius-sm)',
                color: '#991b1b',
                marginBottom: '14px',
              }}
            >
              <strong style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '1rem' }}>
                <FaExclamationTriangle /> URGENT EMERGENCY WARNING SIGNS DETECTED
              </strong>
              <ul style={{ margin: '6px 0 6px 20px', fontSize: '0.9rem' }}>
                {response.emergencyAlerts.map((alert, idx) => (
                  <li key={idx}>{alert}</li>
                ))}
              </ul>
              <strong>Action: Call 108 / 112 (India) or go to the nearest hospital Emergency Room immediately.</strong>
            </div>
          )}

          {response.allergyInteractionAlerts?.length > 0 && (
            <div
              style={{
                padding: '12px',
                background: '#fffbeb',
                border: '1.5px solid #f59e0b',
                borderRadius: 'var(--radius-sm)',
                color: '#92400e',
                marginBottom: '14px',
                fontSize: '0.88rem',
              }}
            >
              <strong>⚠️ Allergy / Medication Flags for Doctor Review:</strong>
              <ul style={{ margin: '6px 0 0 18px' }}>
                {response.allergyInteractionAlerts.map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            </div>
          )}

          {response.recommendedSpecialists?.length > 0 && (
            <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.85rem', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                <FaUserMd /> Suggested Specialist(s):
              </span>
              {response.recommendedSpecialists.map((sp) => (
                <span key={sp} className="badge badge-success">
                  {sp}
                </span>
              ))}
            </div>
          )}

          <div
            style={{
              whiteSpace: 'pre-wrap',
              lineHeight: '1.6',
              fontSize: '0.92rem',
              background: '#fff',
              padding: '14px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border)',
            }}
          >
            {response.guidance}
          </div>

          {response.references?.length > 0 && (
            <div style={{ marginTop: '12px', fontSize: '0.82rem', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
              <strong>Reliable References:</strong>
              {response.references.map((ref) => (
                <a
                  key={ref.url}
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--primary)' }}
                >
                  {ref.title} <FaExternalLinkAlt size={10} />
                </a>
              ))}
            </div>
          )}

          <p style={{ marginTop: '10px', fontSize: '0.78rem', color: 'var(--text-muted)' }}>
            {response.disclaimer}
          </p>
        </div>
      )}
    </div>
  );
}

export default AiHealthAssistant;
