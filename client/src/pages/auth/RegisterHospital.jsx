import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../services/api';
import { toast } from 'react-toastify';
import { FaHospital, FaShieldAlt, FaUserTie, FaMapMarkerAlt, FaFileContract } from 'react-icons/fa';
import './Auth.css';

const INDIAN_STATES = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi',
  'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka',
  'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram',
  'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu',
  'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal'
];

function RegisterHospital() {
  const [formData, setFormData] = useState({
    // Organization
    name: '',
    type: 'MULTISPECIALITY_HOSPITAL',
    registrationNo: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: 'Tamil Nadu',
    pincode: '',
    website: '',

    // Administrator
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    adminPassword: '',
    adminPhone: '',
  });

  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const res = await api.post('/organizations/register', formData);
      toast.success(
        `Facility '${formData.name}' registered successfully! Your account has been submitted for Super Admin verification.`
      );
      navigate('/login');
    } catch (err) {
      const msg = err.response?.data?.message || 'Facility registration failed. Please review the details.';
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page" style={{ padding: '40px 16px' }}>
      <div className="auth-card auth-card-wide" style={{ maxWidth: '820px' }}>
        <div className="auth-header">
          <FaHospital className="auth-icon" />
          <h2>Register Healthcare Facility</h2>
          <p>Connect your Hospital, Diagnostic Lab, or Clinic to the Unified MediVault Network across India</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          {/* Section 1: Facility Information */}
          <div style={{ marginBottom: '20px', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
            <h4 style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FaHospital /> 1. Healthcare Organization Information
            </h4>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Facility Name *</label>
              <input
                type="text"
                name="name"
                className="form-control"
                placeholder="e.g. Fortis Multispeciality Hospital"
                value={formData.name}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Organization Type *</label>
              <select
                name="type"
                className="form-control"
                value={formData.type}
                onChange={handleChange}
                required
              >
                <option value="MULTISPECIALITY_HOSPITAL">Multispeciality Hospital</option>
                <option value="PRIVATE_HOSPITAL">Private Hospital</option>
                <option value="GOVERNMENT_HOSPITAL">Government Hospital</option>
                <option value="DIAGNOSTIC_LAB">Diagnostic Laboratory</option>
                <option value="RADIOLOGY_CENTRE">Radiology & Imaging Centre</option>
                <option value="CLINIC">Day Care / General Clinic</option>
                <option value="SPECIALIST_CLINIC">Specialist Clinic</option>
                <option value="OTHER">Other Healthcare Facility</option>
              </select>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Clinical Registration / License No. *</label>
              <input
                type="text"
                name="registrationNo"
                className="form-control"
                placeholder="e.g. CEA-TN-2026-9481 or NABH ID"
                value={formData.registrationNo}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Official Facility Email *</label>
              <input
                type="email"
                name="email"
                className="form-control"
                placeholder="contact@facility.com"
                value={formData.email}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Facility Phone Number *</label>
              <input
                type="tel"
                name="phone"
                className="form-control"
                placeholder="+91 44 2829 0200"
                value={formData.phone}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Website URL (Optional)</label>
              <input
                type="url"
                name="website"
                className="form-control"
                placeholder="https://hospital.example.com"
                value={formData.website}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-group">
            <label>Full Physical Address *</label>
            <input
              type="text"
              name="address"
              className="form-control"
              placeholder="Building, Street, Landmark"
              value={formData.address}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>City / District *</label>
              <input
                type="text"
                name="city"
                className="form-control"
                placeholder="e.g. Chennai"
                value={formData.city}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>State *</label>
              <select
                name="state"
                className="form-control"
                value={formData.state}
                onChange={handleChange}
                required
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group" style={{ maxWidth: '300px' }}>
            <label>PIN Code *</label>
            <input
              type="text"
              name="pincode"
              className="form-control"
              placeholder="600006"
              value={formData.pincode}
              onChange={handleChange}
              required
            />
          </div>

          {/* Section 2: Administrator Account */}
          <div style={{ marginTop: '28px', marginBottom: '16px', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
            <h4 style={{ color: 'var(--primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FaUserTie /> 2. Primary Organization Administrator Account
            </h4>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '4px' }}>
              This administrator will manage hospital profile, verify medical departments, and onboard doctors and staff.
            </p>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Admin First Name *</label>
              <input
                type="text"
                name="adminFirstName"
                className="form-control"
                placeholder="First name"
                value={formData.adminFirstName}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Admin Last Name *</label>
              <input
                type="text"
                name="adminLastName"
                className="form-control"
                placeholder="Last name"
                value={formData.adminLastName}
                onChange={handleChange}
                required
              />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label>Admin Work Email *</label>
              <input
                type="email"
                name="adminEmail"
                className="form-control"
                placeholder="admin@hospital.com"
                value={formData.adminEmail}
                onChange={handleChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Admin Contact Phone</label>
              <input
                type="tel"
                name="adminPhone"
                className="form-control"
                placeholder="+91 9840123456"
                value={formData.adminPhone}
                onChange={handleChange}
              />
            </div>
          </div>

          <div className="form-group" style={{ maxWidth: '400px' }}>
            <label>Admin Account Password *</label>
            <input
              type="password"
              name="adminPassword"
              className="form-control"
              placeholder="Minimum 6 characters"
              value={formData.adminPassword}
              onChange={handleChange}
              required
              minLength={6}
            />
          </div>

          <div style={{ marginTop: '24px' }}>
            <button type="submit" className="btn btn-primary btn-lg" style={{ width: '100%' }} disabled={loading}>
              <FaShieldAlt /> {loading ? 'Submitting Registration...' : 'Register Healthcare Facility'}
            </button>
          </div>
        </form>

        <div className="auth-footer" style={{ marginTop: '24px' }}>
          <p>
            Already an onboarded hospital administrator?{' '}
            <Link to="/login">Sign in here</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default RegisterHospital;
