import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { check, supabase } from '../../core/supabase';
import type { User } from '../../core/types';
import { ErrorText, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import CodeInput from '../auth/CodeInput';
import { enterAuthenticatorCode } from '../auth/totp';

async function removeUnfinished() {
  const { auth } = await supabase();
  const { all } = check(await auth.mfa.listFactors());
  for (const f of all) if (f.status === 'unverified') check(await auth.mfa.unenroll({ factorId: f.id }));
}

/** Turns 2-step sign-in with an authenticator app on or off. */
export default function SecondStep({ user }: { user: User }) {
  const { setUser, config } = useAuth();
  const [setup, setSetup] = useState<{ factorId: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const { busy, error, setError, run, onSubmit } = useTask();

  const reset = () => { setSetup(null); setCode(''); setError(null); };
  const start = () => run(async () => {
    await removeUnfinished();
    const { auth } = await supabase();
    const f = check(await auth.mfa.enroll({ factorType: 'totp', issuer: 'RailX', friendlyName: 'Authenticator app' }));
    if (f) setSetup({ factorId: f.id, qr: f.totp.qr_code, secret: f.totp.secret });
  });
  const turnOff = () => run(async () => {
    const r = await api<{ user: User }>('/account/two-step', { method: 'DELETE' });
    setUser(r.user); toast('2-step sign-in is off');
  });
  const submit = onSubmit(async () => {
    if (!setup) return;
    await enterAuthenticatorCode(code, setup.factorId);
    const r = await api<{ user: User }>('/account/two-step', { method: 'PUT' });
    setUser(r.user); reset(); toast('2-step sign-in is on');
  });

  return (
    <div className="stack">
      <form className="card stack" onSubmit={submit}>
        <div className="row between"><h2>2-step sign-in</h2><span className={`badge ${user.twoStep ? 'green' : 'grey'}`}>{user.twoStep ? 'On' : 'Off'}</span></div>
        {user.twoStep ? (
          <>
            <p>After your password you also enter a code from your authenticator app.</p>
            {error && <ErrorText>{error}</ErrorText>}
            <button type="button" className="btn secondary" disabled={busy} onClick={turnOff}>Turn off</button>
          </>
        ) : setup ? (
          <>
            <p className="muted">Scan this with Google Authenticator or a similar app, then enter the code it shows.</p>
            <img className="qr" src={setup.qr} alt="QR code for your authenticator app" />
            <p className="muted small">Cannot scan it? Enter this key: <strong className="secret">{setup.secret}</strong></p>
            <CodeInput value={code} onChange={setCode} />
            {error && <ErrorText>{error}</ErrorText>}
            <button className="btn" disabled={busy}>{busy ? 'Please wait…' : 'Turn on'}</button>
            <button type="button" className="link center" onClick={reset}>Cancel</button>
          </>
        ) : (
          <>
            <p className="muted">Optional. Protects your account even if someone learns your password.</p>
            {error && <ErrorText>{error}</ErrorText>}
            <button type="button" className="btn secondary" disabled={busy} onClick={start}>Use an authenticator app</button>
          </>
        )}
      </form>
      {user.twoStep && config?.backupEmail && <BackupEmail user={user} />}
    </div>
  );
}

/** A second address that can receive a sign-in code when the authenticator app is not at hand. */
function BackupEmail({ user }: { user: User }) {
  const { setUser } = useAuth();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const { busy, error, run, onSubmit } = useTask();
  const submit = onSubmit(async () => {
    if (!sent) {
      await api('/account/backup-email', { method: 'POST', body: { email } });
      return setSent(true);
    }
    const r = await api<{ user: User }>('/account/backup-email/verify', { method: 'POST', body: { code } });
    setUser(r.user); setSent(false); setEmail(''); setCode(''); toast('Backup email saved');
  });
  const remove = () => run(async () => {
    const r = await api<{ user: User }>('/account/backup-email', { method: 'DELETE' });
    setUser(r.user); toast('Backup email removed');
  });
  return (
    <form className="card stack" onSubmit={submit}>
      <div className="row between"><h2>Backup email</h2><span className={`badge ${user.backupEmail ? 'green' : 'grey'}`}>{user.backupEmail ? 'On' : 'Off'}</span></div>
      <p className="muted">{user.backupEmail ? <>If you cannot use your app, we can email a code to <strong>{user.backupEmail}</strong>.</> : 'Add another email address, so you can still sign in if you lose your authenticator app.'}</p>
      {!user.backupEmail && <label>Backup email<input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setSent(false); setCode(''); }} required /></label>}
      {!user.backupEmail && sent && <CodeInput value={code} onChange={setCode} />}
      {error && <ErrorText>{error}</ErrorText>}
      {user.backupEmail
        ? <button type="button" className="btn secondary" disabled={busy} onClick={remove}>Remove</button>
        : <button className="btn" disabled={busy}>{busy ? 'Please wait…' : sent ? 'Save' : 'Email me a code'}</button>}
    </form>
  );
}
