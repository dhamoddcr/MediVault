import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { FaHospital, FaShieldAlt, FaUserMd, FaFileMedical, FaQrcode, FaLock } from 'react-icons/fa';
import './Home.css';

function Home() {
  const { isAuthenticated, user } = useAuth();

  return (
    <div className="home">
      {/* Hero Section */}
      <section className="hero">
        <div className="container">
          <div className="hero-content">
            <h1>
              <span className="hero-brand">MediVault</span>
              <br />
              Unified Lifetime Patient Health Record
            </h1>
            <p className="hero-subtitle">
              One Patient. One Permanent Health ID. One Complete Lifetime Medical History.
              Multiple Connected Healthcare Providers. Secure Sharing with Patient Consent.
            </p>
            <div className="hero-actions">
              {isAuthenticated ? (
                <Link to={`/${user.role.toLowerCase().replace('_', '-')}`} className="btn btn-primary btn-lg">
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link to="/register" className="btn btn-primary btn-lg">
                    Get Your Health ID
                  </Link>
                  <Link to="/login" className="btn btn-outline btn-lg">
                    Sign In
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section className="features">
        <div className="container">
          <h2 className="section-title">Why MediVault?</h2>
          <div className="features-grid">
            <div className="feature-card">
              <div className="feature-icon">
                <FaQrcode />
              </div>
              <h3>Permanent Health ID</h3>
              <p>One unique Health ID for your entire lifetime. No more repeating your medical history at every hospital visit.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">
                <FaHospital />
              </div>
              <h3>Multi-Hospital Connectivity</h3>
              <p>Connect all your healthcare providers. Your medical records follow you, not the hospital.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">
                <FaFileMedical />
              </div>
              <h3>Complete Medical History</h3>
              <p>All reports, prescriptions, diagnoses, and treatments organized in one intelligent timeline.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">
                <FaLock />
              </div>
              <h3>Patient Consent Control</h3>
              <p>You decide who accesses your records. Approve, reject, or revoke access anytime.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">
                <FaUserMd />
              </div>
              <h3>Smart Duplicate Detection</h3>
              <p>Prevents unnecessary repeated medical tests across hospitals, saving time and money.</p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">
                <FaShieldAlt />
              </div>
              <h3>Secure & Private</h3>
              <p>Bank-grade encryption and strict access controls protect your most sensitive health data.</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="home-footer">
        <div className="container">
          <p>&copy; {new Date().getFullYear()} MediVault. Secure Healthcare Platform.</p>
        </div>
      </footer>
    </div>
  );
}

export default Home;
