import { useState } from 'react';
import { useAuth } from '../../core/auth';
import { check, linkError, supabase } from '../../core/supabase';
import { ErrorText, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';

type Mode = 'login' | 'register' | 'forgot' | 'sent';
const TITLES: Record<Mode, string> = { login: 'Sign in', register: 'Create your account', forgot: 'Reset your password', sent: 'Check your email' };

export default function Login() {
  const { config, login } = useAuth();
  const [mode, setMode] = useState<Mode>('login');
  const [resetting, setResetting] = useState(false);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, setError, run, onSubmit } = useTask();
  const go = (next: Mode) => { setMode(next); setError(null); };
  const email = identifier.trim();

  const submit = onSubmit(async () => {
    if (mode === 'login') {
      return login(identifier, password).catch((e) => {
        if (e.code === 'email_not_confirmed') { setResetting(false); setMode('sent'); } else throw e;
      });
    }
    const { auth } = await supabase();
    if (mode === 'register') check(await auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } }));
    else check(await auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset` }));
    setResetting(mode === 'forgot');
    setMode('sent');
  });
  const resend = () => run(async () => {
    const { auth } = await supabase();
    check(resetting
      ? await auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset` })
      : await auth.resend({ type: 'signup', email, options: { emailRedirectTo: window.location.origin } }));
    toast('Email sent again');
  });
  const google = () => run(async () => {
    const { auth } = await supabase();
    check(await auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } }));
  });

  const intro = {
    login: 'Use your email, username or verified phone number.',
    register: 'We will email you a link to confirm it is yours.',
    forgot: 'Enter the email you signed up with.',
    sent: resetting
      ? `If ${email} has an account, it will get a link to set a new password.`
      : `Open the link we sent to ${email} to go on. If you already have an account, sign in instead.`,
  }[mode];

  return (
    <AuthLayout title={TITLES[mode]} intro={intro}>
      {linkError && !error && mode === 'login' && <ErrorText>{`${linkError}. Ask for a new one.`}</ErrorText>}
      {mode === 'sent' ? (
        <>
          <p className="muted small">It can take a minute. Check your spam folder too.</p>
          {error && <ErrorText>{error}</ErrorText>}
          <button type="button" className="btn secondary" disabled={busy} onClick={resend}>Send it again</button>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          {config?.google && mode !== 'forgot' && (
            <><button type="button" className="btn secondary" disabled={busy} onClick={google}>Continue with Google</button><div className="or">or</div></>
          )}
          {mode === 'login'
            ? <label>Email, username or phone<input value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="username" autoCapitalize="none" required /></label>
            : <label>Email<input type="email" value={identifier} onChange={(e) => setIdentifier(e.target.value)} autoComplete="email" required /></label>}
          {mode !== 'forgot' && (
            <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} maxLength={72} /></label>
          )}
          {error && <ErrorText>{error}</ErrorText>}
          <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : mode === 'register' ? 'Continue' : 'Email me a link'}</button>
          {mode === 'login' && <button type="button" className="link center" onClick={() => go('forgot')}>Forgot your password?</button>}
        </form>
      )}
      <p className="auth-switch muted">
        {mode === 'login' ? 'New to RailX?' : mode === 'register' ? 'Already have an account?' : ''}{' '}
        <button type="button" className="link" onClick={() => go(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'Create an account' : mode === 'register' ? 'Sign in' : 'Back to sign in'}
        </button>
      </p>
    </AuthLayout>
  );
}
