import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';

export default function AdminRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Đang kiểm tra quyền truy cập...
      </div>
    );
  }

  const token = localStorage.getItem('token') || sessionStorage.getItem('token');
  const savedUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();

  const currentUser = user || savedUser;

  if (!token || !currentUser) {
    return <Navigate to="/login" replace />;
  }

  const role = String(currentUser.role || '').toUpperCase();
  if (role !== 'ADMIN') {
    return <Navigate to={role === 'HOST' ? '/host/dashboard' : '/'} replace />;
  }

  return <Outlet />;
}