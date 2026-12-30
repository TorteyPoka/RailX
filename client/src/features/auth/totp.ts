import { check, supabase } from '../../core/supabase';

export const authenticator = async () => check(await (await supabase()).auth.mfa.listFactors()).totp[0] ?? null;

/** Checks an authenticator code with Supabase, which then marks this session as fully signed in. */
export async function enterAuthenticatorCode(code: string, factorId?: string): Promise<void> {
  const id = factorId ?? (await authenticator())?.id;
  if (!id) throw new Error('No authenticator app is set up for this account.');
  check(await (await supabase()).auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() }));
}
