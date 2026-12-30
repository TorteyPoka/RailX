import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { check, supabase } from '../../core/supabase';
import type { User } from '../../core/types';
import { ErrorText, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import CodeInput from '../auth/CodeInput';
import { enterAuthenticatorCode } from '../auth/totp';

type Setup = { kind: 'totp'; factorId: string; qr: string; secret: string } | { kind: 'email'; sent: boolean };
const LABEL = { totp: 'enter a code from your authenticator app', phone: 'send us a text from your phone', email: 'enter a code we email you' };

async function removeAuthenticators(which: 'all' | 'unfinished') {
  const { auth } = await supabase();
  const { all } = check(await auth.mfa.listFactors());
  for (const f of all) if (which === 'all' || f.status === 'unverified') check(await auth.mfa.unenroll({ factorId: f.id }));
}

/** Turns 2-step sign-in on or off. One method is used at a time. */
export default function SecondStep({ user }: { user: User }) {
  const { config, setUser } = useAuth();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const { busy, error, setError, run, onSubmit } = useTask();

  const reset = () => { setSetup(null); setCode(''); setError(null); };
  const turnedOn = (r: { user: User }) => { setUser(r.user); reset(); toast('2-step sign-in is on'); };

  const startApp = () => run(async () => {
    await removeAuthenticators('unfinished');
    const { auth } = await supabase();
    const f = check(await auth.mfa.enroll({ factorType: 'totp', issuer: 'RailX', friendlyName: 'Authenticator app' }));
    if (!f) return;
    setSetup({ kind: 'totp', factorId: f.id, qr: f.totp.qr_code, secret: f.totp.secret });
  });
  const usePhone = () => run(async () => turnedOn(await api('/account/two-step', { method: 'PUT', body: { method: 'phone' } })));
  const turnOff = () => run(async () => {
    const r = await api<{ user: User }>('/account/two-step', { method: 'DELETE' });
    setUser(r.user); toast('2-step sign-in is off');
    if (user.twoStep === 'totp') await removeAuthenticators('all');
  });
  const submit = onSubmit(async () => {
    if (setup?.kind === 'totp') {
      await enterAuthenticatorCode(code, setup.factorId);
      turnedOn(await api('/account/two-step', { method: 'PUT', body: { method: 'totp' } }));
    } else if (setup?.kind === 'email' && !setup.sent) {
      await api('/account/two-step/email', { method: 'POST', body: { email } });
      setSetup({ kind: 'email', sent: true });
    } else turnedOn(await api('/account/two-step/email/verify', { method: 'POST', body: { code } }));
  });

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="row between"><h2>2-step sign-in</h2><span className={`badge ${user.twoStep ? 'green' : 'grey'}`}>{user.twoStep ? 'On' : 'Off'}</span></div>
      {user.twoStep ? (
        <>
          <p>After your password you also {LABEL[user.twoStep]}{user.twoStep === 'email' && ` (${user.twoStepEmail})`}.</p>
          {error && <ErrorText>{error}</ErrorText>}
          <button type="button" className="btn secondary" disabled={busy} onClick={turnOff}>Turn off</button>
        </>
      ) : setup ? (
        <>
          {setup.kind === 'totp' && (
            <>
              <p className="muted">Scan this with Google Authenticator or a similar app, then enter the code it shows.</p>
              <img className="qr" src={setup.qr} alt="QR code for your authenticator app" />
              <p className="muted small">Cannot scan it? Enter this key: <strong className="secret">{setup.secret}</strong></p>
            </>
          )}
          {setup.kind === 'email' && <label>Second email<input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setSetup({ kind: 'email', sent: false }); }} required /></label>}
          {(setup.kind === 'totp' || setup.sent) && <CodeInput value={code} onChange={setCode} />}
          {error && <ErrorText>{error}</ErrorText>}
          <button className="btn" disabled={busy}>{busy ? 'Please wait…' : setup.kind === 'email' && !setup.sent ? 'Email me a code' : 'Turn on'}</button>
          <button type="button" className="link center" onClick={reset}>Cancel</button>
        </>
      ) : (
        <>
          <p className="muted">Optional. Protects your account even if someone learns your password.</p>
          {error && <ErrorText>{error}</ErrorText>}
          <button type="button" className="btn secondary" disabled={busy} onClick={startApp}>Use an authenticator app</button>
          {config?.phone && <button type="button" className="btn secondary" disabled={busy || !user.phoneVerified} onClick={usePhone}>{user.phoneVerified ? 'Use my phone number' : 'Use my phone number (verify it first)'}</button>}
          {config?.secondEmail && <button type="button" className="btn secondary" disabled={busy} onClick={() => setSetup({ kind: 'email', sent: false })}>Use a second email</button>}
        </>
      )}
    </form>
  );
}
