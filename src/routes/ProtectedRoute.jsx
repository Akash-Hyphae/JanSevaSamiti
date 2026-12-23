import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { ChaosLoader } from '../components/Stickers.jsx';
import { isAdminRole } from '../utils/constants.js';

export function ProtectedRoute({ adminOnly = false }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111]">
        <ChaosLoader label="Checking credentials..." />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.mustChangePassword) return <Navigate to="/change-password" replace />;
  if (adminOnly && !isAdminRole(user.role)) return <Navigate to="/" replace />;
  return <Outlet />;
}

export function PasswordGateRoute() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#111111]">
        <ChaosLoader />
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!user.mustChangePassword) return <Navigate to="/" replace />;
  return <Outlet />;
}
