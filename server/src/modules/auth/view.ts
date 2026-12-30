interface Viewable {
  _id: unknown; name: string; email: string; role: string; username?: string | null; phone?: string | null;
  nid?: { last4?: string | null } | null; twoStep?: { on?: boolean | null; backupEmail?: string | null } | null;
}

export const publicUser = (u: Viewable) => ({
  id: String(u._id), name: u.name, email: u.email, role: u.role,
  username: u.username ?? null, phone: u.phone ?? null, nidLast4: u.nid?.last4 ?? null, 
  twoStep: Boolean(u.twoStep?.on), backupEmail: u.twoStep?.backupEmail ?? null,
});
