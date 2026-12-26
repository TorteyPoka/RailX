import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './core/auth';
import { closeSocket } from './core/socket';
import type { Role } from './core/types';
import Admin from './features/admin/Admin';
import Login from './features/auth/Login';
import Marketplace from './features/resale/Marketplace';
import MyTickets from './features/resale/MyTickets';
import ListTicket from './features/resale/ListTicket';
import TicketDetail from './features/resale/TicketDetail';

const DriverTracker = lazy(() => import('./features/tracking/DriverTracker'));
const Trains = lazy(() => import('./features/tracking/Trains'));

const HOME: Record<Role, string> = { passenger: '/', driver: '/drive', admin: '/admin' };

function Guard({ roles, children }: { roles: Role[]; children: JSX.Element }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return roles.includes(user.role) ? children : <Navigate to={HOME[user.role]} replace />;
}

function Shell() {
  const { user, loading, error, logout } = useAuth();
  if (loading) return <p className="pad">Loading…</p>;
  if (error) return <div className="pad stack"><p className="error">{error}</p><button className="btn" onClick={() => window.location.reload()}>Try again</button></div>;
  const home = user ? HOME[user.role] : '/';
  return (
    <>
      <header className="top">
        <Link to={home} className="brand">🚆 RailX</Link>
        {user && (
          <nav>
            {user.role === 'passenger' && <><Link to="/">Trains</Link><Link to="/tickets">My tickets</Link><Link to="/resale">Resale</Link></>}
            {user.role === 'driver' && <Link to="/drive">Location</Link>}
            {user.role === 'admin' && <><Link to="/admin">Train Masters</Link><Link to="/">Trains</Link></>}
            <button className="link" onClick={() => { closeSocket(); logout(); }}>Log out</button>
          </nav>
        )}
      </header>
      <main className="pad">
        <Suspense fallback={<p>Loading…</p>}>
          <Routes>
            <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
            <Route path="/" element={<Guard roles={['passenger', 'admin']}><Trains /></Guard>} />
            <Route path="/resale" element={<Guard roles={['passenger']}><Marketplace /></Guard>} />
            <Route path="/resale/:id" element={<Guard roles={['passenger']}><TicketDetail /></Guard>} />
            <Route path="/tickets" element={<Guard roles={['passenger']}><MyTickets /></Guard>} />
            <Route path="/tickets/:id/list" element={<Guard roles={['passenger']}><ListTicket /></Guard>} />
            <Route path="/drive" element={<Guard roles={['driver']}><DriverTracker /></Guard>} />
            <Route path="/admin" element={<Guard roles={['admin']}><Admin /></Guard>} />
            <Route path="*" element={<Navigate to={home} replace />} />
          </Routes>
        </Suspense>
      </main>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Shell />
      </AuthProvider>
    </BrowserRouter>
  );
}
