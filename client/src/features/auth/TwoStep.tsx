import { useState } from 'react';
import { useAuth } from '../../core/auth';
import { ErrorText } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';
import CodeInput from './CodeInput';
import { enterAuthenticatorCode } from './totp';

/** The second sign-in step, for accounts that turned it on. */
export default function TwoStep() {
  const { refresh, logout } = useAuth();
  const [code, setCode] = useState('');
  const { busy, error, onSubmit } = useTask();
  const submit = onSubmit(async () => { await enterAuthenticatorCode(code); await refresh(); });

  return (
    <AuthLayout title="2-step sign-in" intro="Enter the code from your authenticator app.">
      <form className="stack" onSubmit={submit}>
        <CodeInput value={code} onChange={setCode} />
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Continue'}</button>
      </form>
      <p className="auth-switch muted">Not you? <button type="button" className="link" onClick={logout}>Log out</button></p>
    </AuthLayout>
  );
}
