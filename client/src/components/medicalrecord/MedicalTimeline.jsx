import { useState, useEffect } from 'react';
import api from '../../services/api';
import { toast } from 'react-toastify';
import {
  FaStethoscope,
  FaNotesMedical,
  FaPills,
  FaFlask,
  FaXRay,
  FaFilePdf,
  FaDownload,
  FaFilter,
  FaChartLine,
  FaHospital,
  FaLock,
  FaRobot,
} from 'react-icons/fa';
import './MedicalTimeline.css';

const RECORD_META = {
  ENCOUNTER: { label: 'Hospital Visit', icon: <FaStethoscope />, color: '#0284c7', bg: '#e0f2fe' },
  DIAGNOSIS: { label: 'Diagnosis', icon: <FaNotesMedical />, color: '#dc2626', bg: '#fee2e2' },
  PRESCRIPTION: { label: 'Prescription', icon: <FaPills />, color: '#16a34a', bg: '#dcfce7' },
  LAB_REPORT: { label: 'Lab Report', icon: <FaFlask />, color: '#7c3aed', bg: '#f3e8ff' },
  IMAGING_REPORT: { label: 'Radiology', icon: <FaXRay />, color: '#d97706', bg: '#fef3c7' },
  DOCUMENT: { label: 'Document', icon: <FaFilePdf />, color: '#475569', bg: '#f1f5f9' },
};

function MedicalTimeline({ mode = 'patient', patientHealthId = null, onStatsLoaded = null, onTimelineLoaded = null }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('timeline'); // 'timeline' | 'compare'

  // Filters
  const [filters, setFilters] = useState({
    category: '',
    hospitalId: '',
    doctor: '',
    startDate: '',
    endDate: '',
  });

  // Lab Comparison state
  const [testQuery, setTestQuery] = useState('');
  const [compareData, setCompareData] = useState(null);
  const [comparing, setComparing] = useState(false);

  // AI Summary state
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingAi, setLoadingAi] = useState(false);

  const fetchTimeline = async () => {
    try {
      setLoading(true);
      const endpoint =
        mode === 'patient'
          ? '/medical-records/my-history'
          : `/medical-records/patient/${patientHealthId}`;

      const params = new URLSearchParams();
      Object.entries(filters).forEach(([k, v]) => {
        if (v) params.append(k, v);
      });

      const res = await api.get(`${endpoint}?${params.toString()}`);
      setData(res.data?.data);
      if (onStatsLoaded && res.data?.data?.stats) {
        onStatsLoaded(res.data.data.stats);
      }
      if (onTimelineLoaded && res.data?.data?.timeline) {
        onTimelineLoaded(res.data.data.timeline);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load medical history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (mode === 'patient' || patientHealthId) {
      fetchTimeline();
    }
  }, [mode, patientHealthId, filters]);

  const handleCompare = async (e) => {
    if (e) e.preventDefault();
    const targetHealthId = patientHealthId || data?.patient?.healthId;
    if (!targetHealthId) return;

    try {
      setComparing(true);
      const res = await api.get(
        `/medical-records/patient/${targetHealthId}/compare?test=${encodeURIComponent(testQuery)}`
      );
      setCompareData(res.data?.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to compare lab reports.');
    } finally {
      setComparing(false);
    }
  };

  const handleDownloadDocument = async (docId, fileName) => {
    try {
      const res = await api.get(`/documents/${docId}/download`, {
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', fileName || 'medical-document');
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      toast.error('Unable to download document. Check access permissions.');
    }
  };

  const resetFilters = () => {
    setFilters({ category: '', hospitalId: '', doctor: '', startDate: '', endDate: '' });
  };

  const handleGenerateAiSummary = async () => {
    const targetHealthId = patientHealthId || data?.patient?.healthId;
    if (!targetHealthId) return;
    try {
      setLoadingAi(true);
      const res = await api.post(`/medical-records/patient/${targetHealthId}/ai-summary`);
      setAiSummary(res.data?.data);
      toast.success('AI-assisted medical history summary generated!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate AI summary.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="timeline-wrapper">
      {/* Header & Mode Switch */}
      <div className="timeline-top-bar">
        <div>
          <h3>Intelligent Lifetime Medical History</h3>
          {data?.accessScope && !data.accessScope.hasCrossHospitalConsent && mode === 'doctor' && (
            <span className="consent-notice">
              <FaLock /> Showing your hospital's records only. Cross-hospital records require patient consent.
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            className="btn btn-sm btn-secondary"
            onClick={handleGenerateAiSummary}
            disabled={loadingAi}
          >
            <FaRobot /> {loadingAi ? 'Summarizing...' : 'AI History Summary'}
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'timeline' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setViewMode('timeline')}
          >
            Chronological Timeline
          </button>
          <button
            className={`btn btn-sm ${viewMode === 'compare' ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => {
              setViewMode('compare');
              if (!compareData) handleCompare();
            }}
          >
            <FaChartLine /> Lab Result Comparison
          </button>
        </div>
      </div>

      {/* AI-Assisted Summary Card */}
      {aiSummary && (
        <div style={{ marginBottom: '20px', padding: '18px', borderRadius: 'var(--radius-sm)', background: '#f5f3ff', border: '1.5px solid #8b5cf6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
            <strong style={{ color: '#5b21b6', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <FaRobot /> AI-Assisted Medical History Summary
            </strong>
            <span className="badge badge-info">{aiSummary.provider}</span>
          </div>
          <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.9rem', color: 'var(--text-primary)', lineHeight: '1.55', margin: '8px 0' }}>
            {aiSummary.summary}
          </pre>
          <div style={{ fontSize: '0.78rem', color: '#6b21a8', background: '#ede9fe', padding: '8px 10px', borderRadius: '4px', marginTop: '10px' }}>
            ⚠️ {aiSummary.disclaimer}
          </div>
        </div>
      )}

      {viewMode === 'timeline' ? (
        <>
          {/* Filters Bar */}
          <div className="timeline-filters">
            <div className="filter-label">
              <FaFilter /> Filter:
            </div>
            <select
              className="form-control filter-control"
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
            >
              <option value="">All Categories</option>
              <option value="ENCOUNTER">Hospital Visits</option>
              <option value="DIAGNOSIS">Diagnoses</option>
              <option value="PRESCRIPTION">Prescriptions</option>
              <option value="LAB_REPORT">Lab Reports</option>
              <option value="IMAGING_REPORT">Radiology & Imaging</option>
              <option value="DOCUMENT">Other Documents</option>
            </select>

            <select
              className="form-control filter-control"
              value={filters.hospitalId}
              onChange={(e) => setFilters({ ...filters, hospitalId: e.target.value })}
            >
              <option value="">All Hospitals</option>
              {data?.filtersAvailable?.hospitals?.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>

            <select
              className="form-control filter-control"
              value={filters.doctor}
              onChange={(e) => setFilters({ ...filters, doctor: e.target.value })}
            >
              <option value="">All Doctors / Staff</option>
              {data?.filtersAvailable?.doctors?.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <input
              type="date"
              className="form-control filter-control"
              value={filters.startDate}
              onChange={(e) => setFilters({ ...filters, startDate: e.target.value })}
              title="From Date"
            />
            <input
              type="date"
              className="form-control filter-control"
              value={filters.endDate}
              onChange={(e) => setFilters({ ...filters, endDate: e.target.value })}
              title="To Date"
            />

            <button className="btn btn-sm btn-outline" onClick={resetFilters}>
              Reset
            </button>
          </div>

          {/* Timeline Content */}
          {loading ? (
            <div className="loading-container" style={{ minHeight: '180px' }}>
              <div className="spinner"></div>
              <p>Loading chronological medical history...</p>
            </div>
          ) : !data?.timeline?.length ? (
            <div className="timeline-empty">
              <p>No medical records found matching your current filters.</p>
            </div>
          ) : (
            <div className="timeline-list">
              {data.timeline.map((item) => {
                const meta = RECORD_META[item.recordType] || RECORD_META.DOCUMENT;
                return (
                  <div key={`${item.recordType}-${item.id}`} className="timeline-item">
                    <div
                      className="timeline-marker"
                      style={{ backgroundColor: meta.bg, color: meta.color }}
                    >
                      {meta.icon}
                    </div>
                    <div className="timeline-card">
                      <div className="timeline-card-header">
                        <div>
                          <span
                            className="timeline-type-badge"
                            style={{ backgroundColor: meta.bg, color: meta.color }}
                          >
                            {meta.label}
                          </span>
                          <h4>{item.title}</h4>
                        </div>
                        <span className="timeline-date">
                          {new Date(item.date).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>

                      {item.subtitle && <p className="timeline-subtitle">{item.subtitle}</p>}

                      <div className="timeline-provenance">
                        <span>
                          <FaHospital /> {item.hospital?.name} ({item.hospital?.city})
                        </span>
                        <span>• By: {item.doctorName}</span>
                      </div>

                      {/* Type-specific rich details */}
                      {item.recordType === 'ENCOUNTER' && item.details?.clinicalNotes && (
                        <div className="timeline-detail-box">
                          <strong>Clinical Notes:</strong> {item.details.clinicalNotes}
                        </div>
                      )}

                      {item.recordType === 'DIAGNOSIS' && (
                        <div className="timeline-detail-box">
                          <strong>Type:</strong> {item.details.type}
                          {item.details.severity && ` • Severity: ${item.details.severity}`}
                        </div>
                      )}

                      {item.recordType === 'PRESCRIPTION' && item.details?.items?.length > 0 && (
                        <div className="timeline-rx-table">
                          <table>
                            <thead>
                              <tr>
                                <th>Medicine</th>
                                <th>Dosage</th>
                                <th>Frequency</th>
                                <th>Duration</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.details.items.map((med) => (
                                <tr key={med.id}>
                                  <td><strong>{med.medicineName}</strong></td>
                                  <td>{med.dosage}</td>
                                  <td>{med.frequency}</td>
                                  <td>{med.duration}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {item.recordType === 'LAB_REPORT' && item.details?.observations?.length > 0 && (
                        <div className="timeline-rx-table">
                          <table>
                            <thead>
                              <tr>
                                <th>Parameter</th>
                                <th>Result</th>
                                <th>Ref. Range</th>
                                <th>Flag</th>
                              </tr>
                            </thead>
                            <tbody>
                              {item.details.observations.map((obs) => (
                                <tr key={obs.id}>
                                  <td><strong>{obs.parameter}</strong></td>
                                  <td style={{ color: obs.isAbnormal ? '#dc2626' : 'inherit', fontWeight: obs.isAbnormal ? '700' : '400' }}>
                                    {obs.value} {obs.unit}
                                  </td>
                                  <td>{obs.referenceRange || '-'}</td>
                                  <td>
                                    {obs.isAbnormal ? (
                                      <span className="badge badge-danger">Abnormal</span>
                                    ) : (
                                      <span className="badge badge-success">Normal</span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {item.recordType === 'IMAGING_REPORT' && (
                        <div className="timeline-detail-box">
                          {item.details.findings && <div><strong>Findings:</strong> {item.details.findings}</div>}
                          {item.details.impression && <div><strong>Impression:</strong> {item.details.impression}</div>}
                        </div>
                      )}

                      {/* Attached Files Download */}
                      {item.details?.documents?.length > 0 && (
                        <div className="timeline-attachments">
                          {item.details.documents.map((doc) => (
                            <button
                              key={doc.id}
                              type="button"
                              className="btn btn-sm btn-outline"
                              onClick={() => handleDownloadDocument(doc.id, doc.fileName)}
                            >
                              <FaDownload /> Download {doc.fileName}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Lab Comparison Mode */
        <div className="compare-section">
          <form onSubmit={handleCompare} className="compare-search-row">
            <input
              type="text"
              className="form-control"
              placeholder="Filter by test name (e.g. CBC, Blood Sugar, Hemoglobin)..."
              value={testQuery}
              onChange={(e) => setTestQuery(e.target.value)}
            />
            <button type="submit" className="btn btn-primary" disabled={comparing}>
              {comparing ? 'Comparing...' : 'Compare Results'}
            </button>
          </form>

          {compareData?.parameterComparisons?.length > 0 ? (
            <div className="compare-grid">
              {compareData.parameterComparisons.map((param, idx) => (
                <div key={idx} className="compare-card">
                  <div className="compare-card-top">
                    <h4>{param.parameter}</h4>
                    <span className="badge badge-info">{param.trend.replace('_', ' ')}</span>
                  </div>
                  <p className="compare-ref">Reference: {param.referenceRange || 'N/A'} {param.unit}</p>
                  <div className="compare-history-list">
                    {param.history.map((h, i) => (
                      <div key={i} className="compare-point">
                        <span>{new Date(h.testDate).toLocaleDateString()} ({h.hospital})</span>
                        <strong style={{ color: h.isAbnormal ? 'var(--danger)' : 'var(--secondary-dark)' }}>
                          {h.value} {param.unit}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="timeline-empty">
              <p>No laboratory observations available for comparison yet.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default MedicalTimeline;
