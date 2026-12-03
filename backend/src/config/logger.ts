const SENSITIVE_KEYS = new Set([
  'password',
  'currentPassword',
  'newPassword',
  'passwordHash',
  'token',
  'secret',
  'authorization',
  'cookie',
  'apiKey',
  'apiSecret',
  'clientSecret',
  'keySecret',
  'accessToken',
  'idToken',
  'otp',
  'code',
  'cardNumber',
  'cvv',
  'card',
]);

export function redactSensitive(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(key) || /secret|password|token|signature|authorization/i.test(key)) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitive(val);
      }
    }
    return out;
  }
  return value;
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>) {
    const line = meta ? `${message} ${JSON.stringify(redactSensitive(meta))}` : message;
    console.log(`[RetroPods INFO] ${new Date().toISOString()} - ${line}`);
  },
  warn(message: string, meta?: Record<string, unknown>) {
    const line = meta ? `${message} ${JSON.stringify(redactSensitive(meta))}` : message;
    console.warn(`[RetroPods WARN] ${new Date().toISOString()} - ${line}`);
  },
  error(message: string, err?: unknown, meta?: Record<string, unknown>) {
    const errInfo =
      err instanceof Error
        ? { name: err.name, message: err.message }
        : err
          ? { detail: String(err) }
          : undefined;
    const payload = redactSensitive({ ...meta, ...(errInfo ? { error: errInfo } : {}) });
    console.error(`[RetroPods ERROR] ${new Date().toISOString()} - ${message}`, payload);
  },
};
