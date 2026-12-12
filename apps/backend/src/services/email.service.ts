import nodemailer from 'nodemailer';
import { getEnv } from '../config/env.js';
import { logger } from '../utils/logger.js';

export interface EmailPayload {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export interface EmailDeliveryResult {
  status: 'SENT' | 'PREVIEW_ONLY';
  messageId: string;
  previewUrl?: string;
}

let etherealTransporter: nodemailer.Transporter | null = null;

async function getTransporter(): Promise<{ transporter: nodemailer.Transporter; isEthereal: boolean }> {
  const env = getEnv();

  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS) {
    return {
      transporter: nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT ?? 587,
        secure: (env.SMTP_PORT ?? 587) === 465,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      }),
      isEthereal: false,
    };
  }

  if (env.NODE_ENV === 'test') {
    return {
      transporter: nodemailer.createTransport({ jsonTransport: true }),
      isEthereal: false,
    };
  }

  if (!etherealTransporter) {
    try {
      const testAccount = await nodemailer.createTestAccount();
      etherealTransporter = nodemailer.createTransport({
        host: testAccount.smtp.host,
        port: testAccount.smtp.port,
        secure: testAccount.smtp.secure,
        auth: {
          user: testAccount.user,
          pass: testAccount.pass,
        },
      });
    } catch {
      return {
        transporter: nodemailer.createTransport({ jsonTransport: true }),
        isEthereal: false,
      };
    }
  }

  return { transporter: etherealTransporter, isEthereal: true };
}

export async function deliverEmailViaTransport(payload: EmailPayload): Promise<EmailDeliveryResult> {
  const env = getEnv();
  const { transporter, isEthereal } = await getTransporter();

  const info = await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: payload.to,
    subject: payload.subject,
    text: payload.text,
    html: payload.html,
  });

  if (!env.SMTP_HOST && !isEthereal) {
    logger.info({ to: payload.to, subject: payload.subject }, 'Email captured in local preview transport');
    return {
      status: 'PREVIEW_ONLY',
      messageId: info.messageId,
    };
  }

  const previewUrl = isEthereal ? nodemailer.getTestMessageUrl(info) || undefined : undefined;
  return {
    status: isEthereal ? 'PREVIEW_ONLY' : 'SENT',
    messageId: info.messageId,
    previewUrl,
  };
}
