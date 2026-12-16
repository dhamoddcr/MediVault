import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import PatientSearch from '../../components/patient/PatientSearch';
import DoctorQrScanner from '../../components/patient/DoctorQrScanner';
import api, { getApiErrorMessage } from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaUserPlus,
  FaExclamationTriangle,
  FaShieldAlt,
  FaPlus,
  FaFlask,
  FaXRay,
  FaTrash,
  FaUpload,
  FaFilePdf,
  FaCheckCircle,
} from 'react-icons/fa';

function HospitalDashboard() {
  const { user } = useAuth();
  const isLabTech = user?.role === 'LAB_PROFESSIONAL';
  const isRadTech = user?.role === 'RADIOLOGY_PROFESSIONAL';
  const [activeTab, setActiveTab] = useState(
    isLabTech || isRadTech ? 'diagnostics' : 'overview'
  );

  const org = user?.organizationMember?.organization;
  const orgId = org?.id;

  // Departments & Staff state
  const [departments, setDepartments] = useState([]);
  const [deptForm, setDeptForm] = useState({ name: '', description: '' });
  const [addingDept, setAddingDept] = useState(false);

  const [staffList, setStaffList] = useState([]);
  const [staffForm, setStaffForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    role: 'DOCTOR',
    departmentId: '',
    designation: '',
    specialization: '',
    licenseNo: '',
  });
  const [addingStaff, setAddingStaff] = useState(false);

  // Duplicate check state
  const [dupCheckForm, setDupCheckForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '',
    phone: '',
    email: '',
  });
  const [dupResult, setDupResult] = useState(null);
  const [checking, setChecking] = useState(false);

  // Lab Report Upload state
  const [labForm, setLabForm] = useState({
    patientHealthId: '',
    category: 'Hematology',
    testName: 'Complete Blood Count (CBC)',
    testDate: new Date().toISOString().split('T')[0],
    performedBy: `${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
    verifiedBy: '',
    notes: '',
  });
  const [labObs, setLabObs] = useState([
    { parameter: 'Hemoglobin', value: '', unit: 'g/dL', referenceRange: '13.0 - 17.0', isAbnormal: false },
  ]);
  const [labFile, setLabFile] = useState(null);
  const [uploadingLab, setUploadingLab] = useState(false);

  // Scanned / selected patient shared across intake & all upload forms
  const [selectedPatient, setSelectedPatient] = useState(null);

  // Radiology Report Upload state
  const [radForm, setRadForm] = useState({
    patientHealthId: '',
    category: 'MRI',
    studyName: '',
    bodyPart: '',
    studyDate: new Date().toISOString().split('T')[0],
    findings: '',
    impression: '',
    performedBy: `${user?.firstName || ''} ${user?.lastName || ''}`.trim(),
    reportedBy: '',
  });
  const [radFile, setRadFile] = useState(null);
  const [uploadingRad, setUploadingRad] = useState(false);

  // General Medical Document Upload state (Discharge Summary, ECG, Vaccination, etc.)
  const [docForm, setDocForm] = useState({
    patientHealthId: '',
    category: 'Discharge Summary',
    title: '',
    description: '',
  });
  const [docFile, setDocFile] = useState(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);

  const handlePatientIdentified = (patient) => {
    if (!patient?.healthId) return;
    setSelectedPatient(patient);
    setLabForm((prev) => ({ ...prev, patientHealthId: patient.healthId }));
    setRadForm((prev) => ({ ...prev, patientHealthId: patient.healthId }));
    setDocForm((prev) => ({ ...prev, patientHealthId: patient.healthId }));
  };

  const fetchDepartments = async () => {
    if (!orgId) return;
    try {
      const res = await api.get(`/organizations/${orgId}/departments`);
      setDepartments(res.data?.data || []);
    } catch {
      // ignore
    }
  };

  const fetchStaff = async () => {
    if (!orgId || isLabTech || isRadTech) return;
    try {
      const res = await api.get(`/organizations/${orgId}/staff`);
      setStaffList(res.data?.data || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (orgId) {
      fetchDepartments();
      fetchStaff();
    }
  }, [orgId]);

  const handleAddDepartment = async (e) => {
    e.preventDefault();
    setAddingDept(true);
    try {
      await api.post(`/organizations/${orgId}/departments`, deptForm);
      toast.success(`Department '${deptForm.name}' added successfully!`);
      setDeptForm({ name: '', description: '' });
      fetchDepartments();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to create department.');
    } finally {
      setAddingDept(false);
    }
  };

  const handleOnboardStaff = async (e) => {
    e.preventDefault();
    setAddingStaff(true);
    try {
      await api.post(`/organizations/${orgId}/staff`, {
        ...staffForm,
        departmentId: staffForm.departmentId || null,
      });
      toast.success(`Staff member '${staffForm.firstName} ${staffForm.lastName}' onboarded!`);
      setStaffForm({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        phone: '',
        role: 'DOCTOR',
        departmentId: '',
        designation: '',
        specialization: '',
        licenseNo: '',
      });
      fetchStaff();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to onboard staff.');
    } finally {
      setAddingStaff(false);
    }
  };

  const handleDupCheck = async (e) => {
    e.preventDefault();
    setChecking(true);
    setDupResult(null);
    try {
      const res = await api.post('/patients/detect-duplicate', dupCheckForm);
      setDupResult(res.data?.data);
      if (res.data?.data?.duplicateDetected) {
        toast.warn('Potential duplicate identity found!');
      } else {
        toast.success('No duplicate detected. Safe to register.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Duplicate check failed.');
    } finally {
      setChecking(false);
    }
  };

  const handleUploadLab = async (e) => {
    e.preventDefault();
    setUploadingLab(true);
    try {
      const fd = new FormData();
      Object.entries(labForm).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      const validObs = labObs.filter((o) => o.parameter && o.value);
      if (validObs.length > 0) {
        fd.append('observations', JSON.stringify(validObs));
      }
      if (labFile) {
        fd.append('file', labFile);
      }

      await api.post('/laboratory', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`Lab report '${labForm.testName}' uploaded to patient MediVault!`);
      setLabFile(null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload lab report.');
    } finally {
      setUploadingLab(false);
    }
  };

  const handleUploadRad = async (e) => {
    e.preventDefault();
    setUploadingRad(true);
    try {
      const fd = new FormData();
      Object.entries(radForm).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      if (radFile) {
        fd.append('file', radFile);
      }

      await api.post('/imaging', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`Radiology report '${radForm.studyName}' uploaded to patient MediVault!`);
      setRadFile(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to upload radiology report.'));
    } finally {
      setUploadingRad(false);
    }
  };

  const handleUploadDoc = async (e) => {
    e.preventDefault();
    if (!docFile) {
      toast.warn('Please attach a PDF or image document to upload.');
      return;
    }
    setUploadingDoc(true);
    try {
      const fd = new FormData();
      Object.entries(docForm).forEach(([k, v]) => {
        if (v) fd.append(k, v);
      });
      fd.append('file', docFile);

      await api.post('/documents', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success(`Document '${docForm.title}' uploaded to patient MediVault!`);
      setDocForm((prev) => ({ ...prev, title: '', description: '' }));
      setDocFile(null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Failed to upload medical document.'));
    } finally {
      setUploadingDoc(false);
    }
  };

  return (
    <div className="dashboard">
      <div className="container">
        {/* Header */}
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>Hospital & Diagnostic Portal</h1>
            <p>
              Facility Operations for <strong>{org?.name || 'Verified Healthcare Facility'}</strong> ({user?.role?.replace('_', ' ')})
            </p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${activeTab === 'overview' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('overview')}
            >
              Intake & Overview
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'diagnostics' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('diagnostics')}
            >
              Lab & Radiology Uploads
            </button>
            {user?.role === 'HOSPITAL_ADMIN' && (
              <>
                <button
                  className={`btn btn-sm ${activeTab === 'departments' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setActiveTab('departments')}
                >
                  Departments ({departments.length})
                </button>
                <button
                  className={`btn btn-sm ${activeTab === 'staff' ? 'btn-primary' : 'btn-outline'}`}
                  onClick={() => setActiveTab('staff')}
                >
                  Medical Staff ({staffList.length})
                </button>
              </>
            )}
          </div>
        </div>

        {/* Shared Patient QR Scanner for All Staff & Diagnostic Uploads */}
        {(activeTab === 'overview' || activeTab === 'diagnostics') && (
          <>
            <DoctorQrScanner
              scannerId="medivault-hospital-qr-reader"
              subtitle="Scan the patient's permanent MediVault QR code to auto-fill their Health ID into all report & document upload forms (no typing required)."
              onPatientScanned={(patient) => handlePatientIdentified(patient)}
            />
            {selectedPatient && (
              <div
                className="card"
                style={{
                  marginBottom: '20px',
                  background: '#f0fdf4',
                  border: '1.5px solid var(--secondary)',
                  padding: '14px 18px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <FaCheckCircle style={{ color: 'var(--secondary)' }} />
                  <strong>
                    Active Patient for Upload: {selectedPatient.user?.firstName} {selectedPatient.user?.lastName}
                  </strong>
                  <span className="badge badge-info" style={{ fontFamily: 'monospace' }}>
                    {selectedPatient.healthId}
                  </span>
                  <span style={{ fontSize: '0.84rem', color: '#166534' }}>
                    Health ID auto-filled in upload forms below.
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  onClick={() => setSelectedPatient(null)}
                >
                  Clear Selection
                </button>
              </div>
            )}
          </>
        )}

        {/* Tab 1: Overview & Intake */}
        {activeTab === 'overview' && (
          <>
            <div className="dashboard-grid" style={{ marginBottom: '24px' }}>
              <div className="card dashboard-card">
                <h3>Facility Status</h3>
                <span className="badge badge-success" style={{ fontSize: '0.9rem', marginTop: '6px' }}>
                  <FaShieldAlt /> {org?.isVerified ? 'Verified Provider' : 'Pending Verification'}
                </span>
                <p className="card-desc" style={{ marginTop: '6px' }}>Reg: {org?.registrationNo}</p>
              </div>
              <div className="card dashboard-card">
                <h3>Medical Staff</h3>
                <p className="stat-number">{staffList.length}</p>
                <p className="card-desc">Doctors, Lab, Radiology Professionals</p>
              </div>
              <div className="card dashboard-card">
                <h3>Active Departments</h3>
                <p className="stat-number">{departments.length}</p>
                <p className="card-desc">Clinical & Diagnostic units</p>
              </div>
              <div className="card dashboard-card">
                <h3>Location</h3>
                <p style={{ fontWeight: '700', fontSize: '1.2rem', marginTop: '4px' }}>{org?.city || 'Chennai'}</p>
                <p className="card-desc">{org?.state || 'Tamil Nadu'}</p>
              </div>
            </div>

            <PatientSearch onSelectPatient={handlePatientIdentified} />

            {/* Duplicate Detector */}
            <div className="card" style={{ marginTop: '24px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '16px' }}>
                <FaExclamationTriangle style={{ color: 'var(--warning)', fontSize: '1.5rem' }} />
                <div>
                  <h3>Intake Duplicate Identity Detector</h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                    Verify if a visiting patient already has an existing MediVault Health ID before creating a duplicate record.
                  </p>
                </div>
              </div>

              <form onSubmit={handleDupCheck} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'flex-end' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>First Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="First Name"
                    value={dupCheckForm.firstName}
                    onChange={(e) => setDupCheckForm({ ...dupCheckForm, firstName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Last Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Last Name"
                    value={dupCheckForm.lastName}
                    onChange={(e) => setDupCheckForm({ ...dupCheckForm, lastName: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Date of Birth</label>
                  <input
                    type="date"
                    className="form-control"
                    value={dupCheckForm.dateOfBirth}
                    onChange={(e) => setDupCheckForm({ ...dupCheckForm, dateOfBirth: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Phone (Optional)</label>
                  <input
                    type="tel"
                    className="form-control"
                    placeholder="+91..."
                    value={dupCheckForm.phone}
                    onChange={(e) => setDupCheckForm({ ...dupCheckForm, phone: e.target.value })}
                  />
                </div>
                <div>
                  <button type="submit" className="btn btn-secondary" style={{ width: '100%', height: '42px' }} disabled={checking}>
                    {checking ? 'Analyzing...' : 'Check Duplicates'}
                  </button>
                </div>
              </form>

              {dupResult && (
                <div style={{ marginTop: '20px', padding: '16px', borderRadius: 'var(--radius-sm)', background: dupResult.duplicateDetected ? '#fef2f2' : '#f0fdf4', border: `1.5px solid ${dupResult.duplicateDetected ? 'var(--danger)' : 'var(--secondary)'}` }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span className={`badge ${dupResult.duplicateDetected ? 'badge-danger' : 'badge-success'}`}>
                      Risk Level: {dupResult.riskLevel}
                    </span>
                    <strong>{dupResult.recommendation}</strong>
                  </div>
                  {dupResult.matches.map((m, idx) => (
                    <div key={idx} style={{ marginTop: '10px', fontSize: '0.88rem', color: '#7f1d1d' }}>
                      ⚠️ Match {idx + 1}: {m.reason} — <strong>Existing Health ID: {m.existingPatient.healthId}</strong> ({m.existingPatient.name})
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Tab 2: Diagnostic & Lab Uploads */}
        {activeTab === 'diagnostics' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '24px' }}>
            {/* Lab Report Upload Card */}
            {(!isRadTech) && (
              <div className="card">
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary)' }}>
                  <FaFlask /> Upload Laboratory Test Report
                </h3>
                <form onSubmit={handleUploadLab}>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Patient Health ID *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="MV-XXXX-XXXX"
                        value={labForm.patientHealthId}
                        onChange={(e) => setLabForm({ ...labForm, patientHealthId: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Category *</label>
                      <select
                        className="form-control"
                        value={labForm.category}
                        onChange={(e) => setLabForm({ ...labForm, category: e.target.value })}
                      >
                        <option value="Hematology">Hematology (CBC)</option>
                        <option value="Biochemistry">Biochemistry (Blood Sugar, HbA1c, LFT, KFT)</option>
                        <option value="Lipid Profile">Lipid Profile</option>
                        <option value="Thyroid Profile">Thyroid Profile</option>
                        <option value="Urine Test">Urine / Stool Analysis</option>
                        <option value="Microbiology">Microbiology & Culture</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Test Name *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={labForm.testName}
                        onChange={(e) => setLabForm({ ...labForm, testName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Test Date *</label>
                      <input
                        type="date"
                        className="form-control"
                        value={labForm.testDate}
                        onChange={(e) => setLabForm({ ...labForm, testDate: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Performing Professional *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={labForm.performedBy}
                        onChange={(e) => setLabForm({ ...labForm, performedBy: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Verifying Pathologist</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Dr. Meena (MD Path)"
                        value={labForm.verifiedBy}
                        onChange={(e) => setLabForm({ ...labForm, verifiedBy: e.target.value })}
                      />
                    </div>
                  </div>

                  {/* Structured Lab Observations */}
                  <div style={{ marginBottom: '16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <label style={{ fontWeight: '600', fontSize: '0.9rem' }}>Structured Test Observations</label>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setLabObs([...labObs, { parameter: '', value: '', unit: '', referenceRange: '', isAbnormal: false }])}
                      >
                        + Row
                      </button>
                    </div>
                    {labObs.map((obs, idx) => (
                      <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 0.8fr 1.2fr auto', gap: '6px', marginBottom: '8px', alignItems: 'center' }}>
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Parameter"
                          value={obs.parameter}
                          onChange={(e) => {
                            const next = [...labObs];
                            next[idx].parameter = e.target.value;
                            setLabObs(next);
                          }}
                        />
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Value"
                          value={obs.value}
                          onChange={(e) => {
                            const next = [...labObs];
                            next[idx].value = e.target.value;
                            setLabObs(next);
                          }}
                        />
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Unit"
                          value={obs.unit}
                          onChange={(e) => {
                            const next = [...labObs];
                            next[idx].unit = e.target.value;
                            setLabObs(next);
                          }}
                        />
                        <input
                          type="text"
                          className="form-control"
                          placeholder="Ref Range"
                          value={obs.referenceRange}
                          onChange={(e) => {
                            const next = [...labObs];
                            next[idx].referenceRange = e.target.value;
                            setLabObs(next);
                          }}
                        />
                        <label style={{ fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <input
                            type="checkbox"
                            checked={obs.isAbnormal}
                            onChange={(e) => {
                              const next = [...labObs];
                              next[idx].isAbnormal = e.target.checked;
                              setLabObs(next);
                            }}
                          />
                          Abnormal
                        </label>
                      </div>
                    ))}
                  </div>

                  <div className="form-group">
                    <label>Attach Original Report (PDF / Image)</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="form-control"
                      onChange={(e) => setLabFile(e.target.files[0])}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={uploadingLab}>
                    <FaUpload /> {uploadingLab ? 'Uploading Lab Report...' : 'Submit Finalized Lab Report'}
                  </button>
                </form>
              </div>
            )}

            {/* Radiology Report Upload Card */}
            {(!isLabTech) && (
              <div className="card">
                <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--secondary-dark)' }}>
                  <FaXRay /> Upload Radiology & Imaging Report
                </h3>
                <form onSubmit={handleUploadRad}>
                  <div className="form-row">
                    <div className="form-group">
                      <label>Patient Health ID *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="MV-XXXX-XXXX"
                        value={radForm.patientHealthId}
                        onChange={(e) => setRadForm({ ...radForm, patientHealthId: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Modality / Category *</label>
                      <select
                        className="form-control"
                        value={radForm.category}
                        onChange={(e) => setRadForm({ ...radForm, category: e.target.value })}
                      >
                        <option value="MRI">MRI</option>
                        <option value="CT Scan">CT Scan</option>
                        <option value="X-ray">Digital X-Ray</option>
                        <option value="Ultrasound">Ultrasound</option>
                        <option value="PET Scan">PET Scan</option>
                        <option value="Mammography">Mammography</option>
                      </select>
                    </div>
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Study Name *</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Chest PA View / Brain MRI"
                        value={radForm.studyName}
                        onChange={(e) => setRadForm({ ...radForm, studyName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Study Date *</label>
                      <input
                        type="date"
                        className="form-control"
                        value={radForm.studyDate}
                        onChange={(e) => setRadForm({ ...radForm, studyDate: e.target.value })}
                        required
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Radiology Findings</label>
                    <textarea
                      className="form-control"
                      rows={2}
                      placeholder="Detailed imaging observations..."
                      value={radForm.findings}
                      onChange={(e) => setRadForm({ ...radForm, findings: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Radiologist Impression</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Summary impression..."
                      value={radForm.impression}
                      onChange={(e) => setRadForm({ ...radForm, impression: e.target.value })}
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>Performing Technician *</label>
                      <input
                        type="text"
                        className="form-control"
                        value={radForm.performedBy}
                        onChange={(e) => setRadForm({ ...radForm, performedBy: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label>Reporting Radiologist</label>
                      <input
                        type="text"
                        className="form-control"
                        placeholder="e.g. Dr. Arvind (MD Rad)"
                        value={radForm.reportedBy}
                        onChange={(e) => setRadForm({ ...radForm, reportedBy: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>Attach Scan Image / PDF Report</label>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      className="form-control"
                      onChange={(e) => setRadFile(e.target.files[0])}
                    />
                  </div>

                  <button type="submit" className="btn btn-secondary" style={{ width: '100%' }} disabled={uploadingRad}>
                    <FaUpload /> {uploadingRad ? 'Uploading Imaging Report...' : 'Submit Finalized Radiology Report'}
                  </button>
                </form>
              </div>
            )}

            {/* General Medical Document Upload Card */}
            <div className="card">
              <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', color: '#334155' }}>
                <FaFilePdf /> Upload General Medical Document
              </h3>
              <form onSubmit={handleUploadDoc}>
                <div className="form-row">
                  <div className="form-group">
                    <label>Patient Health ID *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="Scan QR above or enter MV-XXXX-XXXX"
                      value={docForm.patientHealthId}
                      onChange={(e) => setDocForm({ ...docForm, patientHealthId: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Document Category *</label>
                    <select
                      className="form-control"
                      value={docForm.category}
                      onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}
                    >
                      <option value="Discharge Summary">Discharge Summary</option>
                      <option value="ECG">ECG Report</option>
                      <option value="EEG">EEG Report</option>
                      <option value="Surgery Report">Surgery / Procedure Report</option>
                      <option value="Vaccination">Vaccination Certificate</option>
                      <option value="Referral">Specialist Referral</option>
                      <option value="Other">Other Clinical Document</option>
                    </select>
                  </div>
                </div>

                <div className="form-group">
                  <label>Document Title *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Cardiology Discharge Summary"
                    value={docForm.title}
                    onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Notes / Description</label>
                  <textarea
                    className="form-control"
                    rows={2}
                    placeholder="Optional clinical context..."
                    value={docForm.description}
                    onChange={(e) => setDocForm({ ...docForm, description: e.target.value })}
                  />
                </div>

                <div className="form-group">
                  <label>Attach Medical File (PDF / Image) *</label>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    className="form-control"
                    onChange={(e) => setDocFile(e.target.files[0])}
                    required
                  />
                </div>

                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={uploadingDoc}>
                  <FaUpload /> {uploadingDoc ? 'Uploading Document...' : 'Upload Medical Document'}
                </button>
              </form>
            </div>
          </div>
        )}

        {/* Tab 3: Departments */}
        {activeTab === 'departments' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '24px' }}>
            <div className="card">
              <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FaPlus /> Add Medical Department
              </h3>
              <form onSubmit={handleAddDepartment}>
                <div className="form-group">
                  <label>Department Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Neurology, Oncology, Orthopaedics"
                    value={deptForm.name}
                    onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Description / Scope</label>
                  <textarea
                    className="form-control"
                    rows={3}
                    value={deptForm.description}
                    onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  />
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={addingDept}>
                  {addingDept ? 'Creating...' : 'Create Department'}
                </button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: '16px' }}>Current Departments ({departments.length})</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {departments.map((d) => (
                  <div key={d.id} style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--bg)' }}>
                    <h4 style={{ color: 'var(--primary)' }}>{d.name}</h4>
                    <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      {d.description || 'General clinical department'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: Staff */}
        {activeTab === 'staff' && (
          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.8fr', gap: '24px' }}>
            <div className="card">
              <h3 style={{ marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <FaUserPlus /> Onboard Healthcare Professional
              </h3>
              <form onSubmit={handleOnboardStaff}>
                <div className="form-row">
                  <div className="form-group">
                    <label>First Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={staffForm.firstName}
                      onChange={(e) => setStaffForm({ ...staffForm, firstName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Last Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      value={staffForm.lastName}
                      onChange={(e) => setStaffForm({ ...staffForm, lastName: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label>Staff Role *</label>
                  <select
                    className="form-control"
                    value={staffForm.role}
                    onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value })}
                    required
                  >
                    <option value="DOCTOR">Doctor / Physician</option>
                    <option value="LAB_PROFESSIONAL">Laboratory Professional</option>
                    <option value="RADIOLOGY_PROFESSIONAL">Radiology Professional</option>
                    <option value="OTHER_PROFESSIONAL">Other Diagnostic Professional</option>
                    <option value="HOSPITAL_ADMIN">Hospital Administrator</option>
                  </select>
                </div>
                <div className="form-group">
                  <label>Assigned Department</label>
                  <select
                    className="form-control"
                    value={staffForm.departmentId}
                    onChange={(e) => setStaffForm({ ...staffForm, departmentId: e.target.value })}
                  >
                    <option value="">Select Department (Optional)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Designation / Job Title *</label>
                  <input
                    type="text"
                    className="form-control"
                    value={staffForm.designation}
                    onChange={(e) => setStaffForm({ ...staffForm, designation: e.target.value })}
                    required
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Specialization</label>
                    <input
                      type="text"
                      className="form-control"
                      value={staffForm.specialization}
                      onChange={(e) => setStaffForm({ ...staffForm, specialization: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label>License No.</label>
                    <input
                      type="text"
                      className="form-control"
                      value={staffForm.licenseNo}
                      onChange={(e) => setStaffForm({ ...staffForm, licenseNo: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label>Login Email *</label>
                    <input
                      type="email"
                      className="form-control"
                      value={staffForm.email}
                      onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label>Temporary Password *</label>
                    <input
                      type="password"
                      className="form-control"
                      value={staffForm.password}
                      onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                      required
                      minLength={6}
                    />
                  </div>
                </div>
                <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={addingStaff}>
                  {addingStaff ? 'Onboarding...' : 'Onboard Healthcare Professional'}
                </button>
              </form>
            </div>

            <div className="card">
              <h3 style={{ marginBottom: '16px' }}>Current Staff Roster ({staffList.length})</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {staffList.map((m) => (
                  <div key={m.id} style={{ padding: '14px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: 'var(--white)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <h4 style={{ color: 'var(--text-primary)' }}>
                        {m.user?.firstName} {m.user?.lastName}
                      </h4>
                      <span className="badge badge-info">{m.user?.role.replace('_', ' ')}</span>
                    </div>
                    <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      <strong>{m.designation}</strong> — {m.department?.name || 'General Facility'}
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                      Email: {m.user?.email} | License: {m.licenseNo || 'Verified'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default HospitalDashboard;
