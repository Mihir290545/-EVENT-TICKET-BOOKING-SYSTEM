import type { Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import * as authService from '../services/auth.service.js';

function setAuthCookies(
  res: Response,
  tokens: { accessToken: string; refreshToken: string; csrfToken: string },
): void {
  const env = getEnv();
  const baseCookieOptions = {
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  };

  res.cookie('vyora_access', tokens.accessToken, {
    ...baseCookieOptions,
    httpOnly: true,
    maxAge: 15 * 60 * 1000,
  });

  res.cookie('vyora_refresh', tokens.refreshToken, {
    ...baseCookieOptions,
    httpOnly: true,
    maxAge: env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  });

  res.cookie('vyora_csrf', tokens.csrfToken, {
    ...baseCookieOptions,
    httpOnly: false,
    maxAge: env.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
  });
}

function clearAuthCookies(res: Response): void {
  const env = getEnv();
  const opts = {
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
  };
  res.clearCookie('vyora_access', { ...opts, httpOnly: true });
  res.clearCookie('vyora_refresh', { ...opts, httpOnly: true });
  res.clearCookie('vyora_csrf', { ...opts, httpOnly: false });
}

export async function register(req: Request, res: Response): Promise<void> {
  const session = await authService.registerUser(req.body, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  setAuthCookies(res, session);
  res.status(201).json({
    user: session.user,
    accessToken: session.accessToken,
    csrfToken: session.csrfToken,
  });
}

export async function login(req: Request, res: Response): Promise<void> {
  const session = await authService.loginUser(req.body, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  setAuthCookies(res, session);
  res.status(200).json({
    user: session.user,
    accessToken: session.accessToken,
    csrfToken: session.csrfToken,
  });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const rawRefresh = req.cookies?.vyora_refresh as string | undefined;
  const session = await authService.refreshSession(rawRefresh, {
    ipAddress: req.ip,
    userAgent: req.get('user-agent'),
  });
  setAuthCookies(res, session);
  res.status(200).json({
    user: session.user,
    accessToken: session.accessToken,
    csrfToken: session.csrfToken,
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const rawRefresh = req.cookies?.vyora_refresh as string | undefined;
  await authService.logoutSession(rawRefresh);
  clearAuthCookies(res);
  res.status(200).json({ message: 'Signed out successfully' });
}

export async function getMe(req: Request, res: Response): Promise<void> {
  const user = await authService.getUserProfile(req.user!.id);
  const csrfToken = typeof req.cookies?.vyora_csrf === 'string' ? req.cookies.vyora_csrf : undefined;
  res.status(200).json({ user, ...(csrfToken ? { csrfToken } : {}) });
}

export async function updateMe(req: Request, res: Response): Promise<void> {
  const user = await authService.updateUserProfile(req.user!.id, req.body.name);
  res.status(200).json({ user });
}

export async function forgotPassword(req: Request, res: Response): Promise<void> {
  await authService.requestPasswordReset(req.body.email, req.ip);
  res.status(200).json({
    message: 'If an account exists with that email, password reset instructions have been issued.',
  });
}

export async function resetPassword(req: Request, res: Response): Promise<void> {
  await authService.resetPassword(req.body.token, req.body.password, req.ip);
  res.status(200).json({ message: 'Password has been reset successfully. Please sign in.' });
}
