import { OAuth2Client } from 'google-auth-library';
import { config } from '../../config';
import { HttpError } from '../../middleware/error';

const client = new OAuth2Client();

/** Checks the signature, audience and expiry of the token Google gave the browser. */
export async function readGoogleCredential(credential: string): Promise<{ googleId: string; email: string; name: string }> {
  if (!config.googleClientId) throw new HttpError(503, 'Google sign-in is not set up');
  const ticket = await client.verifyIdToken({ idToken: credential, audience: config.googleClientId }).catch(() => null);
  const payload = ticket?.getPayload();
  if (!payload?.email || !payload.email_verified) throw new HttpError(401, 'Google sign-in failed. Please try again.');
  return { googleId: payload.sub, email: payload.email.toLowerCase(), name: (payload.name || payload.email.split('@')[0]).slice(0, 80) };
}
