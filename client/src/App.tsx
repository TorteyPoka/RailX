import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './core/auth';
import { closeSocket } from './core/socket';
import type { Role } from './core/types';
import Login from './features/auth/Login';
import Marketplace from './features/resale/Marketplace';
import MyTickets from './features/resale/MyTickets';
import ListTicket from './features/resale/ListTicket';
import TicketDetail from './features/resale/TicketDetail';
import Book from './features/booking/Book';
import Admin from './features/admin/Admin';

const DriverTracker = lazy(() => import('./features/tracking/DriverTracker'));

function Guard({ roles, children }: { roles: Role[]; children: JSX.Element }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return roles.includes(user.role) ? children : <Navigate to={user.role === 'driver' ? '/drive' : '/'} replace />;
}

function Shell() {
  const { user, loading, error, logout } = useAuth();
  if (loading) return <p className="pad">Loading…</p>;
  if (error) return <div className="pad stack"><p className="error">{error}</p><button className="btn" onClick={() => window.location.reload()}>Try again</button></div>;
  const home = user?.role === 'driver' ? '/drive' : '/';
  return (
    <>
      <header className="top">
        <Link to={home} className="brand">🚆 RailX</Link>
        {user && (
          <nav>
            {user.role !== 'driver' && <Link to="/">Marketplace</Link>}
            {user.role === 'passenger' && <Link to="/book">Book</Link>}
            {user.role === 'passenger' && <Link to="/tickets">My tickets</Link>}
            {user.role === 'admin' && <Link to="/admin">Admin</Link>}
            {user.role === 'driver' && <Link to="/drive">Tracking</Link>}
            <button className="link" onClick={() => { closeSocket(); logout(); }}>Log out</button>
          </nav>
        )}
      </header>
      {user && user.role !== 'driver' && (
        <div className={`banner ${user.verificationStatus === 'VERIFIED' ? 'ok' : 'warn'}`}>
          Identity: <b>{user.verificationStatus}</b> ({user.verificationProvider} verification — development only, not real NID validation)
          {user.verificationStatus !== 'VERIFIED' && ' · you can book tickets, but not buy or sell resale tickets until an admin verifies you'}
        </div>
      )}
      <main className="pad">
        <Suspense fallback={<p>Loading…</p>}>
          <Routes>
            <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
            <Route path="/" element={<Guard roles={['passenger', 'admin']}><Marketplace /></Guard>} />
            <Route path="/resale/:id" element={<Guard roles={['passenger', 'admin']}><TicketDetail /></Guard>} />
            <Route path="/tickets" element={<Guard roles={['passenger']}><MyTickets /></Guard>} />
            <Route path="/tickets/:id/list" element={<Guard roles={['passenger']}><ListTicket /></Guard>} />
            <Route path="/book" element={<Guard roles={['passenger']}><Book /></Guard>} />
            <Route path="/admin" element={<Guard roles={['admin']}><Admin /></Guard>} />
            <Route path="/drive" element={<Guard roles={['driver']}><DriverTracker /></Guard>} />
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
