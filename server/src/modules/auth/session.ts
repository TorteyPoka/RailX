import { User } from '../../models';
import { HttpError } from '../../middleware/error';
import { Claims, verifyAccessToken } from '../../supabase';

/** True when the account uses 2-step sign-in and this session has not passed the second step. */
export const needsSecondStep = (user: { twoStep?: { method?: string | null; sessions?: string[] | null } | null }, claims: Claims) =>
  Boolean(user.twoStep?.method) && !user.twoStep!.sessions?.includes(claims.session_id);

/** An email link alone must not count as the first step, or reading someone's email would replace their password. */
export const hasFirstStep = (claims: Claims) => Boolean(claims.amr?.some((a) => a.method === 'password' || a.method === 'oauth'));

/** The account behind an access token, once its profile is complete and every sign-in step is done. */
export async function signedInUser(token: string) {
  const claims = await verifyAccessToken(token);
  const user = await User.findOne({ authId: claims.sub }).lean();
  if (!user) throw new HttpError(403, 'Finish creating your account first', 'PROFILE_REQUIRED');
  if (needsSecondStep(user, claims)) throw new HttpError(403, 'Finish the second sign-in step first', 'TWO_STEP_REQUIRED');
  return { user, claims };
}
