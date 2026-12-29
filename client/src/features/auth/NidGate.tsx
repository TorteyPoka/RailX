import { FormEvent, ReactNode, useState } from 'react';
import { useAuth } from '../../core/auth';
import { ErrorText, toast } from '../../ui/feedback';

/** Shows the NID form in place of its children until the passenger's NID is verified. */
export default function NidGate({ when = true, children }: { when?: boolean; children: JSX.Element }): ReactNode {
  const { user } = useAuth();
  return when && user && !user.nidLast4 ? <NidForm /> : children;
}

function NidForm() {
  const { verifyNid } = useAuth();
  const [nid, setNid] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setError(null);
    try { await verifyNid(nid, dateOfBirth); toast('NID verified'); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  };

  return (
    <form className="card fields page" onSubmit={submit}>
      <div className="full stack">
        <h2>Verify your NID</h2>
        <p className="muted">You do this once, before you add, resell or buy a ticket.</p>
      </div>
      <label>NID number<input value={nid} onChange={(e) => setNid(e.target.value)} inputMode="numeric" autoComplete="off" placeholder="10, 13 or 17 digits" maxLength={24} required /></label>
      <label>Date of birth<input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} min="1900-01-01" required /></label>
      <p className="muted small full">Demo check: this is not confirmed with the Election Commission. Use a made-up number, not your real NID.</p>
      {error && <div className="full"><ErrorText>{error}</ErrorText></div>}
      <button className="btn full" disabled={busy}>{busy ? 'Checking…' : 'Verify NID'}</button>
    </form>
  );
}
