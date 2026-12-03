import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';

export interface EmailSendResult {
  status: 'SENT' | 'FAILED' | 'NOT_CONFIGURED';
  messageId?: string;
  error?: string;
}

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export class EmailService {
  public isConfigured(): boolean {
    return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);
  }

  public async send(payload: EmailPayload): Promise<EmailSendResult> {
    if (!this.isConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        error: 'SMTP credentials are not configured in environment variables.',
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      });

      const info = await transporter.sendMail({
        from: env.EMAIL_FROM,
        to: payload.to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
      });

      return {
        status: 'SENT',
        messageId: info.messageId,
      };
    } catch (err) {
      return {
        status: 'FAILED',
        error: err instanceof Error ? err.message : 'SMTP delivery failed',
      };
    }
  }
}
