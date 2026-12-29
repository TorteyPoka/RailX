import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import type { User } from '../../core/types';
import { ErrorText, PageHead, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import CodeInput from '../auth/CodeInput';
import SecondStep from './SecondStep';

export default function Account() {
  const { user, config } = useAuth();
  if (!user) return null;
  return (
    <div className="stack">
      <PageHead title="Account">{user.name}, {user.email}</PageHead>
      <div className="split">
        <div className="stack">
          <Username user={user} />
          {config?.phone && <Phone user={user} />}
        </div>
        <SecondStep user={user} />
      </div>
    </div>
  );
}

function Username({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [username, setUsername] = useState(user.username ?? '');
  const { busy, error, onSubmit } = useTask();
  const submit = onSubmit(async () => {
    const r = await api<{ user: User }>('/account/username', { method: 'PUT', body: { username } });
    setUser(r.user); setUsername(r.user.username ?? ''); toast('Username saved');
  });
  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Username</h2>
      <label>You can sign in with it<input value={username} onChange={(e) => setUsername(e.target.value)} autoCapitalize="none" autoComplete="off" required minLength={3} maxLength={20} /></label>
      {error && <ErrorText>{error}</ErrorText>}
      <button className="btn" disabled={busy || username === user.username}>Save</button>
    </form>
  );
}

function Phone({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [phone, setPhone] = useState(user.phone ?? '');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const { busy, error, onSubmit } = useTask();
  const done = (next: User) => { setUser(next); setPhone(next.phone ?? ''); setSent(false); setCode(''); toast('Phone number verified'); };
  const submit = onSubmit(async () => {
    const r = await api<{ user: User } | undefined>(sent ? '/account/phone/verify' : '/account/phone', { method: 'POST', body: sent ? { phone, code } : { phone } });
    if (r) done(r.user); else setSent(true);
  });
  const current = user.phoneVerified && phone === user.phone;
  return (
    <form className="card stack" onSubmit={submit}>
      <div className="row between"><h2>Phone number</h2><span className={`badge ${user.phoneVerified ? 'green' : 'grey'}`}>{user.phoneVerified ? 'Verified' : 'Not verified'}</span></div>
      <p className="muted small">Once it is verified you can sign in with it.</p>
      <label>Mobile number<input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setSent(false); }} required /></label>
      {sent && <CodeInput value={code} onChange={setCode} />}
      {error && <ErrorText>{error}</ErrorText>}
      <button className="btn" disabled={busy || current}>{busy ? 'Please wait…' : sent ? 'Verify number' : 'Text me a code'}</button>
    </form>
  );
}
