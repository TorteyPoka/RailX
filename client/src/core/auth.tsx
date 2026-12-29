import { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from './api';
import { check, supabase, type AuthConfig } from './supabase';
import type { User } from './types';

type Pending = { step: 'profile' } | { step: 'two-step'; method: 'totp' | 'phone' | 'email'; sentTo: string | null };
type Me = Pending | { step: null; user: User };

interface AuthCtx {
  /** Set only when every sign-in step is done. */
  user: User | null;
  /** What a signed-in person still has to do before `user` is set. */
  pending: Pending | null;
  config: AuthConfig | null; loading: boolean; error: string | null;
  login(identifier: string, password: string): Promise<void>;
  /** Asks the server again who is signed in. */
  refresh(): Promise<void>;
  setUser(user: User): void;
  logout(): Promise<void>;
}
const Ctx = createContext<AuthCtx>(null!);
export const useAuth = () => useContext(Ctx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const running = useRef<Promise<void> | null>(null);

  const refresh = useCallback(() => (running.current ??= (async () => {
    const { auth } = await supabase();
    const { session } = check(await auth.getSession());
    if (!session) return setMe(null);
    try { setMe(await api<Me>('/auth/me')); }
    catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) throw e;
      await auth.signOut({ scope: 'local' });
      setMe(null);
    }
  })().finally(() => { running.current = null; })), []);

  useEffect(() => {
    let stop = () => {};
    supabase().then(async ({ auth, config }) => {
      setConfig(config);
      await refresh();
      // Another tab signed in or out, for example after an email link. Supabase asks not to be called inside this callback.
      const { data } = auth.onAuthStateChange((event) => {
        if (event === 'SIGNED_OUT') setMe(null);
        else if (event === 'SIGNED_IN') setTimeout(() => setMe((now) => { if (!now) refresh().catch(() => {}); return now; }));
      });
      stop = () => data.subscription.unsubscribe();
    }).catch((e: Error) => setError(e.message)).finally(() => setLoading(false));
    return () => stop();
  }, [refresh]);

  const login = useCallback(async (identifier: string, password: string) => {
    const { auth } = await supabase();
    if (identifier.includes('@')) check(await auth.signInWithPassword({ email: identifier.trim(), password }));
    else {
      const session = await api<{ access_token: string; refresh_token: string }>('/auth/login', { method: 'POST', body: { identifier, password } });
      check(await auth.setSession(session));
    }
    await refresh();
  }, [refresh]);

  const setUser = useCallback((user: User) => setMe({ step: null, user }), []);
  const logout = useCallback(async () => { await (await supabase()).auth.signOut({ scope: 'local' }); setMe(null); }, []);

  const value = useMemo(() => ({
    user: me && me.step === null ? me.user : null, pending: me && me.step !== null ? me : null,
    config, loading, error, login, refresh, setUser, logout,
  }), [me, config, loading, error, login, refresh, setUser, logout]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
