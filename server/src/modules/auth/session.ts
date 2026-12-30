import { User } from '../../models';
import { HttpError } from '../../middleware/error';
import { Claims, verifyAccessToken } from '../../supabase';

/** True when the account uses 2-step sign-in and this session has not. Supabase sets `aal2` after a correct authenticator code. */
export const needsSecondStep = (user: { twoStep?: boolean | null }, claims: Claims) => Boolean(user.twoStep) && claims.aal !== 'aal2';

/** The account behind an access token, once its profile is complete and every sign-in step is done. */
export async function signedInUser(token: string) {
  const claims = await verifyAccessToken(token);
  const user = await User.findOne({ authId: claims.sub }).lean();
  if (!user) throw new HttpError(403, 'Finish creating your account first', 'PROFILE_REQUIRED');
  if (needsSecondStep(user, claims)) throw new HttpError(403, 'Finish the second sign-in step first', 'TWO_STEP_REQUIRED');
  return { user, claims };
}
