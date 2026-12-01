import { useState } from 'react';
import api from '../../services/api';
import { toast } from 'react-toastify';
import { FaSearch, FaIdCard, FaCheckCircle, FaExclamationTriangle, FaUserCheck, FaQrcode } from 'react-icons/fa';
import './PatientSearch.css';

function PatientSearch({ onSelectPatient }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [verifiedInfo, setVerifiedInfo] = useState(null);
  const [duplicateCheckData, setDuplicateCheckData] = useState(null);

  const handleSearch = async (e) => {
    e.preventDefault();
    if (query.trim().length < 2) {
      toast.warn('Please enter at least 2 characters to search.');
      return;
    }

    setLoading(true);
    setResults([]);
    setSelectedPatient(null);
    setVerifiedInfo(null);

    try {
      const res = await api.get(`/patients/search?q=${encodeURIComponent(query.trim())}`);
      setResults(res.data?.data || []);
      if (res.data?.data?.length === 0) {
        toast.info('No patients found matching your query.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Patient search failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyHealthId = async (healthId) => {
    try {
      const res = await api.get(`/patients/verify/${healthId}`);
      setVerifiedInfo(res.data?.data);
      toast.success(`Health ID ${healthId} verified successfully!`);
    } catch (err) {
      toast.error('Health ID verification failed.');
    }
  };

  const handleSelect = (patient) => {
    setSelectedPatient(patient);
    handleVerifyHealthId(patient.healthId);
    if (onSelectPatient) {
      onSelectPatient(patient);
    }
  };

  return (
    <div className="patient-search-container">
      <div className="search-box-card card">
        <div className="search-header">
          <FaSearch className="search-icon" />
          <div>
            <h3>Search & Verify Patient Identity</h3>
            <p>Look up by permanent Health ID (e.g. MV-XXXX-XXXX), mobile number, email, or patient name.</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="search-form-row">
          <input
            type="text"
            className="form-control search-input"
            placeholder="Enter Health ID, Phone, Email, or Name..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Search Patient'}
          </button>
        </form>
      </div>

      {/* Results List */}
      {results.length > 0 && (
        <div className="search-results-list">
          <h4>Matching Patients ({results.length})</h4>
          <div className="results-grid">
            {results.map((p) => (
              <div
                key={p.id}
                className={`card patient-result-card ${
                  selectedPatient?.id === p.id ? 'selected-card' : ''
                }`}
                onClick={() => handleSelect(p)}
              >
                <div className="result-card-top">
                  <span className="health-id-pill">
                    <FaIdCard /> {p.healthId}
                  </span>
                  <span className="badge badge-success">Verified</span>
                </div>
                <h5>
                  {p.user.firstName} {p.user.lastName}
                </h5>
                <div className="result-meta">
                  <span>
                    <strong>Gender:</strong> {p.gender}
                  </span>
                  <span>
                    <strong>Blood:</strong> {p.bloodGroup || 'N/A'}
                  </span>
                  <span>
                    <strong>Location:</strong> {p.city || 'Registered'}
                  </span>
                </div>
                <div className="result-contact">
                  <span>📞 {p.user.phone || 'No phone'}</span>
                  <span>✉️ {p.user.email}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline"
                  style={{ marginTop: '10px', width: '100%' }}
                >
                  <FaUserCheck /> Select Patient
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Verified Patient Detail Banner */}
      {verifiedInfo && (
        <div className="verified-patient-banner card">
          <div className="verified-header">
            <FaCheckCircle className="verified-check-icon" />
            <div>
              <span className="badge badge-success">Identity Cryptographically Verified</span>
              <h3>{verifiedInfo.patientName}</h3>
              <div className="verified-health-id">{verifiedInfo.healthId}</div>
            </div>
          </div>
          <p className="verified-note">
            {verifiedInfo.message}
          </p>
          <div className="verified-demographics">
            <span><strong>Gender:</strong> {verifiedInfo.gender}</span>
            <span><strong>Blood Group:</strong> {verifiedInfo.bloodGroup}</span>
            <span><strong>Registered City:</strong> {verifiedInfo.city}, {verifiedInfo.state}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default PatientSearch;
