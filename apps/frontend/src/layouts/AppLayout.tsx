import { useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Menu, X, ShieldCheck, Ticket, Compass, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Button, buttonClasses } from '../components/ui/Button';

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    notify('info', 'Signed out', 'Your session has been closed.');
    setMobileOpen(false);
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-terracotta-dark underline decoration-2 underline-offset-8' : 'text-forest/80 hover:text-forest'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-forest">
      <header className="sticky top-0 z-40 border-b border-forest/10 bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="flex items-baseline gap-2.5 text-forest focus-visible:rounded-md"
          >
            <span className="font-display text-2xl font-bold tracking-[0.14em] sm:text-3xl">
              VYORA
            </span>
            <span className="hidden text-[11px] uppercase tracking-[0.2em] text-forest-muted sm:inline">
              Event Salon
            </span>
          </Link>

          <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
            <NavLink to="/events" className={navLinkClass}>
              Explore Events
            </NavLink>
            {user ? (
              <>
                <NavLink to="/my-bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
                <NavLink to="/account" className={navLinkClass}>
                  Account
                </NavLink>
                {user.role === 'ADMIN' ? (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin Studio
                  </NavLink>
                ) : null}
              </>
            ) : null}
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            {user ? (
              <>
                <span className="text-xs font-medium text-forest-muted">
                  {user.name}
                  {user.role === 'ADMIN' ? ' · Admin' : ''}
                </span>
                <Button variant="outline" size="sm" onClick={handleLogout}>
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login" className={buttonClasses({ variant: 'ghost', size: 'sm' })}>
                  Sign In
                </Link>
                <Link to="/register" className={buttonClasses({ variant: 'primary', size: 'sm' })}>
                  Create Account
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-full border border-forest/20 p-2 text-forest md:hidden"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen ? (
          <div className="border-t border-forest/10 bg-ivory-50 px-4 py-5 md:hidden">
            <div className="flex flex-col gap-3">
              <Link
                to="/events"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
              >
                <Compass className="h-4 w-4 text-terracotta-dark" /> Explore Events
              </Link>
              {user ? (
                <>
                  <Link
                    to="/my-bookings"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
                  >
                    <Ticket className="h-4 w-4 text-terracotta-dark" /> My Bookings
                  </Link>
                  <Link
                    to="/account"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
                  >
                    <User className="h-4 w-4 text-terracotta-dark" /> Account & Security
                  </Link>
                  {user.role === 'ADMIN' ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
                    >
                      <ShieldCheck className="h-4 w-4 text-terracotta-dark" /> Admin Studio
                    </Link>
                  ) : null}
                  <Button variant="outline" size="sm" onClick={handleLogout} className="mt-2 w-full">
                    Sign Out ({user.name})
                  </Button>
                </>
              ) : (
                <div className="mt-2 flex flex-col gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className={buttonClasses({ variant: 'outline', size: 'sm', className: 'w-full' })}
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className={buttonClasses({ variant: 'primary', size: 'sm', className: 'w-full' })}
                  >
                    Create Account
                  </Link>
                </div>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1">{children}</main>

      <footer className="border-t border-forest/10 bg-forest text-ivory">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-6 px-4 py-10 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <p className="font-display text-2xl font-semibold tracking-[0.12em]">VYORA</p>
            <p className="mt-1 text-xs text-ivory/70">
              Editorial Live Event Discovery & Transactional Ticketing Platform
            </p>
          </div>
          <div className="flex flex-wrap gap-6 text-xs text-ivory/80">
            <Link to="/events" className="hover:text-terracotta-soft">
              Upcoming Calendar
            </Link>
            <Link to="/my-bookings" className="hover:text-terracotta-soft">
              My Tickets
            </Link>
            <a href="/api/docs" target="_blank" rel="noreferrer" className="hover:text-terracotta-soft">
              API Specification
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
