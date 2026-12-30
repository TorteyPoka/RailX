import { apiBase } from './base';
import { supabase } from './supabase';

/** The current access token, renewed first if it is about to expire. */
export const getToken = async () => (await (await supabase()).auth.getSession()).data.session?.access_token ?? null;

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}

export async function api<T>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = await getToken();
  let res: Response;
  try {
    res = await fetch(`${apiBase}/api${path}`, {
      method: opts.method ?? 'GET',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection.');
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const d = data?.error?.details?.[0];
    throw new ApiError(res.status, d ? `${data.error.message}: ${d.path} ${d.message}` : data?.error?.message ?? `Request failed (${res.status})`, data?.error?.code);
  }
  return data as T;
}
