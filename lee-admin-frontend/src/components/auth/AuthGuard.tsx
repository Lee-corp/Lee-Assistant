import { Navigate, Outlet } from 'react-router-dom';
import { isAuthenticated } from '@/hooks/use-auth';

export default function AuthGuard() {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  return <Outlet />;
}
