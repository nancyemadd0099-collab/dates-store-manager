/** الشكل اللي بيرجعه الباك اند من /api/auth/me/ */
export interface ApiUser {
  id: number;
  username: string;
  email: string;
  display_name: string;
  is_active: boolean;
  last_login: string | null;
  date_joined: string;
}

/** الشكل اللي بنستخدمه جوه التطبيق */
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  name: string;
}

export function toAuthUser(u: ApiUser): AuthUser {
  return {
    id: u.id,
    username: u.username,
    email: u.email,
    name: u.display_name || u.username,
  };
}
