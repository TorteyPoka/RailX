import { FormEvent, useState } from 'react';

/** Runs one form action at a time and keeps its error message. */
export function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (task: () => Promise<unknown>) => {
    setBusy(true); setError(null);
    try { await task(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  const onSubmit = (task: () => Promise<unknown>) => (e: FormEvent) => { e.preventDefault(); void run(task); };
  return { busy, error, setError, run, onSubmit };
}
