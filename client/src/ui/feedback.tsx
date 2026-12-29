import type { ReactNode } from 'react';
import Icon from './Icon';

/** A short confirmation that survives page changes and removes itself. */
export function toast(message: string) {
  document.querySelectorAll('.toast').forEach((old) => old.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = `✓ ${message}`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}

export const Loading = ({ label = 'Loading…', cards = 2 }: { label?: string; cards?: number }) => (
  <div className="stack" aria-busy="true">
    <span className="sr">{label}</span>
    {Array.from({ length: cards }, (_, i) => <div key={i} className="skeleton" />)}
  </div>
);

export const ErrorText = ({ children }: { children: string }) => (
  <p className="error" role="alert"><Icon name="alert" /> {children}</p>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="card empty"><Icon name="train" size={40} /><div>{children}</div></div>
);

export const PageHead = ({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) => (
  <div className="page-head"><div><h1>{title}</h1><p className="muted">{children}</p></div>{action}</div>
);

export const Route = ({ from, to }: { from: string; to: string }) => (
  <strong className="route"><span>{from}</span><Icon name="arrow" /><span>{to}</span></strong>
);
