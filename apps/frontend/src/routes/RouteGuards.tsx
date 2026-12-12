import type { ReactNode } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { EmptyState, LoadingState } from '../components/ui/States';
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

export function OrganizerRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Checking organizer permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.role !== 'ORGANIZER' && user.role !== 'ADMIN') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          title="Organizer Access Required"
          description="This workspace is restricted to registered VYORA event organizers."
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

export function StaffRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <LoadingState label="Checking gate staff permissions..." />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.role !== 'ADMIN' && user.role !== 'ORGANIZER') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <EmptyState
          title="Staff Verification Access Required"
          description="Only authorized administrators and event organizers can operate the gate scanner."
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
