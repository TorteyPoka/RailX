import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../core/auth';
import { check, linkError, supabase } from '../../core/supabase';
import { ErrorText, Loading, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';
import CodeInput from './CodeInput';
import { authenticator, enterAuthenticatorCode } from './totp';

/** Opened from the link in a password reset email, which signs the person in. */
export default function ResetPassword() {
  const { logout } = useAuth();
  const nav = useNavigate();
  const [state, setState] = useState<'loading' | 'no-link' | 'ready'>('loading');
  const [needsCode, setNeedsCode] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, onSubmit } = useTask();

  useEffect(() => {
    (async () => {
      const { auth } = await supabase();
      const { session } = check(await auth.getSession());
      if (!session) return setState('no-link');
      // Supabase asks for the authenticator code before it changes the password of an account that has one.
      const { currentLevel } = check(await auth.mfa.getAuthenticatorAssuranceLevel());
      setNeedsCode(currentLevel !== 'aal2' && Boolean(await authenticator()));
      setState('ready');
    })().catch(() => setState('no-link'));
  }, []);

  const submit = onSubmit(async () => {
    const { auth } = await supabase();
    if (needsCode) { await enterAuthenticatorCode(code); setNeedsCode(false); }
    check(await auth.updateUser({ password }));
    // Signs out every device, in case someone else knew the old password.
    await auth.signOut({ scope: 'global' });
    await logout();
    toast('Password changed. Sign in with the new one.');
    nav('/login', { replace: true });
  });

  if (state === 'loading') return <div className="pad"><Loading /></div>;
  return (
    <AuthLayout title="Set a new password" intro={state === 'ready' ? 'You will be signed out everywhere else.' : 'This page needs the link from your reset email.'}>
      {state === 'no-link' ? (
        <>{linkError && <ErrorText>{linkError}</ErrorText>}<button className="btn" onClick={() => nav('/login', { replace: true })}>Back to sign in</button></>
      ) : (
        <form className="stack" onSubmit={submit}>
          {needsCode && <CodeInput value={code} onChange={setCode} />}
          <label>New password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required minLength={8} maxLength={72} /></label>
          {error && <ErrorText>{error}</ErrorText>}
          <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save password'}</button>
        </form>
      )}
    </AuthLayout>
  );
}
