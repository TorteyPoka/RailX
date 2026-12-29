import { createContext, ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { api, ApiError, getToken, setToken } from './api';
import type { User } from './types';

interface AuthCtx {
  user: User | null; loading: boolean; error: string | null;
  login(email: string, password: string): Promise<void>;
  register(name: string, email: string, password: string, role: 'passenger' | 'driver'): Promise<void>;
  google(body: { credential: string; role?: 'passenger' | 'driver'; password?: string }): Promise<void>;
  verifyNid(nid: string, dateOfBirth: string): Promise<void>;
  logout(): void;
}
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(!!getToken());
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!getToken()) return;
    api<{ user: User }>('/auth/me').then((r) => setUser(r.user)).catch((e) => { if (e instanceof ApiError && e.status === 401) setToken(null); else setError((e as Error).message); }).finally(() => setLoading(false));
  }, []);

  const finish = (r: { token: string; user: User }) => { setToken(r.token); setUser(r.user); };
  const login = useCallback(async (email: string, password: string) => finish(await api('/auth/login', { method: 'POST', body: { email, password } })), []);
  const register = useCallback(async (name: string, email: string, password: string, role: 'passenger' | 'driver') => finish(await api('/auth/register', { method: 'POST', body: { name, email, password, role } })), []);
  const google = useCallback(async (body: { credential: string; role?: string; password?: string }) => finish(await api('/auth/google', { method: 'POST', body })), []);
  const verifyNid = useCallback(async (nid: string, dateOfBirth: string) => setUser((await api<{ user: User }>('/auth/nid', { method: 'POST', body: { nid, dateOfBirth } })).user), []);
  const logout = useCallback(() => { setToken(null); setUser(null); }, []);

  return <Ctx.Provider value={{ user, loading, error, login, register, google, verifyNid, logout }}>{children}</Ctx.Provider>;
}
