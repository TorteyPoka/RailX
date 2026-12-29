import { useEffect, useRef, useState } from 'react';
import { api } from '../../core/api';
import { ErrorText } from '../../ui/feedback';

interface GoogleId {
  initialize(options: { client_id: string; callback: (r: { credential: string }) => void }): void;
  renderButton(parent: HTMLElement, options: Record<string, string | number>): void;
}
declare global { interface Window { google?: { accounts: { id: GoogleId } } } }

let ready: Promise<string | null> | null = null;
/** Resolves to the client ID once Google's script has loaded, or null when Google sign-in is not set up. */
const loadGoogle = () => (ready ??= (async () => {
  const { googleClientId } = await api<{ googleClientId: string | null }>('/auth/config');
  if (!googleClientId) return null;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Google sign-in could not load. Use your email and password, or reload the page.'));
    document.head.append(script);
  });
  return googleClientId;
})().catch((e) => { ready = null; throw e; }));

export default function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Google keeps the first callback it is given, so that one always calls the newest handler.
  const handler = useRef(onCredential);
  handler.current = onCredential;

  useEffect(() => { loadGoogle().then(setClientId).catch((e: Error) => setError(e.message)); }, []);
  useEffect(() => {
    if (!clientId || !box.current) return;
    const { id } = window.google!.accounts;
    id.initialize({ client_id: clientId, callback: (r) => handler.current(r.credential) });
    id.renderButton(box.current, { theme: 'outline', size: 'large', text: 'continue_with', width: Math.min(400, box.current.clientWidth) });
  }, [clientId]);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!clientId) return null;
  return <><div className="google" ref={box} /><div className="or">or</div></>;
}
