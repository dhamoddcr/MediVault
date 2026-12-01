import { useState, useEffect } from 'react';
import api from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaShieldAlt,
  FaCheckCircle,
  FaTimesCircle,
  FaBan,
  FaHistory,
  FaHospital,
  FaClock,
} from 'react-icons/fa';

function PatientConsentManager({ onConsentCountChange }) {
  const [activeTab, setActiveTab] = useState('requests'); // 'requests' | 'consents' | 'audit'
  const [requests, setRequests] = useState([]);
  const [consents, setConsents] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchAll = async () => {
    try {
      setLoading(true);
      const [reqRes, conRes, audRes] = await Promise.all([
        api.get('/access-requests/my-requests'),
        api.get('/consents/my-consents'),
        api.get('/consents/access-history'),
      ]);
      const reqList = reqRes.data?.data || [];
      const conList = conRes.data?.data || [];
      setRequests(reqList);
      setConsents(conList);
      setAuditLogs(audRes.data?.data || []);

      if (onConsentCountChange) {
        const activeCount = conList.filter((c) => c.effectiveStatus === 'APPROVED').length;
        const pendingCount = reqList.filter((r) => r.status === 'PENDING').length;
        onConsentCountChange({ activeCount, pendingCount });
      }
    } catch {
      toast.error('Failed to load consent & sharing settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleRespond = async (requestId, action) => {
    try {
      const res = await api.post(`/access-requests/${requestId}/respond`, { action });
      toast.success(res.data?.message || `Request ${action.toLowerCase()}ed!`);
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Action failed.');
    }
  };

  const handleRevoke = async (consentId) => {
    try {
      const res = await api.patch(`/consents/${consentId}/revoke`);
      toast.success(res.data?.message || 'Consent revoked!');
      fetchAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to revoke consent.');
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'PENDING');

  return (
    <div className="card" style={{ marginTop: '28px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px', paddingBottom: '12px', borderBottom: '1px solid var(--border)' }}>
        <div>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FaShieldAlt style={{ color: 'var(--primary)' }} /> Patient Consent & Cross-Hospital Sharing
          </h3>
          <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
            Control which hospitals can view your lifetime records. Approve, reject, or revoke access anytime.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            className={`btn btn-sm ${activeTab === 'requests' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('requests')}
          >
            Access Requests ({pendingRequests.length} Pending)
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'consents' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('consents')}
          >
            Active Consents ({consents.filter((c) => c.effectiveStatus === 'APPROVED').length})
          </button>
          <button
            className={`btn btn-sm ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setActiveTab('audit')}
          >
            <FaHistory /> Access History ({auditLogs.length})
          </button>
        </div>
      </div>

      {loading ? (
        <p style={{ padding: '20px', textAlign: 'center' }}>Loading consent records...</p>
      ) : activeTab === 'requests' ? (
        requests.length === 0 ? (
          <p style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No cross-hospital access requests received yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {requests.map((req) => (
              <div key={req.id} style={{ padding: '16px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', background: req.status === 'PENDING' ? '#fffbeb' : 'var(--bg)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                      <FaHospital style={{ color: 'var(--primary)' }} />
                      <strong>{req.requestingOrg?.name}</strong>
                      <span className="badge badge-info">{req.requestingOrg?.city}</span>
                      <span className={`badge ${req.status === 'APPROVED' ? 'badge-success' : req.status === 'REJECTED' ? 'badge-danger' : 'badge-warning'}`}>
                        {req.status}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      Requested by: <strong>{req.requestedBy ? `${req.requestedBy.firstName} ${req.requestedBy.lastName}` : 'Clinical Staff'}</strong> • Purpose: {req.purpose}
                    </p>
                    <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                      Categories: <strong>{req.categories.join(', ')}</strong> • Valid Until: {req.expiresAt ? new Date(req.expiresAt).toLocaleDateString() : '30 days'}
                    </p>
                  </div>

                  {req.status === 'PENDING' && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button className="btn btn-sm btn-secondary" onClick={() => handleRespond(req.id, 'APPROVE')}>
                        <FaCheckCircle /> Approve
                      </button>
                      <button className="btn btn-sm btn-danger" onClick={() => handleRespond(req.id, 'REJECT')}>
                        <FaTimesCircle /> Reject
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )
      ) : activeTab === 'consents' ? (
        consents.length === 0 ? (
          <p style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            You have not granted cross-hospital consent to any facility yet.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {consents.map((c) => (
              <div key={c.id} style={{ padding: '16px', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong>{c.organization?.name}</strong>
                    <span className={`badge ${c.effectiveStatus === 'APPROVED' ? 'badge-success' : 'badge-danger'}`}>
                      {c.effectiveStatus}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    Purpose: {c.purpose} • Categories: <strong>{c.categories.join(', ')}</strong>
                  </p>
                  <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    <FaClock /> Expires: {c.expiresAt ? new Date(c.expiresAt).toLocaleString() : 'Never'}
                  </p>
                </div>

                {c.effectiveStatus === 'APPROVED' && (
                  <button className="btn btn-sm btn-danger" onClick={() => handleRevoke(c.id)}>
                    <FaBan /> Revoke Access
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      ) : (
        /* Audit History */
        auditLogs.length === 0 ? (
          <p style={{ padding: '24px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No access events recorded yet.
          </p>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                  <th style={{ padding: '10px' }}>Timestamp</th>
                  <th style={{ padding: '10px' }}>Action</th>
                  <th style={{ padding: '10px' }}>User / Actor</th>
                  <th style={{ padding: '10px' }}>Facility</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((ev) => (
                  <tr key={ev.id} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '10px' }}>{new Date(ev.createdAt).toLocaleString()}</td>
                    <td style={{ padding: '10px' }}>
                      <span className={`badge ${ev.action.includes('EMERGENCY') ? 'badge-danger' : 'badge-info'}`}>
                        {ev.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '10px' }}>
                      {ev.user ? `${ev.user.firstName} ${ev.user.lastName} (${ev.user.role})` : 'System'}
                    </td>
                    <td style={{ padding: '10px' }}>
                      {ev.user?.organizationMembers?.[0]?.organization?.name || 'Patient Self'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}
    </div>
  );
}

export default PatientConsentManager;
