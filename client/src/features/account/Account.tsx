import { useEffect, useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import type { PhoneCheck, User } from '../../core/types';
import { ErrorText, PageHead, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import SendText from '../auth/SendText';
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
  const [phone, setPhone] = useState(user.phone ?? '');
  const [check, setCheck] = useState<PhoneCheck | null>(null);
  const { busy, error, run, onSubmit } = useTask();
  const start = async () => setCheck(await api<PhoneCheck>('/account/phone', { method: 'POST', body: { phone } }));
  const verified = user.phoneVerified && (check ? check.from === user.phone : phone === user.phone);
  useEffect(() => {
    if (check && verified) { setCheck(null); setPhone(user.phone ?? ''); toast('Phone number verified'); }
  }, [check, verified, user.phone]);
  return (
    <form className="card stack" onSubmit={onSubmit(start)}>
      <div className="row between"><h2>Phone number</h2><span className={`badge ${user.phoneVerified ? 'green' : 'grey'}`}>{user.phoneVerified ? 'Verified' : 'Not verified'}</span></div>
      <p className="muted small">Once it is verified you can sign in with it.</p>
      <label>Mobile number<input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setCheck(null); }} required /></label>
      {check && <SendText check={check} onExpired={() => run(start)} />}
      {error && <ErrorText>{error}</ErrorText>}
      {!check && <button className="btn" disabled={busy || verified}>{busy ? 'Please wait…' : 'Verify by text'}</button>}
    </form>
  );
}
