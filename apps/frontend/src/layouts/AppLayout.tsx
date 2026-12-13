import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  ShieldCheck,
  Ticket,
  Compass,
  User,
  ChevronDown,
  LogOut,
  Settings,
  Building2,
  FileCode2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { buttonClasses } from '../components/ui/Button';

const API_DOCS_URL = (() => {
  const base =
    import.meta.env.VITE_API_BASE_URL ??
    (import.meta.env.PROD ? 'https://vyora-backend-lpt6.onrender.com/api' : '/api');
  if (base.startsWith('http')) {
    return `${base.replace(/\/api\/?$/, '')}/api/docs`;
  }
  return '/api/docs';
})();

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'V';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
}

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!profileOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileOpen]);

  const handleLogout = async () => {
    setProfileOpen(false);
    setMobileOpen(false);
    await logout();
    notify('info', 'Signed out', 'Your session has been closed.');
    navigate('/login');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive
        ? 'text-terracotta-dark underline decoration-2 underline-offset-8'
        : 'text-forest/80 hover:text-forest'
    }`;

  return (
    <div className="flex min-h-screen flex-col bg-ivory text-forest">
      <header className="sticky top-0 z-40 border-b border-forest/10 bg-ivory/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-baseline gap-2.5 text-forest focus-visible:rounded-md">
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
            <NavLink to="/security" className={navLinkClass}>
              Trust &amp; Security
            </NavLink>
            {user ? (
              <>
                <NavLink to="/my-bookings" className={navLinkClass}>
                  My Bookings
                </NavLink>
                {user.role === 'ORGANIZER' ? (
                  <NavLink to="/organizer" className={navLinkClass}>
                    Organizer Studio
                  </NavLink>
                ) : null}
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
              <div className="relative" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setProfileOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={profileOpen}
                  aria-label="Open profile menu"
                  className="inline-flex items-center gap-2.5 rounded-full border border-forest/20 bg-ivory-50 py-1.5 pl-1.5 pr-3 text-sm font-medium text-forest transition hover:border-forest/40 hover:bg-sage-light/60"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-forest text-xs font-semibold text-ivory">
                    {getInitials(user.name)}
                  </span>
                  <span className="max-w-[140px] truncate">{user.name}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-forest-muted transition-transform ${profileOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {profileOpen ? (
                  <div
                    role="menu"
                    aria-label="Profile menu"
                    className="absolute right-0 mt-2 w-64 origin-top-right rounded-2xl border border-forest/15 bg-ivory-50 p-2 shadow-editorial"
                  >
                    <div className="border-b border-forest/10 px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-forest">{user.name}</p>
                      <p className="truncate text-xs text-forest-muted">{user.email}</p>
                      <span className="mt-1.5 inline-block rounded-full bg-sage px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-forest">
                        {user.role}
                      </span>
                    </div>

                    <div className="py-1.5">
                      <Link
                        role="menuitem"
                        to="/account"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-light"
                      >
                        <User className="h-4 w-4 text-terracotta-dark" /> Profile
                      </Link>
                      <Link
                        role="menuitem"
                        to="/my-bookings"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-light"
                      >
                        <Ticket className="h-4 w-4 text-terracotta-dark" /> My Bookings
                      </Link>
                      <Link
                        role="menuitem"
                        to="/account"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-light"
                      >
                        <Settings className="h-4 w-4 text-terracotta-dark" /> Account Settings
                      </Link>
                      {user.role === 'ORGANIZER' ? (
                        <Link
                          role="menuitem"
                          to="/organizer"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-light"
                        >
                          <Building2 className="h-4 w-4 text-terracotta-dark" /> Organizer Studio
                        </Link>
                      ) : null}
                      {user.role === 'ADMIN' ? (
                        <Link
                          role="menuitem"
                          to="/admin"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-forest hover:bg-sage-light"
                        >
                          <ShieldCheck className="h-4 w-4 text-terracotta-dark" /> Admin Studio
                        </Link>
                      ) : null}
                    </div>

                    <div className="border-t border-forest/10 pt-1.5">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-terracotta-dark hover:bg-terracotta/10"
                      >
                        <LogOut className="h-4 w-4" /> Sign Out
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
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
            <div className="flex flex-col gap-2.5">
              {user ? (
                <div className="mb-2 flex items-center gap-3 rounded-2xl border border-forest/10 bg-ivory p-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-forest text-xs font-semibold text-ivory">
                    {getInitials(user.name)}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-forest">{user.name}</p>
                    <p className="truncate text-xs text-forest-muted">{user.email}</p>
                  </div>
                </div>
              ) : null}

              <Link
                to="/events"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
              >
                <Compass className="h-4 w-4 text-terracotta-dark" /> Explore Events
              </Link>
              <Link
                to="/security"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
              >
                <ShieldCheck className="h-4 w-4 text-terracotta-dark" /> Trust &amp; Security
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
                    <User className="h-4 w-4 text-terracotta-dark" /> Profile &amp; Settings
                  </Link>
                  {user.role === 'ORGANIZER' ? (
                    <Link
                      to="/organizer"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
                    >
                      <Building2 className="h-4 w-4 text-terracotta-dark" /> Organizer Studio
                    </Link>
                  ) : null}
                  {user.role === 'ADMIN' ? (
                    <Link
                      to="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-sage-light"
                    >
                      <ShieldCheck className="h-4 w-4 text-terracotta-dark" /> Admin Studio
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-full border border-forest/25 py-2.5 text-xs font-semibold text-terracotta-dark hover:bg-terracotta/10"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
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
              Curated Live Experiences, Verified Checkout &amp; Digital Entry Passes
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-ivory/80">
            <Link to="/events" className="hover:text-terracotta-soft">
              Upcoming Calendar
            </Link>
            <Link to="/my-bookings" className="hover:text-terracotta-soft">
              My Tickets
            </Link>
            <Link to="/security" className="hover:text-terracotta-soft">
              Security Poster
            </Link>
            <a
              href={API_DOCS_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 hover:text-terracotta-soft"
            >
              <FileCode2 className="h-3.5 w-3.5" /> API Specification (Swagger)
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
