import { FormEvent, useCallback, useState } from 'react';
import { ApiError } from '../../core/api';
import { useAuth } from '../../core/auth';
import GoogleButton from './GoogleButton';
import Icon from '../../ui/Icon';
import { ErrorText } from '../../ui/feedback';

export default function Login() {
  const { login, register, google } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'passenger' | 'driver'>('passenger');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Set when Google has confirmed the person but RailX still needs one answer from them.
  const [pending, setPending] = useState<{ credential: string; need: 'role' | 'password' } | null>(null);

  const withGoogle = useCallback(async (credential: string, answer: { role?: 'passenger' | 'driver'; password?: string }) => {
    setBusy(true); setError(null);
    try { await google({ credential, ...answer }); }
    catch (err) {
      const code = err instanceof ApiError ? err.code : undefined;
      if (code === 'ROLE_REQUIRED') setPending({ credential, need: 'role' });
      else if (code === 'PASSWORD_REQUIRED') { setPassword(''); setPending({ credential, need: 'password' }); }
      else setError((err as Error).message);
    } finally { setBusy(false); }
  }, [google]);
  const onCredential = useCallback((credential: string) => withGoogle(credential, mode === 'register' ? { role } : {}), [withGoogle, mode, role]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return withGoogle(pending.credential, pending.need === 'role' ? { role } : { password });
    setBusy(true); setError(null);
    try { mode === 'login' ? await login(email, password) : await register(name, email, password, role); }
    catch (err) { setError((err as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <section className="auth-brand">
        <div className="brand"><Icon name="train" size={28} />RailX</div>
        <div className="auth-pitch">
          <h1>Know where your train is</h1>
          <ul className="stops">
            <li>Live position from the Train Master</li>
            <li>Delays and arrival times as they change</li>
            <li>Resell a ticket for what you paid, or less</li>
          </ul>
        </div>
      </section>
      <form className="auth-form stack" onSubmit={submit}>
        <div>
          <h2>{pending ? 'One more step' : mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          <p className="muted">
            {pending?.need === 'password' ? 'This email already has a RailX password. Enter it once to connect Google.'
              : pending || mode === 'register' ? 'Choose how you will use RailX.' : 'Use the email you registered with.'}
          </p>
        </div>
        {(pending ? pending.need === 'role' : mode === 'register') && (
          <div className="segmented" role="group" aria-label="I am a">
            <button type="button" aria-pressed={role === 'passenger'} onClick={() => setRole('passenger')}><Icon name="ticket" />Passenger</button>
            <button type="button" aria-pressed={role === 'driver'} onClick={() => setRole('driver')}><Icon name="train" />Train Master</button>
          </div>
        )}
        {!pending && <GoogleButton onCredential={onCredential} />}
        {!pending && mode === 'register' && <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} /></label>}
        {!pending && <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>}
        {pending?.need !== 'role' && <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} /></label>}
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : pending ? 'Continue' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <p className="auth-switch muted">
          {pending ? 'Not you?' : mode === 'login' ? 'New to RailX?' : 'Already have an account?'}{' '}
          <button type="button" className="link" onClick={() => { if (pending) setPending(null); else setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
            {pending ? 'Go back' : mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </form>
    </div>
  );
}
