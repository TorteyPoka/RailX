import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import { ErrorText } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';
import CodeInput from './CodeInput';
import { enterAuthenticatorCode } from './totp';

/** The second sign-in step, for accounts that turned it on. */
export default function TwoStep({ method, sentTo }: { method: 'totp' | 'phone' | 'email'; sentTo: string | null }) {
  const { refresh, logout } = useAuth();
  const [sent, setSent] = useState(method === 'totp');
  const [code, setCode] = useState('');
  const { busy, error, run, onSubmit } = useTask();

  const send = () => run(async () => { await api('/auth/two-step/send', { method: 'POST' }); setSent(true); });
  const submit = onSubmit(async () => {
    if (method === 'totp') await enterAuthenticatorCode(code);
    await api('/auth/two-step/verify', { method: 'POST', body: { code } });
    await refresh();
  });

  return (
    <AuthLayout title="2-step sign-in" intro={method === 'totp' ? 'Enter the code from your authenticator app.' : `${sent ? 'We sent' : 'We will send'} a code to ${sentTo}.`}>
      <form className="stack" onSubmit={submit}>
        {sent && <CodeInput value={code} onChange={setCode} />}
        {error && <ErrorText>{error}</ErrorText>}
        {sent ? <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
          : <button type="button" className="btn" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send code'}</button>}
        {sent && method !== 'totp' && <button type="button" className="link center" disabled={busy} onClick={send}>Send a new code</button>}
      </form>
      <p className="auth-switch muted">Not you? <button type="button" className="link" onClick={logout}>Log out</button></p>
    </AuthLayout>
  );
}
