import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { ErrorText } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';
import CodeInput from './CodeInput';
import { enterAuthenticatorCode } from './totp';

/** The second sign-in step, for accounts that turned it on. */
export default function TwoStep({ backupEmail }: { backupEmail: string | null }) {
  const { refresh, logout } = useAuth();
  const [code, setCode] = useState('');
  const [byEmail, setByEmail] = useState(false);
  const { busy, error, setError, run, onSubmit } = useTask();
  const submit = onSubmit(async () => {
    if (byEmail) await api('/auth/backup-code/verify', { method: 'POST', body: { code } });
    else await enterAuthenticatorCode(code);
    await refresh();
  });
  const sendBackup = () => run(async () => { await api('/auth/backup-code', { method: 'POST' }); setByEmail(true); setCode(''); });
  const useApp = () => { setByEmail(false); setCode(''); setError(null); };

  return (
    <AuthLayout title="2-step sign-in" intro={byEmail ? `Enter the code we sent to ${backupEmail}.` : 'Enter the code from your authenticator app.'}>
      <form className="stack" onSubmit={submit}>
        <CodeInput value={code} onChange={setCode} />
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
        {backupEmail && <button type="button" className="link center" disabled={busy} onClick={sendBackup}>{byEmail ? 'Send a new code' : 'Email a code to my backup address'}</button>}
        {byEmail && <button type="button" className="link center" disabled={busy} onClick={useApp}>Use my authenticator app</button>}
      </form>
      <p className="auth-switch muted">Not you? <button type="button" className="link" onClick={logout}>Log out</button></p>
    </AuthLayout>
  );
}
