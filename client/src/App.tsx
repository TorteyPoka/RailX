import { lazy, Suspense } from 'react';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import Icon, { type IconName } from './ui/Icon';
import { Loading } from './ui/feedback';
import { AuthProvider, useAuth } from './core/auth';
import { closeSocket } from './core/socket';
import type { Role } from './core/types';
import Admin from './features/admin/Admin';
import Account from './features/account/Account';
import CompleteProfile from './features/auth/CompleteProfile';
import Login from './features/auth/Login';
import ResetPassword from './features/auth/ResetPassword';
import TwoStep from './features/auth/TwoStep';
import Marketplace from './features/resale/Marketplace';
import MyTickets from './features/resale/MyTickets';
import ListTicket from './features/resale/ListTicket';
import TicketDetail from './features/resale/TicketDetail';

const DriverTracker = lazy(() => import('./features/tracking/DriverTracker'));
const Trains = lazy(() => import('./features/tracking/Trains'));

const HOME: Record<Role, string> = { passenger: '/', driver: '/drive', admin: '/admin' };

const TABS: Record<Role, [to: string, label: string, icon: IconName][]> = {
  passenger: [['/', 'Trains', 'train'], ['/tickets', 'My tickets', 'ticket'], ['/resale', 'Resale', 'swap'], ['/account', 'Account', 'user']],
  driver: [['/drive', 'Location', 'pin'], ['/account', 'Account', 'user']],
  admin: [['/admin', 'Train Masters', 'users'], ['/', 'Trains', 'train'], ['/account', 'Account', 'user']],
};

function Guard({ roles, children }: { roles: Role[]; children: JSX.Element }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return roles.includes(user.role) ? children : <Navigate to={HOME[user.role]} replace />;
}

function Shell() {
  const { user, pending, loading, error, logout } = useAuth();
  const { pathname } = useLocation();
  if (loading) return <div className="pad"><Loading /></div>;
  if (error) return <div className="pad stack"><p className="error">{error}</p><button className="btn" onClick={() => window.location.reload()}>Try again</button></div>;
  if (pathname === '/reset') return <ResetPassword />;
  if (pending) return pending.step === 'profile' ? <CompleteProfile /> : <TwoStep backupEmail={pending.backupEmail} />;
  const home = user ? HOME[user.role] : '/';
  return (
    <>
      {/* The sign-in page carries its own branding. */}
      {user && (
        <header className="top">
          <Link to={home} className="brand"><Icon name="train" size={26} />RailX</Link>
          <nav>
            <div className="tabs">
              {TABS[user.role].map(([to, label, icon]) => (
                <NavLink key={to} to={to} end className="tab"><Icon name={icon} size={20} />{label}</NavLink>
              ))}
            </div>
            <button className="out" onClick={() => { closeSocket(); logout(); }} aria-label="Log out"><Icon name="logout" size={20} /><span>Log out</span></button>
          </nav>
        </header>
      )}
      <main className={user ? 'pad signed-in' : ''}>
        <Suspense fallback={<Loading />}>
          {/* A new key replays the entrance animation on each page. */}
          <div className="page" key={pathname}>
          <Routes>
            <Route path="/login" element={user ? <Navigate to={home} replace /> : <Login />} />
            <Route path="/" element={<Guard roles={['passenger', 'admin']}><Trains /></Guard>} />
            <Route path="/resale" element={<Guard roles={['passenger']}><Marketplace /></Guard>} />
            <Route path="/resale/:id" element={<Guard roles={['passenger']}><TicketDetail /></Guard>} />
            <Route path="/tickets" element={<Guard roles={['passenger']}><MyTickets /></Guard>} />
            <Route path="/tickets/:id/list" element={<Guard roles={['passenger']}><ListTicket /></Guard>} />
            <Route path="/account" element={<Guard roles={['passenger', 'driver', 'admin']}><Account /></Guard>} />
            <Route path="/drive" element={<Guard roles={['driver']}><DriverTracker /></Guard>} />
            <Route path="/admin" element={<Guard roles={['admin']}><Admin /></Guard>} />
            <Route path="*" element={<Navigate to={home} replace />} />
          </Routes>
          </div>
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
