import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../services/api';
import { toast } from 'react-toastify';
import MedicalTimeline from '../../components/medicalrecord/MedicalTimeline';
import PatientConsentManager from '../../components/consent/PatientConsentManager';
import PatientNotifications from '../../components/notification/PatientNotifications';
import AiHealthAssistant from '../../components/assistant/AiHealthAssistant';
import {
  FaIdCard,
  FaQrcode,
  FaHeartbeat,
  FaFileMedical,
  FaHospital,
  FaPills,
  FaEdit,
  FaPrint,
  FaSave,
  FaTimes,
  FaSyncAlt,
  FaBan,
} from 'react-icons/fa';
import './Dashboard.css';

function PatientDashboard() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(user);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState({ totalRecords: 0, encounters: 0, prescriptions: 0 });
  const [patientReports, setPatientReports] = useState([]);
  const [consentStats, setConsentStats] = useState({ activeCount: 0, pendingCount: 0 });
  const [qrTokenInfo, setQrTokenInfo] = useState(null);
  const [qrTtlMinutes, setQrTtlMinutes] = useState(1440);
  const [qrLoading, setQrLoading] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    phone: '',
    bloodGroup: '',
    city: '',
    state: '',
    address: '',
    emergencyName: '',
    emergencyPhone: '',
  });

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await api.get('/patients/profile');
      if (res.data?.data) {
        const p = res.data.data;
        setProfile({
          ...p.user,
          patient: p,
        });
        setEditForm({
          phone: p.user?.phone || '',
          bloodGroup: p.bloodGroup || 'O+',
          city: p.city || '',
          state: p.state || '',
          address: p.address || '',
          emergencyName: p.emergencyName || '',
          emergencyPhone: p.emergencyPhone || '',
        });
      }
    } catch (err) {
      console.error('Failed to load profile:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchQrToken = async () => {
    try {
      const res = await api.get('/patients/qr-token');
      setQrTokenInfo(res.data?.data || null);
    } catch {
      // ignore if unavailable
    }
  };

  useEffect(() => {
    fetchProfile();
    fetchQrToken();
  }, []);

  const handleRotateQr = async () => {
    try {
      setQrLoading(true);
      const res = await api.post('/patients/qr-token/rotate', { expiresInMinutes: Number(qrTtlMinutes) });
      setQrTokenInfo(res.data?.data || null);
      toast.success('Fresh secure QR identity token generated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to rotate QR token.');
    } finally {
      setQrLoading(false);
    }
  };

  const handleRevokeQr = async () => {
    try {
      setQrLoading(true);
      await api.patch('/patients/qr-token/revoke');
      setQrTokenInfo({ status: 'REVOKED', qrCodeData: null });
      toast.info('Active QR token revoked. Doctors can no longer scan the old QR.');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to revoke QR token.');
    } finally {
      setQrLoading(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    try {
      await api.put('/patients/profile', editForm);
      toast.success('Patient profile updated successfully!');
      setIsEditing(false);
      fetchProfile();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update profile.');
    }
  };

  const patient = profile?.patient || user?.patient;

  const handlePrintCard = () => {
    window.print();
  };

  return (
    <div className="dashboard">
      <div className="container">
        {/* Header */}
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>Patient Health Dashboard</h1>
            <p>
              Welcome, <strong>{profile?.firstName} {profile?.lastName}</strong>. Lifetime medical record ID is active.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button className="btn btn-outline btn-sm" onClick={() => setIsEditing(!isEditing)}>
              <FaEdit /> {isEditing ? 'Cancel Edit' : 'Edit Demographics'}
            </button>
            <button className="btn btn-primary btn-sm" onClick={handlePrintCard}>
              <FaPrint /> Print Health Card
            </button>
          </div>
        </div>

        {/* Edit Demographics Form Modal/Section */}
        {isEditing && (
          <div className="card" style={{ marginBottom: '28px', borderLeft: '4px solid var(--primary)' }}>
            <h3 style={{ marginBottom: '16px' }}>Update Profile Demographics</h3>
            <form onSubmit={handleUpdate}>
              <div className="form-row">
                <div className="form-group">
                  <label>Mobile Number</label>
                  <input
                    type="tel"
                    className="form-control"
                    value={editForm.phone}
                    onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Blood Group</label>
                  <select
                    className="form-control"
                    value={editForm.bloodGroup}
                    onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
                  >
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>City / District</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.city}
                    onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>State</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.state}
                    onChange={(e) => setEditForm({ ...editForm, state: e.target.value })}
                  />
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label>Emergency Contact Name</label>
                  <input
                    type="text"
                    className="form-control"
                    value={editForm.emergencyName}
                    onChange={(e) => setEditForm({ ...editForm, emergencyName: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label>Emergency Contact Phone</label>
                  <input
                    type="tel"
                    className="form-control"
                    value={editForm.emergencyPhone}
                    onChange={(e) => setEditForm({ ...editForm, emergencyPhone: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button type="submit" className="btn btn-primary">
                  <FaSave /> Save Changes
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setIsEditing(false)}>
                  <FaTimes /> Cancel
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Health ID & QR Code Hero Card */}
        <div className="health-id-banner">
          <div className="health-id-info">
            <span className="health-id-tag">
              <FaIdCard /> Permanent MediVault Health ID
            </span>
            <div className="health-id-number">
              {patient?.healthId || 'Generating...'}
            </div>
            <p className="health-id-subtext">
              Present this Health ID or QR code at any registered hospital or diagnostic lab.
              Your records stay unified under one identity.
            </p>
            <div className="patient-demographics-row">
              <div className="demo-item">
                <span className="demo-label">Blood Group:</span>
                <span className="demo-val">{patient?.bloodGroup || 'Not Specified'}</span>
              </div>
              <div className="demo-item">
                <span className="demo-label">Gender:</span>
                <span className="demo-val">{patient?.gender || 'N/A'}</span>
              </div>
              <div className="demo-item">
                <span className="demo-label">Location:</span>
                <span className="demo-val">{patient?.city ? `${patient.city}, ${patient.state || ''}` : 'Registered Patient'}</span>
              </div>
              <div className="demo-item">
                <span className="demo-label">Emergency:</span>
                <span className="demo-val">{patient?.emergencyName || 'None'} ({patient?.emergencyPhone || 'N/A'})</span>
              </div>
            </div>
          </div>

          <div className="health-qr-section">
            {qrTokenInfo?.status === 'REVOKED' ? (
              <div className="qr-placeholder" style={{ color: '#b91c1c', borderColor: '#fca5a5', background: '#fef2f2' }}>
                <FaBan size={42} />
                <span style={{ fontSize: '0.75rem', marginTop: '6px', textAlign: 'center' }}>QR Revoked</span>
              </div>
            ) : qrTokenInfo?.qrCodeData || patient?.qrCodeData ? (
              <img
                src={qrTokenInfo?.qrCodeData || patient.qrCodeData}
                alt="MediVault Patient QR Code"
                className="patient-qr-image"
              />
            ) : (
              <div className="qr-placeholder">
                <FaQrcode size={64} />
              </div>
            )}
            <span className="qr-caption">
              {qrTokenInfo?.status === 'ACTIVE'
                ? `Secure Token QR (Exp: ${new Date(qrTokenInfo.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`
                : qrTokenInfo?.status === 'REVOKED'
                ? 'QR Token Revoked'
                : 'Identity Verification QR'}
            </span>
            <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <select
                value={qrTtlMinutes}
                onChange={(e) => setQrTtlMinutes(Number(e.target.value))}
                style={{ fontSize: '0.72rem', padding: '3px 6px', borderRadius: '4px', border: '1px solid rgba(255,255,255,0.4)' }}
                title="QR Token Expiry"
              >
                <option value={15}>15 min</option>
                <option value={60}>1 hour</option>
                <option value={1440}>24 hours</option>
              </select>
              <button
                type="button"
                className="btn btn-sm btn-outline"
                style={{ fontSize: '0.72rem', padding: '4px 8px', background: '#fff' }}
                onClick={handleRotateQr}
                disabled={qrLoading}
              >
                <FaSyncAlt /> New QR
              </button>
              {qrTokenInfo?.status !== 'REVOKED' && (
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                  onClick={handleRevokeQr}
                  disabled={qrLoading}
                >
                  <FaBan /> Revoke
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Metric Cards */}
        <div className="dashboard-grid">
          <div className="card dashboard-card">
            <div className="card-stat-icon icon-records">
              <FaFileMedical />
            </div>
            <h3>Medical Records</h3>
            <p className="stat-number">{stats.totalRecords}</p>
            <p className="card-desc">Total unified lifetime records</p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-visits">
              <FaHospital />
            </div>
            <h3>Hospital Encounters</h3>
            <p className="stat-number">{stats.encounters}</p>
            <p className="card-desc">Connected healthcare visits</p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-prescriptions">
              <FaPills />
            </div>
            <h3>Digital Prescriptions</h3>
            <p className="stat-number">{stats.prescriptions}</p>
            <p className="card-desc">Active treatments and medicines</p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-health">
              <FaHeartbeat />
            </div>
            <h3>Consent Access</h3>
            <p className="stat-number">{consentStats.activeCount}</p>
            <p className="card-desc">
              {consentStats.pendingCount > 0
                ? `${consentStats.pendingCount} pending request(s)`
                : 'Active hospital sharing permissions'}
            </p>
          </div>
        </div>

        {/* Notifications */}
        <PatientNotifications />

        {/* Consent & Sharing Manager */}
        <PatientConsentManager onConsentCountChange={(c) => setConsentStats(c)} />

        {/* AI Health Guidance Assistant */}
        <AiHealthAssistant reports={patientReports} />

        {/* Live Intelligent Lifetime Timeline */}
        <div style={{ marginTop: '28px' }}>
          <MedicalTimeline
            mode="patient"
            onStatsLoaded={(s) => setStats(s)}
            onTimelineLoaded={(items) =>
              setPatientReports(
                items.filter((i) => i.recordType === 'LAB_REPORT' || i.recordType === 'IMAGING_REPORT')
              )
            }
          />
        </div>
      </div>
    </div>
  );
}

export default PatientDashboard;
