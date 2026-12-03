import { env } from '../../config/env.js';
import { normalizeIndianPhone } from '../../utils/slug.js';

export interface WhatsAppSendResult {
  status: 'SENT' | 'FAILED' | 'NOT_CONFIGURED';
  messageId?: string;
  error?: string;
}

export function buildWhatsAppSupportUrl(supportNumber: string, message: string): string {
  const cleanNum = supportNumber.replace(/\D/g, '');
  return `https://wa.me/${cleanNum}?text=${encodeURIComponent(message)}`;
}

export class WhatsAppService {
  public isConfigured(): boolean {
    return Boolean(env.WHATSAPP_PHONE_NUMBER_ID && env.WHATSAPP_ACCESS_TOKEN);
  }

  public async sendTextMessage(phone: string, textBody: string): Promise<WhatsAppSendResult> {
    if (!this.isConfigured()) {
      return {
        status: 'NOT_CONFIGURED',
        error:
          'WhatsApp Business Cloud API credentials (WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN) are not configured.',
      };
    }

    const to = normalizeIndianPhone(phone);
    try {
      const url = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: {
            preview_url: false,
            body: textBody,
          },
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (!response.ok || !data.messages?.[0]?.id) {
        return {
          status: 'FAILED',
          error: data.error?.message ?? `WhatsApp Cloud API returned HTTP ${response.status}`,
        };
      }

      return {
        status: 'SENT',
        messageId: data.messages[0].id,
      };
    } catch (err) {
      return {
        status: 'FAILED',
        error: err instanceof Error ? err.message : 'WhatsApp network error',
      };
    }
  }
}
