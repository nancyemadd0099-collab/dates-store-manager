export type Role = "admin" | "warehouse_manager";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "مدير النظام",
  warehouse_manager: "مدير المخزن",
};

/** الشكل اللي بيرجعه الباك اند من /api/auth/me/ */
export interface ApiUser {
  id: number;
  username: string;
  email: string;
  display_name: string;
  role: Role;
  is_system_admin: boolean;
  is_active: boolean;
  last_login: string | null;
  date_joined: string;
}

/** الشكل اللي بنستخدمه جوه التطبيق */
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  phone: string;
  name: string;
  displayName: string;   // ← جديد (نفس name، للتوافق مع كودك)
  role: Role;
  roleLabel: string;
  isAdmin: boolean;
}

export function toAuthUser(u: ApiUser): AuthUser {
  const name = u.display_name || u.username;
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    phone: u.phone,
    name,
    displayName: name,
    role: u.role,
    roleLabel: ROLE_LABELS[u.role],
    isAdmin: u.is_system_admin,
  };
}


