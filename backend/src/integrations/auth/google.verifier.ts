import { OAuth2Client } from 'google-auth-library';
import { env } from '../../config/env.js';
import { ServiceUnavailableError, UnauthorizedError } from '../../utils/errors.js';

export interface VerifiedGoogleProfile {
  googleId: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleProfile> {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new ServiceUnavailableError(
      'Google Sign-In is not configured. Add GOOGLE_CLIENT_ID in environment variables.',
      'GOOGLE_AUTH_NOT_CONFIGURED'
    );
  }

  const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: env.GOOGLE_CLIENT_ID,
    });
    const payload = ticket.getPayload();
    if (!payload || !payload.sub || !payload.email) {
      throw new UnauthorizedError('Invalid Google identity payload.', 'INVALID_GOOGLE_TOKEN');
    }
    return {
      googleId: payload.sub,
      email: payload.email.toLowerCase(),
      name: payload.name ?? payload.email.split('@')[0],
      emailVerified: Boolean(payload.email_verified),
    };
  } catch (err) {
    if (err instanceof UnauthorizedError || err instanceof ServiceUnavailableError) throw err;
    throw new UnauthorizedError('Google sign-in token verification failed.', 'INVALID_GOOGLE_TOKEN');
  }
}
