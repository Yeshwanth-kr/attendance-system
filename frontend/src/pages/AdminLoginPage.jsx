import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { clearAdminSession, hasValidAdminSession, setAdminSession } from '../lib/adminAuth.js';
import { api } from '../lib/api.js';

function AdminLoginPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (hasValidAdminSession()) {
      navigate('/admin', { replace: true });
    }
  }, [navigate]);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      const data = await api.adminLogin(password);
      setAdminSession(data || {});
      navigate('/admin', { replace: true });
    } catch (loginError) {
      clearAdminSession();
      setError(loginError.message || 'Unable to login');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="admin-login-shell">
      <section className="panel admin-login-panel">
        <h1>Admin Login</h1>
        <p>Enter password to access the attendance admin panel.</p>
        {error ? <div className="error-banner">{error}</div> : null}
        <form onSubmit={handleSubmit} className="admin-login-form">
          <label>
            Password
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />
          </label>
          <button disabled={submitting}>{submitting ? 'Signing In...' : 'Sign In'}</button>
        </form>
      </section>
    </main>
  );
}

export default AdminLoginPage;
