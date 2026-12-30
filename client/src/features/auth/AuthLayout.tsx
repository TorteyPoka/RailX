import type { ReactNode } from 'react';
import Icon from '../../ui/Icon';

export default function AuthLayout({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <div className="auth">
      <section className="auth-brand">
        <div className="brand"><Icon name="train" size={28} />RailX</div>
        <div className="auth-pitch">
          <h1>Know where your train is</h1>
          <ul className="stops">
            <li>Live position from the Train Master</li>
            <li>Delays and arrival times as they change</li>
            <li>Resell a ticket for what you paid, or less</li>
          </ul>
        </div>
      </section>
      <div className="auth-form stack">
        <div><h2>{title}</h2><p className="muted">{intro}</p></div>
        {children}
      </div>
    </div>
  );
}
