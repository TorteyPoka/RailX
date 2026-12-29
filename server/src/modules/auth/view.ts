interface Viewable {
  _id: unknown; name: string; email: string; role: string; username?: string | null; phone?: string | null; phoneVerified?: boolean | null;
  nid?: { last4?: string | null } | null; twoStep?: { method?: string | null; email?: string | null } | null;
}

export const publicUser = (u: Viewable) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role,
  username: u.username ?? null, phone: u.phone ?? null, phoneVerified: Boolean(u.phoneVerified),
  nidLast4: u.nid?.last4 ?? null,
  twoStep: u.twoStep?.method ?? null, twoStepEmail: u.twoStep?.email ?? null,
});
