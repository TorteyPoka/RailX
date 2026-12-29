import { useState } from 'react';
import { api } from '../../core/api';
import { useAuth } from '../../core/auth';
import type { User } from '../../core/types';
import Icon from '../../ui/Icon';
import { ErrorText, toast } from '../../ui/feedback';
import { useTask } from '../../ui/useTask';
import AuthLayout from './AuthLayout';

/** The last step of signing up, once the email is confirmed. */
export default function CompleteProfile() {
  const { setUser, logout } = useAuth();
  const [role, setRole] = useState<'passenger' | 'driver'>('passenger');
  const [form, setForm] = useState({ name: '', phone: '', nid: '', dateOfBirth: '' });
  const { busy, error, onSubmit } = useTask();
  const field = (key: keyof typeof form) => ({ value: form[key], onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }), required: true });

  const submit = onSubmit(async () => {
    const { user } = await api<{ user: User }>('/auth/profile', { method: 'POST', body: { ...form, role } });
    toast(`Welcome! Your username is ${user.username}`);
    setUser(user);
  });

  return (
    <AuthLayout title="Your details" intro="Your email is confirmed. This is the last step.">
      <form className="stack" onSubmit={submit}>
        <div className="segmented" role="group" aria-label="I am a">
          <button type="button" aria-pressed={role === 'passenger'} onClick={() => setRole('passenger')}><Icon name="ticket" />Passenger</button>
          <button type="button" aria-pressed={role === 'driver'} onClick={() => setRole('driver')}><Icon name="train" />Train Master</button>
        </div>
        <label>Full name<input {...field('name')} autoComplete="name" minLength={2} maxLength={80} /></label>
        <label>Contact number<input {...field('phone')} type="tel" autoComplete="tel" placeholder="01712345678" /></label>
        <label>NID number<input {...field('nid')} inputMode="numeric" autoComplete="off" placeholder="10, 13 or 17 digits" maxLength={24} /></label>
        <label>Date of birth<input {...field('dateOfBirth')} type="date" min="1900-01-01" /></label>
        <p className="muted small">Demo check: the NID is not confirmed with the Election Commission. Use a made-up number, not your real NID.</p>
        {error && <ErrorText>{error}</ErrorText>}
        <button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Create account'}</button>
      </form>
      <p className="auth-switch muted">Not you? <button type="button" className="link" onClick={logout}>Log out</button></p>
    </AuthLayout>
  );
}
