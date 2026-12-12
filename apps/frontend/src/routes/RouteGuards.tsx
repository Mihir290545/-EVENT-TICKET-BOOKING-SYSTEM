import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EmptyState, LoadingState } from '../components/ui/States';
import { Link } from 'react-router-dom';
import { buttonClasses } from '../components/ui/Button';

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Verifying your session..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
}

export function AdminRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Checking administrator permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          title="Administrator Access Required"
          description="This studio section is restricted to VYORA event administrators."
          action={
            <Link to="/events" className={buttonClasses({ variant: 'primary' })}>
              Return to Events
            </Link>
          }
        />
      </div>
    );
  }

  return <>{children}</>;
}
