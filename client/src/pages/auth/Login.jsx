import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getApiErrorMessage } from '../../services/api';
import { toast } from 'react-toastify';
import { FaEnvelope, FaLock, FaHospital, FaKey } from 'react-icons/fa';
import './Auth.css';

function Login() {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const setDemoCredentials = (email, password) => {
    setFormData({ email, password });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      const user = await login(formData.email, formData.password);
      toast.success(`Welcome back, ${user.firstName}!`);

      // Role-based redirect
      switch (user.role) {
        case 'SUPER_ADMIN':
          navigate('/admin');
          break;
        case 'HOSPITAL_ADMIN':
          navigate('/hospital');
          break;
        case 'DOCTOR':
          navigate('/doctor');
          break;
        case 'LAB_PROFESSIONAL':
        case 'RADIOLOGY_PROFESSIONAL':
        case 'OTHER_PROFESSIONAL':
          navigate('/hospital');
          break;
        case 'PATIENT':
        default:
          navigate('/patient');
          break;
      }
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Login failed. Please check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-header">
          <FaHospital className="auth-icon" />
          <h2>Welcome Back</h2>
          <p>Sign in to your MediVault account</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label htmlFor="email">
              <FaEnvelope className="input-icon" /> Email Address
            </label>
            <input
              id="email"
              type="email"
              name="email"
              className="form-control"
              placeholder="Enter your registered email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">
              <FaLock className="input-icon" /> Password
            </label>
            <input
              id="password"
              type="password"
              name="password"
              className="form-control"
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary btn-lg auth-submit" disabled={loading}>
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        {/* Demo Accounts Quick-Select */}
        <div className="demo-accounts-box">
          <div className="demo-accounts-title">
            <FaKey /> Demo Role Accounts (Click to Fill):
          </div>
          <div className="demo-chips">
            <button
              type="button"
              className="demo-chip"
              onClick={() => setDemoCredentials('admin@medivault.com', 'Admin@123456')}
            >
              Super Admin
            </button>
            <button
              type="button"
              className="demo-chip"
              onClick={() => setDemoCredentials('dr.sharma@apollo.com', 'Doctor@123456')}
            >
              Doctor
            </button>
            <button
              type="button"
              className="demo-chip"
              onClick={() => setDemoCredentials('hospital.admin@apollo.com', 'Hospital@123456')}
            >
              Hospital Admin
            </button>
            <button
              type="button"
              className="demo-chip"
              onClick={() => setDemoCredentials('lab.tech@apollo.com', 'LabTech@123456')}
            >
              Lab Tech
            </button>
          </div>
        </div>

        <div className="auth-footer">
          <p>
            Are you a new patient?{' '}
            <Link to="/register">Register to get Health ID</Link>
          </p>
        </div>
      </div>
    </div>
  );
}

export default Login;
