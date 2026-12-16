import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { FaHospital, FaSignOutAlt, FaUser, FaPlusSquare, FaGlobe } from 'react-icons/fa';
import './Navbar.css';

function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getDashboardPath = () => {
    if (!user) return '/';
    switch (user.role) {
      case 'SUPER_ADMIN':
        return '/admin';
      case 'HOSPITAL_ADMIN':
      case 'LAB_PROFESSIONAL':
      case 'RADIOLOGY_PROFESSIONAL':
      case 'OTHER_PROFESSIONAL':
        return '/hospital';
      case 'DOCTOR':
        return '/doctor';
      case 'PATIENT':
      default:
        return '/patient';
    }
  };

  return (
    <nav className="navbar">
      <div className="container navbar-container">
        <Link to="/" className="navbar-brand">
          <FaHospital className="brand-icon" />
          <span>MediVault</span>
        </Link>

        <div className="navbar-links">
          {isAuthenticated ? (
            <>
              <Link to={getDashboardPath()} className="nav-link">
                Dashboard
              </Link>
              <Link to="/health-news" className="nav-link" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <FaGlobe /> Health News
              </Link>
              <div className="nav-user">
                <FaUser className="nav-user-icon" />
                <span className="nav-user-name">
                  {user?.firstName} {user?.lastName}
                </span>
                <span className="nav-role-badge">{user?.role?.replace('_', ' ')}</span>
              </div>
              <button className="btn btn-sm btn-outline nav-logout" onClick={handleLogout}>
                <FaSignOutAlt /> Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/register-hospital" className="nav-link" style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--primary)' }}>
                <FaPlusSquare /> Register Facility / Hospital
              </Link>
              <Link to="/login" className="nav-link">
                Sign In
              </Link>
              <Link to="/register" className="btn btn-sm btn-primary">
                Get Health ID
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
