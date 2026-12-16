import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { toast } from 'react-toastify';
import PatientSearch from '../../components/patient/PatientSearch';
import DoctorQrScanner from '../../components/patient/DoctorQrScanner';
import MedicalTimeline from '../../components/medicalrecord/MedicalTimeline';
import {
  FaStethoscope,
  FaNotesMedical,
  FaPills,
  FaPlus,
  FaTrash,
  FaCheckCircle,
  FaShieldAlt,
  FaExclamationTriangle,
} from 'react-icons/fa';

function DoctorDashboard() {
  const { user } = useAuth();
  const [activePatient, setActivePatient] = useState(null);
  const [activeEncounter, setActiveEncounter] = useState(null);
  const [recentEncounters, setRecentEncounters] = useState([]);

  // Consultation form
  const [encounterForm, setEncounterForm] = useState({
    type: 'OUTPATIENT',
    chiefComplaint: '',
    clinicalNotes: '',
  });

  // Diagnosis form
  const [diagForm, setDiagForm] = useState({
    code: '',
    name: '',
    type: 'CONFIRMED',
    severity: 'MODERATE',
    notes: '',
  });

  // Prescription form
  const [rxNotes, setRxNotes] = useState('');
  const [rxItems, setRxItems] = useState([
    { medicineName: '', dosage: '', frequency: '1-0-1', duration: '5 days', route: 'Oral', instructions: 'After food' },
  ]);

  // Consent Request & Emergency Access state
  const [reqPurpose, setReqPurpose] = useState('');
  const [reqCategories, setReqCategories] = useState(['ALL']);
  const [emergencyReason, setEmergencyReason] = useState('');
  const [timelineKey, setTimelineKey] = useState(0);

  // Duplicate Test Detection state
  const [dupTestName, setDupTestName] = useState('');
  const [dupTestResult, setDupTestResult] = useState(null);
  const [checkingDupTest, setCheckingDupTest] = useState(false);

  const org = user?.organizationMember?.organization;
  const dept = user?.organizationMember?.department;

  const fetchEncounters = async () => {
    try {
      const res = await api.get('/encounters/hospital');
      setRecentEncounters(res.data?.data || []);
    } catch {
      // ignore on initial load
    }
  };

  useEffect(() => {
    fetchEncounters();
  }, []);

  const handleCreateEncounter = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/encounters', {
        patientHealthId: activePatient.healthId,
        ...encounterForm,
      });
      setActiveEncounter(res.data.data);
      toast.success('Consultation encounter started! You can now add diagnoses and prescriptions.');
      setEncounterForm({ type: 'OUTPATIENT', chiefComplaint: '', clinicalNotes: '' });
      fetchEncounters();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to record encounter.');
    }
  };

  const handleAddDiagnosis = async (e) => {
    e.preventDefault();
    try {
      await api.post('/diagnoses', {
        encounterId: activeEncounter.id,
        ...diagForm,
      });
      toast.success(`Diagnosis '${diagForm.name}' recorded!`);
      setDiagForm({ code: '', name: '', type: 'CONFIRMED', severity: 'MODERATE', notes: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to add diagnosis.');
    }
  };

  const handleAddRxRow = () => {
    setRxItems([
      ...rxItems,
      { medicineName: '', dosage: '', frequency: '1-0-1', duration: '5 days', route: 'Oral', instructions: '' },
    ]);
  };

  const handleRemoveRxRow = (index) => {
    setRxItems(rxItems.filter((_, i) => i !== index));
  };

  const handleRxItemChange = (index, field, value) => {
    const updated = [...rxItems];
    updated[index][field] = value;
    setRxItems(updated);
  };

  const handleCreatePrescription = async (e) => {
    e.preventDefault();
    try {
      await api.post('/prescriptions', {
        encounterId: activeEncounter.id,
        notes: rxNotes,
        items: rxItems,
      });
      toast.success('Digital prescription issued and sent to patient MediVault!');
      setRxNotes('');
      setRxItems([
        { medicineName: '', dosage: '', frequency: '1-0-1', duration: '5 days', route: 'Oral', instructions: 'After food' },
      ]);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to issue prescription.');
    }
  };

  const handleRequestConsent = async (e) => {
    e.preventDefault();
    try {
      await api.post('/access-requests', {
        patientHealthId: activePatient.healthId,
        purpose: reqPurpose,
        categories: reqCategories,
      });
      toast.success('Consent access request sent to patient!');
      setReqPurpose('');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send access request.');
    }
  };

  const handleEmergencyAccess = async (e) => {
    e.preventDefault();
    try {
      await api.post('/access-requests/emergency', {
        patientHealthId: activePatient.healthId,
        emergencyReason,
      });
      toast.warn('24-hour Emergency Break-Glass Access granted and logged for audit!');
      setEmergencyReason('');
      setTimelineKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Emergency access failed.');
    }
  };

  const handleCheckDuplicateTest = async (e) => {
    e.preventDefault();
    setCheckingDupTest(true);
    setDupTestResult(null);
    try {
      const res = await api.post('/medical-records/check-duplicate-test', {
        patientHealthId: activePatient.healthId,
        testName: dupTestName,
        lookbackDays: 30,
      });
      setDupTestResult(res.data?.data);
      if (res.data?.data?.duplicateFound) {
        toast.warn('Duplicate test alert: Similar recent test found!');
      } else {
        toast.success('No recent duplicate test found.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Duplicate test check failed.');
    } finally {
      setCheckingDupTest(false);
    }
  };

  return (
    <div className="dashboard">
      <div className="container">
        {/* Doctor Header */}
        <div className="page-header">
          <h1>Doctor Clinical Console</h1>
          <p>
            Welcome, <strong>{user?.firstName} {user?.lastName}</strong> ({user?.organizationMember?.designation || 'Consultant'})
          </p>
        </div>

        {/* Facility Info Card */}
        <div className="card" style={{ marginBottom: '24px', display: 'flex', gap: '24px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>
              Connected Facility
            </span>
            <h4 style={{ color: 'var(--primary)', marginTop: '2px' }}>
              🏥 {org?.name || 'Verified Hospital'}
            </h4>
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>
              Department
            </span>
            <h4 style={{ color: 'var(--text-primary)', marginTop: '2px' }}>
              🩺 {dept?.name || 'General Medicine'}
            </h4>
          </div>
          <div>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>
              Facility Status
            </span>
            <div style={{ marginTop: '2px' }}>
              <span className="badge badge-success">Verified Platform Provider</span>
            </div>
          </div>
        </div>

        {/* Patient Search & Secure QR Code Scanner */}
        <PatientSearch
          onSelectPatient={(patient) => {
            setActivePatient(patient);
            setActiveEncounter(null);
          }}
        />
        <DoctorQrScanner
          onPatientScanned={(patient) => {
            setActivePatient(patient);
            setActiveEncounter(null);
            setTimelineKey((k) => k + 1);
          }}
        />

        {/* Selected Patient Clinical Workspace */}
        {activePatient && (
          <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {/* Cross-Hospital Consent Request & Emergency Break-Glass */}
            <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '20px' }}>
              <form onSubmit={handleRequestConsent}>
                <h4 style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)', marginBottom: '10px' }}>
                  <FaShieldAlt /> Request Cross-Hospital Consent
                </h4>
                <div className="form-group" style={{ marginBottom: '10px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Purpose (e.g. Pre-surgery cardiac evaluation)"
                    value={reqPurpose}
                    onChange={(e) => setReqPurpose(e.target.value)}
                    required
                  />
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <select
                    className="form-control"
                    value={reqCategories[0]}
                    onChange={(e) => setReqCategories([e.target.value])}
                  >
                    <option value="ALL">All Medical Records</option>
                    <option value="LAB_REPORT">Lab Reports Only</option>
                    <option value="IMAGING_REPORT">Radiology Only</option>
                    <option value="PRESCRIPTION">Prescriptions Only</option>
                  </select>
                  <button type="submit" className="btn btn-sm btn-primary" style={{ whiteSpace: 'nowrap' }}>
                    Send Request
                  </button>
                </div>
              </form>

              <form onSubmit={handleEmergencyAccess} style={{ borderLeft: '1px solid var(--border)', paddingLeft: '16px' }}>
                <h4 style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--danger)', marginBottom: '10px' }}>
                  <FaExclamationTriangle /> Emergency Break-Glass Access (24h)
                </h4>
                <div className="form-group" style={{ marginBottom: '10px' }}>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Mandatory clinical emergency reason (min 10 chars)..."
                    value={emergencyReason}
                    onChange={(e) => setEmergencyReason(e.target.value)}
                    required
                    minLength={10}
                  />
                </div>
                <button type="submit" className="btn btn-sm btn-danger">
                  Invoke Emergency Access
                </button>
              </form>
            </div>

            {/* Intelligent Duplicate Test Detector */}
            <div className="card" style={{ borderLeft: '4px solid var(--warning)' }}>
              <h4 style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                <FaExclamationTriangle style={{ color: 'var(--warning)' }} /> Intelligent Duplicate Test Detection (Before Ordering)
              </h4>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginBottom: '12px' }}>
                Check if a similar lab or imaging test was recently completed in authorized records to avoid unnecessary repeated testing.
              </p>
              <form onSubmit={handleCheckDuplicateTest} style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="form-control"
                  style={{ flex: 1, minWidth: '220px' }}
                  placeholder="Enter test name (e.g. CBC, Complete Blood Count, Chest X-ray, MRI Brain)..."
                  value={dupTestName}
                  onChange={(e) => setDupTestName(e.target.value)}
                  required
                />
                <button type="submit" className="btn btn-primary" disabled={checkingDupTest}>
                  {checkingDupTest ? 'Checking...' : 'Check Previous Tests'}
                </button>
              </form>

              {dupTestResult && (
                <div
                  style={{
                    marginTop: '14px',
                    padding: '14px',
                    borderRadius: 'var(--radius-sm)',
                    background: dupTestResult.duplicateFound ? '#fffbeb' : '#f0fdf4',
                    border: `1.5px solid ${dupTestResult.duplicateFound ? 'var(--warning)' : 'var(--secondary)'}`,
                  }}
                >
                  {dupTestResult.duplicateFound ? (
                    <>
                      <strong style={{ color: '#92400e' }}>⚠️ {dupTestResult.alertMessage}</strong>
                      <p style={{ fontSize: '0.82rem', color: '#78350f', marginTop: '4px' }}>
                        {dupTestResult.advisoryNote}
                      </p>
                      {dupTestResult.previousTests.map((t) => (
                        <div key={t.reportId} style={{ marginTop: '8px', padding: '10px', background: '#fff', borderRadius: '4px', border: '1px solid #fde68a', fontSize: '0.85rem' }}>
                          <strong>{t.testName}</strong> — {new Date(t.testDate).toLocaleDateString()} at <strong>{t.hospital.name}</strong> ({t.daysAgo} day(s) ago)
                          {t.observations?.length > 0 && (
                            <div style={{ marginTop: '4px', color: 'var(--text-secondary)' }}>
                              Results: {t.observations.map((o) => `${o.parameter}: ${o.value} ${o.unit || ''}`).join(' | ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </>
                  ) : (
                    <strong style={{ color: '#166534' }}>
                      ✅ No similar '{dupTestResult.checkedTestName}' report found in the last {dupTestResult.lookbackDays} days.
                    </strong>
                  )}
                </div>
              )}
            </div>

            {/* Authorized Medical History Timeline */}
            <MedicalTimeline key={timelineKey} mode="doctor" patientHealthId={activePatient.healthId} />

            {/* Step 1: Start Consultation / Encounter */}
            {!activeEncounter ? (
              <div className="card" style={{ borderLeft: '4px solid var(--primary)' }}>
                <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FaStethoscope style={{ color: 'var(--primary)' }} />
                  New Consultation for {activePatient.user.firstName} {activePatient.user.lastName} ({activePatient.healthId})
                </h3>
                <form onSubmit={handleCreateEncounter}>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Encounter Type</label>
                      <select
                        className="form-control"
                        value={encounterForm.type}
                        onChange={(e) => setEncounterForm({ ...encounterForm, type: e.target.value })}
                      >
                        <option value="OUTPATIENT">Outpatient (OPD)</option>
                        <option value="INPATIENT">Inpatient (IPD / Admission)</option>
                        <option value="EMERGENCY">Emergency</option>
                        <option value="TELEMEDICINE">Telemedicine</option>
                        <option value="DAY_CARE">Day Care</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Chief Complaint *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Persistent fever and chest discomfort for 3 days"
                        value={encounterForm.chiefComplaint}
                        onChange={(e) => setEncounterForm({ ...encounterForm, chiefComplaint: e.target.value })}
                        required
                      />
                    </div>
                  </div>
                  <div className="form-group">
                    <label>Clinical Examination Notes</label>
                    <textarea
                      className="form-control"
                      rows={3}
                      placeholder="Vitals, physical examination observations..."
                      value={encounterForm.clinicalNotes}
                      onChange={(e) => setEncounterForm({ ...encounterForm, clinicalNotes: e.target.value })}
                    />
                  </div>
                  <button type="submit" className="btn btn-primary">
                    Start Consultation & Open Clinical Sheet
                  </button>
                </form>
              </div>
            ) : (
              <>
                <div className="card" style={{ background: '#f0fdf4', border: '1.5px solid var(--secondary)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span className="badge badge-success"><FaCheckCircle /> Active Consultation</span>
                      <h3 style={{ marginTop: '6px' }}>
                        {activePatient.user.firstName} {activePatient.user.lastName} ({activePatient.healthId})
                      </h3>
                      <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                        Chief Complaint: <strong>{activeEncounter.chiefComplaint}</strong> | Type: {activeEncounter.type}
                      </p>
                    </div>
                    <button className="btn btn-sm btn-outline" onClick={() => setActiveEncounter(null)}>
                      Close / New Encounter
                    </button>
                  </div>
                </div>

                {/* Step 2: Record Diagnosis */}
                <div className="card">
                  <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FaNotesMedical style={{ color: 'var(--primary)' }} /> Add Clinical Diagnosis
                  </h3>
                  <form onSubmit={handleAddDiagnosis}>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Diagnosis Name *</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. Acute Viral Bronchitis"
                          value={diagForm.name}
                          onChange={(e) => setDiagForm({ ...diagForm, name: e.target.value })}
                          required
                        />
                      </div>
                      <div className="form-group">
                        <label>ICD-10 Code (Optional)</label>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="e.g. J20.9"
                          value={diagForm.code}
                          onChange={(e) => setDiagForm({ ...diagForm, code: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="form-row">
                      <div className="form-group">
                        <label>Diagnosis Type</label>
                        <select
                          className="form-control"
                          value={diagForm.type}
                          onChange={(e) => setDiagForm({ ...diagForm, type: e.target.value })}
                        >
                          <option value="PRELIMINARY">Preliminary</option>
                          <option value="CONFIRMED">Confirmed</option>
                          <option value="DIFFERENTIAL">Differential</option>
                          <option value="CHRONIC">Chronic</option>
                        </select>
                      </div>
                      <div className="form-group">
                        <label>Severity</label>
                        <select
                          className="form-control"
                          value={diagForm.severity}
                          onChange={(e) => setDiagForm({ ...diagForm, severity: e.target.value })}
                        >
                          <option value="MILD">Mild</option>
                          <option value="MODERATE">Moderate</option>
                          <option value="SEVERE">Severe</option>
                          <option value="CRITICAL">Critical</option>
                        </select>
                      </div>
                    </div>
                    <button type="submit" className="btn btn-primary">Record Diagnosis</button>
                  </form>
                </div>

                {/* Step 3: Issue Digital Prescription */}
                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                    <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FaPills style={{ color: 'var(--secondary)' }} /> Issue Digital Prescription
                    </h3>
                    <button type="button" className="btn btn-sm btn-outline" onClick={handleAddRxRow}>
                      <FaPlus /> Add Medicine
                    </button>
                  </div>

                  <form onSubmit={handleCreatePrescription}>
                    {rxItems.map((item, idx) => (
                      <div key={idx} style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', marginBottom: '12px', background: 'var(--bg)' }}>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
                          <div>
                            <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Medicine Name *</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="e.g. Paracetamol 650mg"
                              value={item.medicineName}
                              onChange={(e) => handleRxItemChange(idx, 'medicineName', e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Dosage *</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="e.g. 1 Tablet"
                              value={item.dosage}
                              onChange={(e) => handleRxItemChange(idx, 'dosage', e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Frequency *</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="e.g. 1-0-1"
                              value={item.frequency}
                              onChange={(e) => handleRxItemChange(idx, 'frequency', e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Duration *</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="e.g. 5 days"
                              value={item.duration}
                              onChange={(e) => handleRxItemChange(idx, 'duration', e.target.value)}
                              required
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '0.8rem', fontWeight: '600' }}>Instructions</label>
                            <input
                              type="text"
                              className="form-control"
                              placeholder="After food"
                              value={item.instructions}
                              onChange={(e) => handleRxItemChange(idx, 'instructions', e.target.value)}
                            />
                          </div>
                        </div>
                        {rxItems.length > 1 && (
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            style={{ marginTop: '8px' }}
                            onClick={() => handleRemoveRxRow(idx)}
                          >
                            <FaTrash /> Remove
                          </button>
                        )}
                      </div>
                    ))}

                    <div className="form-group">
                      <label>Additional Advice / Notes</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="Drink plenty of fluids, follow up in 5 days..."
                        value={rxNotes}
                        onChange={(e) => setRxNotes(e.target.value)}
                      />
                    </div>

                    <button type="submit" className="btn btn-secondary">Issue Digital Prescription</button>
                  </form>
                </div>
              </>
            )}
          </div>
        )}

        {/* Recent Hospital Encounters */}
        <div className="card" style={{ marginTop: '28px' }}>
          <h3 style={{ marginBottom: '16px' }}>Recent Hospital Encounters ({recentEncounters.length})</h3>
          {recentEncounters.length === 0 ? (
            <p style={{ color: 'var(--text-secondary)' }}>No encounters recorded at this facility yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                <thead>
                  <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                    <th style={{ padding: '10px' }}>Date</th>
                    <th style={{ padding: '10px' }}>Patient</th>
                    <th style={{ padding: '10px' }}>Health ID</th>
                    <th style={{ padding: '10px' }}>Type</th>
                    <th style={{ padding: '10px' }}>Chief Complaint</th>
                    <th style={{ padding: '10px' }}>Records</th>
                  </tr>
                </thead>
                <tbody>
                  {recentEncounters.map((enc) => (
                    <tr key={enc.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '10px' }}>{new Date(enc.visitDate).toLocaleDateString()}</td>
                      <td style={{ padding: '10px', fontWeight: '600' }}>
                        {enc.patient?.user?.firstName} {enc.patient?.user?.lastName}
                      </td>
                      <td style={{ padding: '10px', fontFamily: 'monospace' }}>{enc.patient?.healthId}</td>
                      <td style={{ padding: '10px' }}><span className="badge badge-info">{enc.type}</span></td>
                      <td style={{ padding: '10px' }}>{enc.chiefComplaint}</td>
                      <td style={{ padding: '10px', fontSize: '0.82rem' }}>
                        {enc._count?.diagnoses || 0} Diag | {enc._count?.prescriptions || 0} Rx
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default DoctorDashboard;
