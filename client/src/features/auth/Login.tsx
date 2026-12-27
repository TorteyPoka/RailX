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
    <div className="hero">
      <section className="hero-art">
        <h1>Know where your train is</h1>
        <ul>
          <li><Icon name="pin" />Live position from the Train Master</li>
          <li><Icon name="clock" />Delays and arrival times as they change</li>
          <li><Icon name="swap" />Resell a ticket for what you paid, or less</li>
        </ul>
        <div className="track" /><div className="runner"><Icon name="train" size={34} /></div>
      </section>
      <form className="card stack narrow" onSubmit={submit}>
        <h2>{mode === 'login' ? 'Sign in to RailX' : 'Create account'}</h2>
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
        <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Register'}<Icon name="arrow" /></button>
        <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'New here? Register' : 'Have an account? Sign in'}
        </button>
        <p className="muted small">Demo logins: seller@railx.test, buyer@railx.test (passengers), driver@railx.test (Train Master), admin@railx.test. Password: the <code>SEED_PASSWORD</code> set on the server.</p>
      </form>
    </div>
  );
}
