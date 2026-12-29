import type { ReactNode } from 'react';
import { className, clock, day, money } from '../../core/format';
import type { StopTime, TicketView } from '../../core/types';
import Icon from '../../ui/Icon';

/** The printed part of a ticket: train, journey and seat. `aside` sits in the top corner. */
export default function TicketFace({ ticket: t, aside, boarding, arrival, extra = [] }: {
  ticket: TicketView; aside: ReactNode; boarding?: StopTime | null; arrival?: StopTime | null; extra?: [label: string, value: string][];
}) {
  const facts: [string, string][] = [
    ['Date', day(t.departureTime)], ['Class', className(t.seatClass)], ['Seat', t.seat], ['Ticket price', money(t.originalPrice)], ...extra,
  ];
  return (
    <>
      <div className="row between top-align">
        <div><h2>{t.train.name}</h2><div className="muted small">Train {t.train.number}</div></div>
        {aside}
      </div>
      <div className="journey">
        <div><strong>{t.from}</strong><time>{clock(boarding?.expectedDeparture ?? t.departureTime)}</time></div>
        <div className="journey-line"><Icon name="train" size={20} /><span className="sr">to</span></div>
        <div><strong>{t.to}</strong>{arrival && <time>{clock(arrival.expectedArrival)}</time>}</div>
      </div>
      <div className="tear" />
      <dl className="facts">
        {facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
    </>
  );
}
