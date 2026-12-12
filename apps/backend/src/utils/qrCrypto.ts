import crypto from 'node:crypto';
import { getEnv } from '../config/env.js';
import { hashOpaqueToken } from './tokens.js';

export interface GeneratedQrTicket {
  ticketCode: string;
  rawToken: string;
  tokenHash: string;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCodeSegment(length: number): string {
  const bytes = crypto.randomBytes(length);
  let out = '';
  for (let i = 0; i < length; i++) {
    const byte = bytes[i] ?? 0;
    out += CODE_ALPHABET[byte % CODE_ALPHABET.length];
  }
  return out;
}

/**
 * Deterministically signs a ticket's opaque QR token using QR_SIGNING_SECRET.
 * Contains zero PII — only version, opaque ticketId, and HMAC signature.
 */
export function buildSignedQrToken(ticketId: string, eventId: string, bookingId: string): string {
  const env = getEnv();
  const contextDigest = crypto
    .createHmac('sha256', env.QR_SIGNING_SECRET)
    .update(`v1:${ticketId}:${eventId}:${bookingId}`)
    .digest('hex')
    .slice(0, 16);

  const body = `v1.${ticketId}.${contextDigest}`;
  const signature = crypto
    .createHmac('sha256', env.QR_SIGNING_SECRET)
    .update(body)
    .digest('hex');

  return `${body}.${signature}`;
}

export function buildMobileVerificationUrl(rawToken: string): string {
  const env = getEnv();
  const base = env.FRONTEND_URL.replace(/\/+$/, '');
  return `${base}/verify-ticket?token=${encodeURIComponent(rawToken)}`;
}

export function extractQrTokenFromInput(input: string): string {
  const trimmed = input.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    try {
      const url = new URL(trimmed);
      const tokenParam = url.searchParams.get('token');
      if (tokenParam) {
        return tokenParam;
      }
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function generateSignedQrPayload(eventId: string, bookingId: string): GeneratedQrTicket {
  const ticketId = crypto.randomUUID();
  const rawToken = buildSignedQrToken(ticketId, eventId, bookingId);
  const tokenHash = hashOpaqueToken(rawToken);
  const ticketCode = `VYR-${randomCodeSegment(4)}-${randomCodeSegment(4)}`;

  return { ticketCode, rawToken, tokenHash };
}

export function verifySignedQrPayload(rawToken: string): boolean {
  const normalized = extractQrTokenFromInput(rawToken);
  const parts = normalized.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') {
    return false;
  }
  const body = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const providedSig = parts[3];
  if (!providedSig || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return false;
  }

  const env = getEnv();
  const expectedSig = crypto
    .createHmac('sha256', env.QR_SIGNING_SECRET)
    .update(body)
    .digest('hex');

  const providedBuf = Buffer.from(providedSig, 'hex');
  const expectedBuf = Buffer.from(expectedSig, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}
