import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './routes/ProtectedRoute';
import Navbar from './components/layout/Navbar';

// Pages
import Home from './pages/Home';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import RegisterHospital from './pages/auth/RegisterHospital';
import PatientDashboard from './pages/patient/PatientDashboard';
import DoctorDashboard from './pages/doctor/DoctorDashboard';
import HospitalDashboard from './pages/hospital/HospitalDashboard';
import AdminDashboard from './pages/admin/AdminDashboard';
import HealthNewsPage from './pages/news/HealthNewsPage';
import Unauthorized from './pages/Unauthorized';
import NotFound from './pages/NotFound';

import './styles/global.css';

function App() {
  return (
    <AuthProvider>
      <Router>
        <Navbar />
        <Routes>
          {/* Public Routes */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/register-hospital" element={<RegisterHospital />} />
          <Route path="/unauthorized" element={<Unauthorized />} />

          {/* Patient Routes */}
          <Route
            path="/patient/*"
            element={
              <ProtectedRoute roles={['PATIENT']}>
                <PatientDashboard />
              </ProtectedRoute>
            }
          />

          {/* Doctor Routes */}
          <Route
            path="/doctor/*"
            element={
              <ProtectedRoute roles={['DOCTOR']}>
                <DoctorDashboard />
              </ProtectedRoute>
            }
          />

          {/* Hospital Admin & Staff Routes */}
          <Route
            path="/hospital/*"
            element={
              <ProtectedRoute
                roles={[
                  'HOSPITAL_ADMIN',
                  'LAB_PROFESSIONAL',
                  'RADIOLOGY_PROFESSIONAL',
                  'OTHER_PROFESSIONAL',
                ]}
              >
                <HospitalDashboard />
              </ProtectedRoute>
            }
          />

          {/* Super Admin Routes */}
          <Route
            path="/admin/*"
            element={
              <ProtectedRoute roles={['SUPER_ADMIN']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />

          {/* MediVault – Global Health News & Updates (Patients, Doctors & Staff) */}
          <Route
            path="/health-news"
            element={
              <ProtectedRoute
                roles={[
                  'PATIENT',
                  'DOCTOR',
                  'HOSPITAL_ADMIN',
                  'LAB_PROFESSIONAL',
                  'RADIOLOGY_PROFESSIONAL',
                  'OTHER_PROFESSIONAL',
                  'SUPER_ADMIN',
                ]}
              >
                <HealthNewsPage />
              </ProtectedRoute>
            }
          />

          {/* 404 */}
          <Route path="*" element={<NotFound />} />
        </Routes>

        <ToastContainer
          position="top-right"
          autoClose={4000}
          hideProgressBar={false}
          newestOnTop
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="light"
        />
      </Router>
    </AuthProvider>
  );
}

export default App;
