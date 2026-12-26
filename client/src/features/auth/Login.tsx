import { FormEvent, useState } from 'react';
import { useAuth } from '../../core/auth';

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
    <form className="card stack narrow" onSubmit={submit}>
      <h2>{mode === 'login' ? 'Sign in to RailX' : 'Create account'}</h2>
      {mode === 'register' && (
        <label>I am a
          <select value={role} onChange={(e) => setRole(e.target.value as 'passenger' | 'driver')}>
            <option value="passenger">Passenger</option>
            <option value="driver">Train Master (driver)</option>
          </select>
        </label>
      )}
      {mode === 'register' && <label>Name<input value={name} onChange={(e) => setName(e.target.value)} required minLength={2} /></label>}
      <label>Email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'register' ? 8 : 1} /></label>
      {error && <p className="error">{error}</p>}
      <button className="btn" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Register'}</button>
      <button type="button" className="link" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Register' : 'Have an account? Sign in'}
      </button>
      <p className="muted small">Demo logins: seller@railx.test, buyer@railx.test (passengers), driver@railx.test (Train Master), admin@railx.test. Password: the <code>SEED_PASSWORD</code> set on the server.</p>
    </form>
  );
}
