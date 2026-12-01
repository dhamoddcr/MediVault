import { useState, useEffect } from 'react';
import api from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaShieldAlt,
  FaHospital,
  FaCheckCircle,
  FaTimesCircle,
  FaUsers,
  FaHistory,
  FaFileMedical,
} from 'react-icons/fa';

function AdminDashboard() {
  const [activeTab, setActiveTab] = useState('organizations'); // 'organizations' | 'users' | 'audit'
  const [stats, setStats] = useState(null);
  const [organizations, setOrganizations] = useState([]);
  const [users, setUsers] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  const [filterType, setFilterType] = useState('');
  const [filterVerified, setFilterVerified] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('');

  const fetchStats = async () => {
    try {
      const res = await api.get('/admin/stats');
      setStats(res.data?.data || null);
    } catch {
      // ignore
    }
  };

  const fetchOrganizations = async () => {
    try {
      setLoading(true);
      let url = '/organizations?';
      if (filterType) url += `type=${filterType}&`;
      if (filterVerified !== '') url += `isVerified=${filterVerified}&`;
      const res = await api.get(url);
      setOrganizations(res.data?.data || []);
    } catch {
      toast.error('Failed to load organizations.');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const url = userRoleFilter ? `/admin/users?role=${userRoleFilter}` : '/admin/users';
      const res = await api.get(url);
      setUsers(res.data?.data || []);
    } catch {
      toast.error('Failed to load users.');
    } finally {
      setLoading(false);
    }
  };

  const fetchAudit = async () => {
    try {
      setLoading(true);
      const url = auditActionFilter ? `/audit?action=${auditActionFilter}` : '/audit';
      const res = await api.get(url);
      setAuditLogs(res.data?.data || []);
    } catch {
      toast.error('Failed to load audit records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, []);

  useEffect(() => {
    if (activeTab === 'organizations') fetchOrganizations();
    if (activeTab === 'users') fetchUsers();
    if (activeTab === 'audit') fetchAudit();
  }, [activeTab, filterType, filterVerified, userRoleFilter, auditActionFilter]);

  const handleVerify = async (orgId, currentStatus, orgName) => {
    try {
      const newStatus = !currentStatus;
      await api.patch(`/organizations/${orgId}/verify`, { isVerified: newStatus });
      toast.success(
        newStatus
          ? `Facility '${orgName}' verified and approved!`
          : `Facility '${orgName}' verification revoked.`
      );
      fetchOrganizations();
      fetchStats();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Verification update failed.');
    }
  };

  const handleToggleUser = async (userId) => {
    try {
      const res = await api.patch(`/admin/users/${userId}/toggle-status`);
      toast.success(res.data?.message || 'User status updated');
      fetchUsers();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update user.');
    }
  };

  return (
    <div className="dashboard">
      <div className="container">
        {/* Header */}
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h1>Super Administrator Control Center</h1>
            <p>Platform monitoring, healthcare provider verification, user management & audit records</p>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${activeTab === 'organizations' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('organizations')}
            >
              <FaHospital /> Facilities ({stats?.totalOrganizations ?? organizations.length})
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'users' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('users')}
            >
              <FaUsers /> Users ({stats?.totalUsers ?? '—'})
            </button>
            <button
              className={`btn btn-sm ${activeTab === 'audit' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setActiveTab('audit')}
            >
              <FaHistory /> Audit & Security
            </button>
          </div>
        </div>

        {/* Overview Metrics */}
        <div className="dashboard-grid" style={{ marginBottom: '28px' }}>
          <div className="card dashboard-card">
            <div className="card-stat-icon icon-visits">
              <FaHospital />
            </div>
            <h3>Healthcare Facilities</h3>
            <p className="stat-number">{stats?.totalOrganizations ?? organizations.length}</p>
            <p className="card-desc">
              {stats?.verifiedOrganizations ?? 0} Verified • {stats?.pendingOrganizations ?? 0} Pending
            </p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-records">
              <FaUsers />
            </div>
            <h3>Platform Users</h3>
            <p className="stat-number">{stats?.totalUsers ?? 0}</p>
            <p className="card-desc">{stats?.totalPatients ?? 0} Registered Patients</p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-prescriptions">
              <FaFileMedical />
            </div>
            <h3>Clinical Activity</h3>
            <p className="stat-number">{(stats?.totalEncounters ?? 0) + (stats?.totalLabReports ?? 0) + (stats?.totalImagingReports ?? 0)}</p>
            <p className="card-desc">
              {stats?.totalEncounters ?? 0} Visits • {stats?.totalLabReports ?? 0} Labs • {stats?.totalImagingReports ?? 0} Scans
            </p>
          </div>

          <div className="card dashboard-card">
            <div className="card-stat-icon icon-health">
              <FaShieldAlt />
            </div>
            <h3>Security & Consents</h3>
            <p className="stat-number">{stats?.activeConsents ?? 0}</p>
            <p className="card-desc">
              Active Consents • {stats?.emergencyAccessCount ?? 0} Break-Glass Event(s)
            </p>
          </div>
        </div>

        {/* Tab 1: Organization Verification */}
        {activeTab === 'organizations' && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3>Healthcare Provider Verification Registry</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Review and verify hospitals, diagnostic labs, and clinics before granting trusted access.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <select className="form-control" style={{ width: 'auto' }} value={filterVerified} onChange={(e) => setFilterVerified(e.target.value)}>
                  <option value="">All Verification States</option>
                  <option value="true">Verified Only</option>
                  <option value="false">Pending Verification</option>
                </select>
                <select className="form-control" style={{ width: 'auto' }} value={filterType} onChange={(e) => setFilterType(e.target.value)}>
                  <option value="">All Facility Types</option>
                  <option value="MULTISPECIALITY_HOSPITAL">Multispeciality Hospital</option>
                  <option value="PRIVATE_HOSPITAL">Private Hospital</option>
                  <option value="GOVERNMENT_HOSPITAL">Government Hospital</option>
                  <option value="DIAGNOSTIC_LAB">Diagnostic Lab</option>
                  <option value="RADIOLOGY_CENTRE">Radiology Centre</option>
                  <option value="CLINIC">Clinic</option>
                </select>
              </div>
            </div>

            {loading ? (
              <div style={{ padding: '30px', textAlign: 'center' }}>Loading facilities...</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.92rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                      <th style={{ padding: '12px 14px' }}>Facility Name</th>
                      <th style={{ padding: '12px 14px' }}>Type</th>
                      <th style={{ padding: '12px 14px' }}>Registration</th>
                      <th style={{ padding: '12px 14px' }}>Location</th>
                      <th style={{ padding: '12px 14px' }}>Status</th>
                      <th style={{ padding: '12px 14px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {organizations.map((org) => (
                      <tr key={org.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '14px', fontWeight: '700' }}>
                          <div>{org.name}</div>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{org.email}</div>
                        </td>
                        <td style={{ padding: '14px' }}>
                          <span className="badge badge-info">{org.type.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={{ padding: '14px', fontFamily: 'monospace' }}>{org.registrationNo}</td>
                        <td style={{ padding: '14px' }}>{org.city}, {org.state}</td>
                        <td style={{ padding: '14px' }}>
                          {org.isVerified ? (
                            <span className="badge badge-success"><FaCheckCircle /> Verified</span>
                          ) : (
                            <span className="badge badge-warning"><FaTimesCircle /> Pending Review</span>
                          )}
                        </td>
                        <td style={{ padding: '14px' }}>
                          <button
                            className={`btn btn-sm ${org.isVerified ? 'btn-outline' : 'btn-primary'}`}
                            onClick={() => handleVerify(org.id, org.isVerified, org.name)}
                          >
                            {org.isVerified ? 'Revoke Approval' : 'Verify & Approve'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: User Management */}
        {activeTab === 'users' && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3>Platform User Management</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Monitor registered patients, doctors, diagnostic staff, and administrators.
                </p>
              </div>
              <select className="form-control" style={{ width: 'auto' }} value={userRoleFilter} onChange={(e) => setUserRoleFilter(e.target.value)}>
                <option value="">All Roles</option>
                <option value="PATIENT">Patients</option>
                <option value="DOCTOR">Doctors</option>
                <option value="HOSPITAL_ADMIN">Hospital Admins</option>
                <option value="LAB_PROFESSIONAL">Lab Professionals</option>
                <option value="RADIOLOGY_PROFESSIONAL">Radiology Professionals</option>
                <option value="SUPER_ADMIN">Super Admins</option>
              </select>
            </div>

            {loading ? (
              <div style={{ padding: '30px', textAlign: 'center' }}>Loading users...</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                      <th style={{ padding: '12px' }}>Name & Email</th>
                      <th style={{ padding: '12px' }}>Role</th>
                      <th style={{ padding: '12px' }}>Health ID / Facility</th>
                      <th style={{ padding: '12px' }}>Status</th>
                      <th style={{ padding: '12px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '12px' }}>
                          <strong>{u.firstName} {u.lastName}</strong>
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{u.email}</div>
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span className="badge badge-info">{u.role.replace(/_/g, ' ')}</span>
                        </td>
                        <td style={{ padding: '12px', fontSize: '0.85rem' }}>
                          {u.patient?.healthId
                            ? <span style={{ fontFamily: 'monospace', fontWeight: '700' }}>{u.patient.healthId}</span>
                            : u.organizationMembers?.[0]?.organization?.name || 'Platform Admin'}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`}>
                            {u.isActive ? 'Active' : 'Deactivated'}
                          </span>
                        </td>
                        <td style={{ padding: '12px' }}>
                          {u.role !== 'SUPER_ADMIN' && (
                            <button
                              className={`btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-secondary'}`}
                              onClick={() => handleToggleUser(u.id)}
                            >
                              {u.isActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Security & Audit Records */}
        {activeTab === 'audit' && (
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
              <div>
                <h3>Security Monitoring & Audit Records</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                  Immutable log of logins, failed attempts, consent changes, and emergency break-glass events.
                </p>
              </div>
              <select className="form-control" style={{ width: 'auto' }} value={auditActionFilter} onChange={(e) => setAuditActionFilter(e.target.value)}>
                <option value="">All Actions</option>
                <option value="EMERGENCY_ACCESS_GRANTED">Emergency Break-Glass Access</option>
                <option value="LOGIN_FAILED">Failed Logins</option>
                <option value="ORGANIZATION_VERIFIED">Organization Verifications</option>
                <option value="CONSENT_APPROVED">Consent Approvals</option>
                <option value="CONSENT_REVOKED">Consent Revocations</option>
                <option value="MEDICAL_HISTORY_VIEWED">Medical History Views</option>
              </select>
            </div>

            {loading ? (
              <div style={{ padding: '30px', textAlign: 'center' }}>Loading audit logs...</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid var(--border)', background: 'var(--bg)' }}>
                      <th style={{ padding: '10px' }}>Timestamp</th>
                      <th style={{ padding: '10px' }}>Action</th>
                      <th style={{ padding: '10px' }}>Actor</th>
                      <th style={{ padding: '10px' }}>Resource</th>
                      <th style={{ padding: '10px' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((ev) => (
                      <tr key={ev.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>{new Date(ev.createdAt).toLocaleString()}</td>
                        <td style={{ padding: '10px' }}>
                          <span className={`badge ${ev.action.includes('EMERGENCY') || ev.action.includes('FAILED') ? 'badge-danger' : 'badge-info'}`}>
                            {ev.action}
                          </span>
                        </td>
                        <td style={{ padding: '10px' }}>
                          {ev.user ? `${ev.user.firstName} ${ev.user.lastName} (${ev.user.role})` : 'System'}
                        </td>
                        <td style={{ padding: '10px', fontFamily: 'monospace' }}>{ev.resource}</td>
                        <td style={{ padding: '10px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                          {ev.details ? JSON.stringify(ev.details) : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default AdminDashboard;
