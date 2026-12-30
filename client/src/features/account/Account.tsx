import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import type { User } from '../../core/types';
import { ErrorText, PageHead, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import SecondStep from './SecondStep';

export default function Account() {
  const { user } = useAuth();
  if (!user) return null;
  return (
    <div className="stack">
      <PageHead title="Account">{user.name}, {user.email}</PageHead>
      <div className="split">
        <div className="stack">
          <Username user={user} />
          <Phone user={user} />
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
  const { busy, error, onSubmit } = useTask();
  const submit = onSubmit(async () => {
    const r = await api<{ user: User }>('/account/phone', { method: 'PUT', body: { phone } });
    setUser(r.user); setPhone(r.user.phone ?? ''); toast('Contact number saved');
  });
  return (
    <form className="card stack" onSubmit={submit}>
      <h2>Contact number</h2>
      <label>Mobile number<input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" required /></label>
      {error && <ErrorText>{error}</ErrorText>}
      <button className="btn" disabled={busy || phone === user.phone}>Save</button>
    </form>
  );
}
