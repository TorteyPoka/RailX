import { FormEvent, useState } from 'react';
import { useAuth } from '../../core/auth';
import Icon from '../../ui/Icon';
import { ErrorText } from '../../ui/feedback';

export default function Login() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [role, setRole] = useState<'passenger' | 'driver'>('passenger');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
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
          <h2>{mode === 'login' ? 'Sign in' : 'Create your account'}</h2>
          <p className="muted">{mode === 'login' ? 'Use the email you registered with.' : 'Choose how you will use RailX.'}</p>
        </div>
        {mode === 'register' && (
          <div className="segmented" role="group" aria-label="I am a">
            <button type="button" aria-pressed={role === 'passenger'} onClick={() => setRole('passenger')}><Icon name="ticket" />Passenger</button>
            <button type="button" aria-pressed={role === 'driver'} onClick={() => setRole('driver')}><Icon name="train" />Train Master</button>
          </div>
        )}
        {mode === 'register' && <label>Name<input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required minLength={2} /></label>}
        <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
        <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 8 : 1} /></label>
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <p className="auth-switch muted">
          {mode === 'login' ? 'New to RailX?' : 'Already have an account?'}{' '}
          <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
      </form>
    </div>
  );
}
