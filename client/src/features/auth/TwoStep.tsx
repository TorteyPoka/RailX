import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import type { PhoneCheck } from '../../core/types';
import { ErrorText } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';
import CodeInput from './CodeInput';
import SendText from './SendText';
import { enterAuthenticatorCode } from './totp';

/** The second sign-in step, for accounts that turned it on. */
export default function TwoStep({ method, sentTo }: { method: 'totp' | 'phone' | 'email'; sentTo: string | null }) {
  const { refresh, logout } = useAuth();
  const [started, setStarted] = useState(method === 'totp');
  const [check, setCheck] = useState<PhoneCheck | null>(null);
  const [code, setCode] = useState('');
  const { busy, error, run, onSubmit } = useTask();

  const start = () => run(async () => {
    setCheck(await api<PhoneCheck>('/auth/two-step/send', { method: 'POST' }) ?? null);
    setStarted(true);
  });
  const submit = onSubmit(async () => {
    if (method === 'totp') await enterAuthenticatorCode(code);
    await api('/auth/two-step/verify', { method: 'POST', body: { code } });
    await refresh();
  });

  const intro = {
    totp: 'Enter the code from your authenticator app.',
    phone: `Send RailX a text from your number ending in ${sentTo?.slice(-3)}.`,
    email: `${started ? 'We sent' : 'We will send'} a code to ${sentTo}.`,
  }[method];

  return (
    <AuthLayout title="2-step sign-in" intro={intro}>
      <form className="stack" onSubmit={submit}>
        {check ? <SendText check={check} onExpired={start} /> : started && <CodeInput value={code} onChange={setCode} />}
        {error && <ErrorText>{error}</ErrorText>}
        {!started && <button type="button" className="btn" disabled={busy} onClick={start}>{busy ? 'Please wait…' : method === 'phone' ? 'Show the text to send' : 'Send code'}</button>}
        {started && !check && <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>}
        {started && method === 'email' && <button type="button" className="link center" disabled={busy} onClick={start}>Send a new code</button>}
      </form>
      <p className="auth-switch muted">Not you? <button type="button" className="link" onClick={logout}>Log out</button></p>
    </AuthLayout>
  );
}
