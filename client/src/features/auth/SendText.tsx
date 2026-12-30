import { useEffect, useRef } from 'react';
import { useAuth } from '../../core/auth';
import type { PhoneCheck } from '../../core/types';

/** Shows the text to send and watches for its arrival. `useAuth` then changes, which moves the page on. */
export default function SendText({ check, onExpired }: { check: PhoneCheck; onExpired: () => void }) {
  const { refresh } = useAuth();
  const expired = useRef(onExpired);
  expired.current = onExpired;

  useEffect(() => {
    const timer = setInterval(() => {
      if (Date.now() > Date.parse(check.expiresAt)) { clearInterval(timer); expired.current(); }
      else if (!document.hidden) refresh().catch(() => {});
    }, 3000);
    // Coming back from the messages app should not wait for the next round.
    const back = () => { if (!document.hidden) refresh().catch(() => {}); };
    document.addEventListener('visibilitychange', back);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', back); };
  }, [check, refresh]);

  return (
    <div className="stack">
      <p>Send this text from {check.from ? <strong>{check.from}</strong> : 'that number'}:</p>
      <dl className="kv sms"><dt>To</dt><dd>{check.number}</dd><dt>Message</dt><dd>{check.message}</dd></dl>
      {/* Phones open their messages app with the text filled in. `?&` works on both Android and iPhone. */}
      <a className="btn" href={`sms:${check.number}?&body=${encodeURIComponent(check.message)}`}>Open messages</a>
      <p className="muted small" role="status">Waiting for your text. This page moves on by itself. Your normal SMS rate applies. Never send a RailX code that someone else gave you.</p>
    </div>
  );
}
