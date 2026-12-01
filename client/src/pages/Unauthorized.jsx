import { Link } from 'react-router-dom';

function Unauthorized() {
  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 'calc(100vh - 64px)',
      textAlign: 'center',
      padding: '20px'
    }}>
      <h1 style={{ fontSize: '4rem', color: 'var(--danger)', marginBottom: '8px' }}>403</h1>
      <h2 style={{ marginBottom: '12px' }}>Access Denied</h2>
      <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
        You do not have permission to access this page.
      </p>
      <Link to="/" className="btn btn-primary">Go Home</Link>
    </div>
  );
}

export default Unauthorized;
