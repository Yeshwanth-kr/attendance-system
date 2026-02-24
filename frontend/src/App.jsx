import { Navigate, Route, Routes } from 'react-router-dom';
import { hasValidAdminSession } from './lib/adminAuth.js';
import AdminLoginPage from './pages/AdminLoginPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import DisplayPage from './pages/DisplayPage.jsx';
import IdCardPage from './pages/IdCardPage.jsx';

function RequireAdmin({ children }) {
  if (!hasValidAdminSession()) {
    return <Navigate to="/admin/login" replace />;
  }

  return children;
}

function App() {
  return (
    <Routes>
      <Route path="/admin/login" element={<AdminLoginPage />} />
      <Route
        path="/admin"
        element={
          <RequireAdmin>
            <AdminPage />
          </RequireAdmin>
        }
      />
      <Route
        path="/admin/id-card/:barcodeId"
        element={
          <RequireAdmin>
            <IdCardPage />
          </RequireAdmin>
        }
      />
      <Route path="/display/in" element={<DisplayPage direction="IN" />} />
      <Route path="/display/out" element={<DisplayPage direction="OUT" />} />
      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  );
}

export default App;
