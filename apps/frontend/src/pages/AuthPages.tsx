import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '@vyora/shared';
import type { z } from 'zod';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiClientError, apiRequest } from '../services/api';
import { Button } from '../components/ui/Button';
import { PasswordInput } from '../components/ui/PasswordInput';
import { ErrorBanner } from '../components/ui/States';

type LoginValues = z.infer<typeof loginSchema>;
type RegisterValues = z.infer<typeof registerSchema>;
type ForgotValues = z.infer<typeof forgotPasswordSchema>;
type ResetValues = z.infer<typeof resetPasswordSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);

  const from = (location.state as { from?: string } | null)?.from ?? '/events';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      notify('success', 'Welcome back', `Signed in as ${user.name}`);
      if (from === '/events') {
        if (user.role === 'ADMIN') {
          navigate('/admin', { replace: true });
          return;
        }
        if (user.role === 'ORGANIZER') {
          navigate('/organizer', { replace: true });
          return;
        }
      }
      navigate(from, { replace: true });
    } catch (err) {
      const message =
        err instanceof ApiClientError ? err.message : 'Unable to sign in. Please try again.';
      setServerError(message);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-7 shadow-card sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          Member Access
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-forest">Sign in to VYORA</h1>
        <p className="mt-2 text-sm text-forest-muted">
          Access curated events, complete reservations, and view your mobile QR passes.
        </p>

        {serverError ? (
          <div className="mt-5">
            <ErrorBanner message={serverError} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest focus:border-forest focus:outline-none"
              placeholder="you@example.com"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-forest">
                Password
              </label>
              <Link to="/forgot-password" className="text-xs font-medium text-terracotta-dark hover:underline">
                Forgot password?
              </Link>
            </div>
            <div className="mt-1.5">
              <PasswordInput
                id="login-password"
                autoComplete="current-password"
                {...register('password')}
                placeholder="Enter your password"
              />
            </div>
            {errors.password ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.password.message}</p>
            ) : null}
          </div>

          <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
            Sign In
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-forest-muted">
          New to VYORA?{' '}
          <Link to="/register" className="font-semibold text-forest underline underline-offset-4">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterValues) => {
    setServerError(null);
    try {
      const user = await registerAccount(values.name, values.email, values.password);
      notify('success', 'Account created', `Welcome to VYORA, ${user.name}.`);
      navigate('/events', { replace: true });
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Registration failed.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-7 shadow-card sm:p-9">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-terracotta-dark">
          Join VYORA
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold text-forest">Create Account</h1>
        <p className="mt-2 text-sm text-forest-muted">
          Reserve seats effortlessly with verified digital passes and clear order tracking.
        </p>

        {serverError ? (
          <div className="mt-5">
            <ErrorBanner message={serverError} />
          </div>
        ) : null}

        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
          <div>
            <label htmlFor="reg-name" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Full Name
            </label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              {...register('name')}
              className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
              placeholder="Aarav Mehta"
            />
            {errors.name ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.name.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Email Address
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm text-forest"
              placeholder="aarav@example.com"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.email.message}</p>
            ) : null}
          </div>

          <div>
            <label htmlFor="reg-password" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Password
            </label>
            <div className="mt-1.5">
              <PasswordInput
                id="reg-password"
                autoComplete="new-password"
                {...register('password')}
                placeholder="Min 8 chars, upper, lower & number"
              />
            </div>
            {errors.password ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.password.message}</p>
            ) : null}
          </div>

          <Button type="submit" variant="primary" size="lg" loading={isSubmitting} className="w-full">
            Create Account
          </Button>
        </form>

        <p className="mt-6 text-center text-xs text-forest-muted">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-forest underline underline-offset-4">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { notify } = useToast();
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotValues>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async (values: ForgotValues) => {
    const res = await apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify(values),
    });
    setSubmittedMessage(res.message);
    notify('info', 'Request processed', res.message);
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-7 shadow-card sm:p-9">
        <h1 className="font-display text-3xl font-semibold text-forest">Reset Password</h1>
        <p className="mt-2 text-sm text-forest-muted">
          Enter your account email to receive a one-time password reset token.
        </p>
        {submittedMessage ? (
          <div className="mt-5 rounded-xl border border-forest/20 bg-sage-light p-4 text-sm text-forest">
            {submittedMessage}
          </div>
        ) : null}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Email Address
            </label>
            <input
              id="forgot-email"
              type="email"
              {...register('email')}
              className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 text-sm"
            />
            {errors.email ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.email.message}</p>
            ) : null}
          </div>
          <Button type="submit" variant="primary" loading={isSubmitting} className="w-full">
            Send Reset Instructions
          </Button>
        </form>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { notify } = useToast();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ResetValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { token: searchParams.get('token') ?? '' },
  });

  const onSubmit = async (values: ResetValues) => {
    setServerError(null);
    try {
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      notify('success', 'Password updated', 'You can now sign in with your new password.');
      navigate('/login');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to reset password.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:py-20">
      <div className="rounded-3xl border border-forest/15 bg-ivory-50 p-7 shadow-card sm:p-9">
        <h1 className="font-display text-3xl font-semibold text-forest">Choose New Password</h1>
        {serverError ? (
          <div className="mt-4">
            <ErrorBanner message={serverError} />
          </div>
        ) : null}
        <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="reset-token" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              Reset Token
            </label>
            <input
              id="reset-token"
              type="text"
              {...register('token')}
              className="mt-1.5 w-full rounded-xl border border-forest/20 bg-ivory px-4 py-2.5 font-mono text-xs"
            />
            {errors.token ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.token.message}</p>
            ) : null}
          </div>
          <div>
            <label htmlFor="reset-password" className="block text-xs font-semibold uppercase tracking-wider text-forest">
              New Password
            </label>
            <div className="mt-1.5">
              <PasswordInput id="reset-password" {...register('password')} />
            </div>
            {errors.password ? (
              <p className="mt-1 text-xs text-terracotta-dark">{errors.password.message}</p>
            ) : null}
          </div>
          <Button type="submit" variant="primary" loading={isSubmitting} className="w-full">
            Update Password
          </Button>
        </form>
      </div>
    </div>
  );
}
